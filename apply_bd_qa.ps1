<#
  BBF SisAdmin - Aplicacion de deltas SQL a la BD de QA (cWeb)

  Fuente comparada: BD/QA/261226.sql (dump de estructura + rutinas de cWeb,
  26/12/2026). Ya incluye Evaluaciones/Dashboard/KPI/Alertas del unificado
  del 10/11, por lo que NO se re-ejecuta ese script.

  Deltas pendientes, en orden obligatorio (los SP de novedades cambian de
  firma y deben ir juntos con el Back ya desplegado):
    1. BD/Dev/20261218_firma_trabajador_contrato.sql   (DEFINER normalizado)
    2. BD/20261222_novedades_offline.sql
    3. BD/20261222_sp_novedad_panel_gerencial.sql
    4. BD/20261222_permiso_dashboard_novedades.sql

  Todos los scripts son idempotentes y re-ejecutables.
  No ejecuta ningun baseline (BD/QA/*.sql): son dumps de estructura/rutinas
  con DROP TABLE y borrarian los datos de QA.

  Uso (desde una maquina con acceso al MySQL de QA):
    .\apply_bd_qa.ps1
    .\apply_bd_qa.ps1 -DbHost <host_mysql_qa> -DbPort 3306

  Las credenciales se leen de Back/.env.qa y se pasan por MYSQL_PWD
  (nunca en la linea de comandos).
#>

param(
    [string]$RepoRoot  = $PSScriptRoot,
    [string]$EnvFile   = '',
    [string]$MysqlExe  = 'C:\xampp\mysql\bin\mysql.exe',
    [string]$DbHost    = '',
    [string]$DbPort    = '',
    [string]$DbName    = '',
    [string]$DbUser    = '',
    [string]$DbPass    = ''
)

$ErrorActionPreference = 'Stop'

if ($EnvFile -eq '') { $EnvFile = Join-Path $RepoRoot 'Back\.env.qa' }
if (-not (Test-Path $EnvFile)) { throw "No existe $EnvFile" }
if (-not (Test-Path $MysqlExe)) { throw "No existe el cliente mysql: $MysqlExe" }

# ------------------------------------------------------------
# Leer configuracion de BD desde Back/.env.qa
# ------------------------------------------------------------
$cfg = @{}
foreach ($line in Get-Content -Path $EnvFile) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$') {
        $cfg[$matches[1]] = $matches[2].Trim('"', "'")
    }
}

if ($DbHost -eq '') { $DbHost = $cfg['DB_HOST'] }
if ($DbPort -eq '') { $DbPort = $cfg['DB_PORT'] }
if ($DbName -eq '') { $DbName = $cfg['DB_DATABASE'] }
if ($DbUser -eq '') { $DbUser = $cfg['DB_USERNAME'] }
if ($DbPass -eq '') { $DbPass = $cfg['DB_PASSWORD'] }

if (-not $DbHost -or -not $DbName -or -not $DbUser) {
    throw 'Faltan DB_HOST / DB_DATABASE / DB_USERNAME en .env.qa o por parametro'
}

Write-Host '=== BBF SisAdmin - Deltas SQL QA ===' -ForegroundColor Cyan
Write-Host "Host: ${DbHost}:${DbPort}  BD: $DbName  Usuario: $DbUser"

if ($DbHost -eq 'localhost' -or $DbHost -eq '127.0.0.1') {
    Write-Host 'AVISO: DB_HOST=localhost apunta a esta maquina. Si la BD QA esta en cPanel, pase -DbHost <host_mysql_qa>.' -ForegroundColor Yellow
}

# ------------------------------------------------------------
# Ejecutar un archivo SQL por stdin (utf8mb4, sin BOM ni CRLF)
# ------------------------------------------------------------
function Invoke-MysqlSql([string]$SqlText, [string]$Label) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $MysqlExe
    $mysqlArgs = @('--default-character-set=utf8mb4', '-h', $DbHost, '-P', $DbPort, '-u', $DbUser, $DbName) |
        ForEach-Object { '"' + $_.Replace('"', '\"') + '"' }
    $psi.Arguments = $mysqlArgs -join ' '
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardInputEncoding = New-Object System.Text.UTF8Encoding($false)

    $env:MYSQL_PWD = $DbPass
    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
        $proc.StandardInput.Write($SqlText)
        $proc.StandardInput.Close()
        $stdout = $proc.StandardOutput.ReadToEnd()
        $stderr = $proc.StandardError.ReadToEnd()
        $proc.WaitForExit()
    } finally {
        Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
    }

    if ($proc.ExitCode -ne 0) {
        throw "Fallo al aplicar $Label (mysql exit $($proc.ExitCode)):`n$stderr`n$stdout"
    }
    if ($stderr.Trim() -ne '') {
        Write-Host "  warn: $($stderr.Trim())" -ForegroundColor Yellow
    }
}

$orderedScripts = @(
    'BD\Dev\20261218_firma_trabajador_contrato.sql',
    'BD\20261222_novedades_offline.sql',
    'BD\20261222_sp_novedad_panel_gerencial.sql',
    'BD\20261222_permiso_dashboard_novedades.sql'
)

for ($i = 0; $i -lt $orderedScripts.Count; $i++) {
    $rel = $orderedScripts[$i]
    $path = Join-Path $RepoRoot $rel
    if (-not (Test-Path $path)) { throw "No existe el script SQL: $path" }

    $sql = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
    # cPanel no permite DEFINER de otro usuario (Error 1227): se normaliza en memoria.
    if ($sql -match 'CREATE\s+DEFINER=') {
        $sql = [regex]::Replace($sql, 'CREATE\s+DEFINER=`[^`]+`@`[^`]+`\s+PROCEDURE', 'CREATE PROCEDURE')
        Write-Host "[$($i+1)/$($orderedScripts.Count)] $rel (DEFINER normalizado)" -ForegroundColor Yellow
    } else {
        Write-Host "[$($i+1)/$($orderedScripts.Count)] $rel" -ForegroundColor Yellow
    }
    Invoke-MysqlSql $sql $rel
    Write-Host '  -> OK' -ForegroundColor Green
}

# ------------------------------------------------------------
# Verificacion
# ------------------------------------------------------------
$verifySql = @"
SELECT 'SP_BBF_NOVEDAD_CREAR (params)' AS componente, COUNT(*) AS valor
  FROM information_schema.PARAMETERS
 WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = 'SP_BBF_NOVEDAD_CREAR'
UNION ALL
SELECT 'SP_BBF_INCAPACIDAD_CREAR (params)', COUNT(*)
  FROM information_schema.PARAMETERS
 WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = 'SP_BBF_INCAPACIDAD_CREAR'
UNION ALL
SELECT 'Columnas offline en bbf_novedades_empleado', COUNT(*)
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado'
   AND COLUMN_NAME IN ('CLIENT_UUID','ORIGEN_REGISTRO','FECHA_CAPTURA_DISPOSITIVO','ID_DISPOSITIVO')
UNION ALL
SELECT 'FIRMA_TRABAJADOR_URL', COUNT(*)
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_empleado_contratos'
   AND COLUMN_NAME = 'FIRMA_TRABAJADOR_URL'
UNION ALL
SELECT 'Permiso DASHBOARD_NOVEDADES_VER', COUNT(*)
  FROM bbf_permisos WHERE CODIGO = 'DASHBOARD_NOVEDADES_VER'
UNION ALL
SELECT 'SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER'
UNION ALL
SELECT 'SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR'
UNION ALL
SELECT 'SP_BBF_EVALUACION_* (baseline)', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME LIKE 'SP_BBF_EVALUACION_%';
"@

Write-Host "`n=== Verificacion ===" -ForegroundColor Cyan
Invoke-MysqlSql $verifySql 'verificacion'

Write-Host "`n=== Deltas QA aplicados correctamente ===" -ForegroundColor Green
Write-Host 'Esperado: 10 | 18 | 4 | 1 | 1 | 1 | 1 | >=7'
