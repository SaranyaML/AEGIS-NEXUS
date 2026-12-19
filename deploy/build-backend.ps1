# Builds the Lambda package in backend/build: Linux (manylinux) wheels for Python 3.13 + the app code.
# Works on Windows because pip downloads pre-built Linux wheels instead of compiling.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$build = Join-Path $backend 'build'
$python = Join-Path $backend '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { $python = 'python' }

if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory $build | Out-Null

Write-Host '[build] Installing Linux dependencies for Lambda (python3.13, x86_64)...'
& $python -m pip install --quiet --disable-pip-version-check `
    --platform manylinux2014_x86_64 --implementation cp --python-version 3.13 `
    --only-binary=:all: --target $build -r (Join-Path $backend 'requirements-lambda.txt')
if ($LASTEXITCODE -ne 0) { throw 'pip install for Lambda failed' }

Write-Host '[build] Copying application code...'
Copy-Item (Join-Path $backend 'app') (Join-Path $build 'app') -Recurse
Get-ChildItem $build -Recurse -Directory -Filter '__pycache__' | Remove-Item -Recurse -Force

$size = (Get-ChildItem $build -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("[build] Done: backend/build ({0:N1} MB unzipped)" -f $size)
