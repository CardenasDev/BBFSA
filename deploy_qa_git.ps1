<#
  BBF SisAdmin - Despliegue automatizado de QA hacia el repositorio Git
  sincronizado con cPanel (C:\xampp\htdocs\cardenas.com.co\Demos\SA).

  Uso:
    .\deploy_qa_git.ps1                # Compila y despliega
    .\deploy_qa_git.ps1 -SkipBuild     # Solo copia artifacts ya compilados

  Reglas:
    - Angular se compila con: npx ng build --configuration=staging --base-href=/Demos/SA/
    - robocopy /E (NUNCA /MIR) para no borrar Back\ ni archivos del servidor.
    - No se copian secretos ni caches de Laravel.
    - vendor/ SI se copia (cPanel sin SSH: dependencias versionadas en Git).
    - No ejecuta git commit ni git push.
#>

param(
    [string]$RepoRoot    = $PSScriptRoot,
    [string]$TargetRoot  = 'C:\xampp\htdocs\cardenas.com.co\Demos\SA',
    [string]$BaseHref    = '/Demos/SA/',
    [string]$ExpectedApi = 'https://cardenas.com.co/Demos/SA/Back/public/api',
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

$FrontPath = Join-Path $RepoRoot 'Front'
$BackSrc   = Join-Path $RepoRoot 'Back'
$BackDest  = Join-Path $TargetRoot 'Back'
$EnvFile   = Join-Path $FrontPath 'src\environments\environment.staging.ts'
$Htaccess  = Join-Path $TargetRoot '.htaccess'

function Assert-RobocopySuccess([string]$Step) {
    # robocopy: 0..7 = exito (incluye copias y diferencias); >=8 = error
    if ($global:LASTEXITCODE -ge 8) {
        throw "robocopy fallo en $Step (exit code $global:LASTEXITCODE)"
    }
}

# PowerShell 5.1: Set-Content -Encoding UTF8 agrega BOM (EF BB BF),
# que hace que Apache falle al parsear .htaccess con HTTP 500.
function Write-Utf8NoBom([string]$Path, [string]$Content) {
    [System.IO.File]::WriteAllText($Path, $Content, (New-Object System.Text.UTF8Encoding($false)))
}

function Remove-Utf8Bom([string]$Path) {
    if (-not (Test-Path $Path)) { return }
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
        [System.IO.File]::WriteAllBytes($Path, $bytes[3..($bytes.Length - 1)])
        Write-Host "  BOM eliminado: $Path" -ForegroundColor Yellow
    }
}

Write-Host '=== BBF SisAdmin - Deploy QA Git ===' -ForegroundColor Cyan

# ------------------------------------------------------------
# [1/6] Verificar environment.staging.ts
# ------------------------------------------------------------
if (-not (Test-Path $EnvFile)) {
    throw "No existe $EnvFile"
}
$envContent = Get-Content -Raw -Path $EnvFile
if ($envContent -notmatch [regex]::Escape("apiUrl: '$ExpectedApi'")) {
    throw "environment.staging.ts debe apuntar apiUrl a '$ExpectedApi' (sin index.php)"
}
if ($envContent -match "apiUrl:\s*'[^']*index\.php") {
    throw 'environment.staging.ts no debe incluir index.php en apiUrl'
}
Write-Host '[1/6] environment.staging.ts OK' -ForegroundColor Green

# ------------------------------------------------------------
# [2/6] Compilar Angular (staging + base-href)
# ------------------------------------------------------------
if ($SkipBuild) {
    Write-Host '[2/6] Compilacion omitida (-SkipBuild)' -ForegroundColor Yellow
} else {
    Write-Host '[2/6] Compilando Angular (staging)...' -ForegroundColor Yellow
    Push-Location $FrontPath
    try {
        & npx ng build --configuration=staging --base-href=$BaseHref
        if ($LASTEXITCODE -ne 0) { throw "ng build fallo (exit code $LASTEXITCODE)" }
    } finally {
        Pop-Location
    }
}

