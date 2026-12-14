<#
  BBF SisAdmin - Script de actualizacion a produccion (DELTA)
  Para BD existente: solo aplica lo nuevo (evaluaciones, dashboard, permisos, alertas, ajuste contratos).
#>

param(
    [string]$AppPath = "C:\inetpub\wwwroot\BBFSA",
    [string]$DbHost = "localhost",
    [string]$DbName = "bbf_administrativo",
    [string]$DbUser = "root",
    [string]$DbPass = ""
)

$ErrorActionPreference = "Stop"
$BackPath = Join-Path $AppPath "Back"
$BdPath   = Join-Path $AppPath "BD"
$Php      = "php"
$Composer = "composer"
$Mysql    = "mysql"

$MysqlArgs = @("-h", $DbHost, "-u", $DbUser)
if ($DbPass -ne "") { $MysqlArgs += "-p$DbPass" }
$MysqlArgs += $DbName

Write-Host "=== BBF SisAdmin - Delta Produccion ===" -ForegroundColor Cyan

# 1) Backend
Write-Host "`n[1/4] Backend: dependencias y cache..." -ForegroundColor Yellow
Set-Location $BackPath
& $Composer install --no-dev --optimize-autoloader --no-interaction
& $Php artisan optimize:clear
& $Php artisan storage:link 2>$null

# 2) BD: deltas de evaluaciones/dashboard/permisos/alertas
Write-Host "[2/4] BD: script unificado (idempotente)..." -ForegroundColor Yellow
Get-Content (Join-Path $BdPath "20261110_script_bd_evaluaciones_dashboard_unificado.sql") | & $Mysql @MysqlArgs

# 3) BD: ajuste plantilla contrato (termino inicial dinamico)
Write-Host "[3/4] BD: ajuste termino_inicial_contrato en plantilla fija..." -ForegroundColor Yellow
$SqlAjuste = "UPDATE bbf_contrato_plantillas SET valores_default_json = JSON_SET(valores_default_json, '$.termino_inicial_contrato', NULL) WHERE id_plantilla_contrato = 1;"
$SqlAjuste | & $Mysql @MysqlArgs

# 4) Caches finales
Write-Host "[4/4] Caches finales..." -ForegroundColor Yellow
& $Php artisan view:cache

Write-Host "`n=== Delta completado ===" -ForegroundColor Green
Write-Host "Recuerda compilar el frontend (npm run build) y desplegar dist/bbf-sisadmin."