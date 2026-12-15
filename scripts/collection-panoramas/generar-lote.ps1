$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
Set-Location $projectRoot
$python = Join-Path $projectRoot ".panorama-venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
  throw "Falta .panorama-venv. Instala primero scripts\collection-panoramas\requirements.txt."
}
& $python (Join-Path $PSScriptRoot "prepare.py") generate
exit $LASTEXITCODE