# ------------------------------------------------------------
# [3/6] Resolver directorio de salida del build
# ------------------------------------------------------------
$distCandidates = @(
    (Join-Path $FrontPath 'dist\bbf-sisadmin\browser'),
    (Join-Path $FrontPath 'dist\browser'),
    (Join-Path $FrontPath 'dist\bbf-sisadmin'),
    (Join-Path $FrontPath 'dist')
)
$distSource = $distCandidates | Where-Object { Test-Path (Join-Path $_ 'index.html') } | Select-Object -First 1
if (-not $distSource) {
    throw 'No se encontro el build de Angular (index.html) en Front\dist'
}
Write-Host "[3/6] Build Angular: $distSource" -ForegroundColor Green

if (-not (Test-Path $TargetRoot)) {
    New-Item -ItemType Directory -Path $TargetRoot -Force | Out-Null
}

# ------------------------------------------------------------
# [4/6] Copiar Frontend (/E, nunca /MIR)
# ------------------------------------------------------------
Write-Host "[4/6] Copiando Frontend -> $TargetRoot" -ForegroundColor Yellow
& robocopy $distSource $TargetRoot /E /NP /NFL /NDL /NJH /NJS /R:1 /W:1
Assert-RobocopySuccess 'Frontend'

# ------------------------------------------------------------
# [5/6] Copiar Backend (/E + exclusiones, nunca /MIR)
# ------------------------------------------------------------
$excludeDirs = @(
    (Join-Path $BackSrc 'storage'),
    (Join-Path $BackSrc 'tests'),
    (Join-Path $BackSrc '.github'),
    (Join-Path $BackSrc 'bootstrap\cache')
)
$excludeFiles = @(
    '.env', '.env.*', 'QA.env', 'DEV.env', 'PRO.env',
    'phpunit.xml', '.phpunit.result.cache', 'generate-certificate-debug.php'
)

Write-Host "[5/6] Copiando Backend -> $BackDest" -ForegroundColor Yellow
& robocopy $BackSrc $BackDest /E /XD $excludeDirs /XF $excludeFiles /NP /NFL /NDL /NJH /NJS /R:1 /W:1
Assert-RobocopySuccess 'Backend'
Remove-Utf8Bom (Join-Path $BackDest 'public\.htaccess')

# ------------------------------------------------------------
# [6/6] Asegurar .htaccess con fallback SPA (excluye /Demos/SA/Back/)
# ------------------------------------------------------------
$spaMarker = 'RewriteCond %{REQUEST_URI} ^/Demos/SA/Back/'
$htaccessContent = @"
# QA SPA fallback - Angular bajo /Demos/SA/ (Laravel vive en /Demos/SA/Back/)
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteBase /Demos/SA/

    # No reescribir peticiones al backend Laravel
    RewriteCond %{REQUEST_URI} ^/Demos/SA/Back/ [NC]
    RewriteRule ^ - [L]

    # Archivos y directorios existentes (assets, favicon, etc.)
    RewriteCond %{REQUEST_FILENAME} -f [OR]
    RewriteCond %{REQUEST_FILENAME} -d
    RewriteRule ^ - [L]

    # Fallback SPA para rutas profundas de Angular
    RewriteRule ^ index.html [L]
</IfModule>
"@

Remove-Utf8Bom $Htaccess
if ((-not (Test-Path $Htaccess)) -or ((Get-Content -Raw -Path $Htaccess) -notlike "*$spaMarker*")) {
    Write-Utf8NoBom $Htaccess $htaccessContent
    Write-Host "[6/6] .htaccess SPA creado/actualizado (sin BOM): $Htaccess" -ForegroundColor Green
} else {
    Write-Host '[6/6] .htaccess SPA presente (sin BOM)' -ForegroundColor Green
}

Write-Host "`n=== Deploy QA completado (sin commit/push) ===" -ForegroundColor Green
Write-Host "Destino: $TargetRoot"
