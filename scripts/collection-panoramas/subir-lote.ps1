$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
Set-Location $projectRoot
$python = Join-Path $projectRoot ".panorama-venv\Scripts\python.exe"
$output = Join-Path $projectRoot "panoramas-prepared"
if (-not (Test-Path -LiteralPath $python)) { throw "Falta .panorama-venv." }
if (-not (Test-Path -LiteralPath $output)) { throw "Falta panoramas-prepared. Genera primero el lote." }
& $python (Join-Path $PSScriptRoot "prepare.py") upload --output $output
exit $LASTEXITCODE
