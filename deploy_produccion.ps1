<#
  BBF SisAdmin - Script de despliegue a produccion
  Ejecutar en el servidor de produccion (Windows / PowerShell).
  Ajustar las variables de la seccion CONFIGURACION antes de correr.
#>

param(
    [string]$AppPath = "C:\inetpub\wwwroot\BBFSA",
    [string]$DbHost = "localhost",
    [string]$DbName = "bbf_administrativo",
    [string]$DbUser = "root",
    [string]$DbPass = "",
    [switch]$ImportarBaseCompleta,
    [switch]$SoloDeltas
)

$ErrorActionPreference = "Stop"

# ============================================================
# CONFIGURACION
# ============================================================
$BackPath   = Join-Path $AppPath "Back"
$FrontPath  = Join-Path $AppPath "Front"
$BdPath     = Join-Path $AppPath "BD"
$DistPath   = Join-Path $FrontPath "dist\bbf-sisadmin"
$Php       = "php"
$Composer  = "composer"
$Npm       = "npm"
$Mysql     = "mysql"

Write-Host "=== BBF SisAdmin - Deploy Produccion ===" -ForegroundColor Cyan

# ============================================================
# 1. CARPETAS QUE DEBEN LLEVARSE A PRODUCCION
# ============================================================
#  Back\                       -> codigo Laravel (sin vendor/, storage/logs, bootstrap/cache)
#  Front\dist\bbf-sisadmin\    -> build Angular compilado
#  BD\                         -> scripts SQL (PRD + deltas)
#  .env (produccion)           -> configuracion de entorno
# ============================================================

# ============================================================
# 2. BACKEND LARAVEL
# ============================================================
Write-Host "`n[1/6] Instalando dependencias backend..." -ForegroundColor Yellow
Set-Location $BackPath
& $Composer install --no-dev --optimize-autoloader --no-interaction

Write-Host "[2/6] Limpiando caches..." -ForegroundColor Yellow
& $Php artisan optimize:clear
& $Php artisan view:clear
& $Php artisan route:clear
& $Php artisan cache:clear

Write-Host "[3/6] Storage link..." -ForegroundColor Yellow
& $Php artisan storage:link 2>$null

# ============================================================
# 3. BASE DE DATOS
# ============================================================
Write-Host "[4/6] Importando scripts de base de datos..." -ForegroundColor Yellow
$MysqlArgs = @("-h", $DbHost, "-u", $DbUser)
if ($DbPass -ne "") { $MysqlArgs += "-p$DbPass" }
$MysqlArgs += $DbName

if ($ImportarBaseCompleta) {
    Write-Host "  -> Importando estructura base BD\PRD\2610221.sql" -ForegroundColor Gray
    Get-Content (Join-Path $BdPath "PRD\2610221.sql") | & $Mysql @MysqlArgs
}

Write-Host "  -> Importando deltas de evaluaciones/dashboard/contratos" -ForegroundColor Gray
Get-Content (Join-Path $BdPath "20261110_script_bd_evaluaciones_dashboard_unificado.sql") | & $Mysql @MysqlArgs

# ============================================================
# 4. FRONTEND (si se lleva el source)
# ============================================================
if (Test-Path (Join-Path $FrontPath "package.json")) {
    Write-Host "[5/6] Compilando frontend..." -ForegroundColor Yellow
    Set-Location $FrontPath
    & $Npm ci
    & $Npm run build
}

# ============================================================
# 5. CACHES FINALES
# ============================================================
Write-Host "[6/6] Caches finales..." -ForegroundColor Yellow
Set-Location $BackPath
& $Php artisan view:cache
& $Php artisan route:cache 2>$null
& $Php artisan config:cache 2>$null

Write-Host "`n=== Despliegue completado ===" -ForegroundColor Green
Write-Host "Verificar: APP_URL, DB_*, y permisos de storage/ en .env de produccion."