# One-command AWS deployment for AEGIS NEXUS.
#   1. Creates (or reuses) the Amplify app so its public URL is known
#   2. Builds and deploys the backend stack (Lambda + HTTP API + DynamoDB) with CORS for that URL
#   3. Builds the frontend against the deployed API and publishes it to Amplify Hosting
#
# Prerequisites: AWS CLI v2 configured (aws configure). Uses your default profile/region
# unless -AwsProfile / -Region are given. No credentials are stored in this repository.
param(
    [string]$Region = '',
    [string]$AwsProfile = '',
    [string]$StackName = 'aegis-nexus',
    [string]$AppName = 'aegis-nexus',
    [string]$Branch = 'main'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

$common = @()
if ($AwsProfile) { $common += @('--profile', $AwsProfile) }
if ($Region) { $common += @('--region', $Region) } else { $Region = (aws configure get region @common) }
if (-not $Region) { throw 'No AWS region configured. Run "aws configure" or pass -Region ap-south-1.' }

function Invoke-Aws {
    $out = & aws @args @common
    if ($LASTEXITCODE -ne 0) { throw "aws $($args -join ' ') failed" }
    return $out
}

$identity = Invoke-Aws sts get-caller-identity --output json | ConvertFrom-Json
$account = $identity.Account
Write-Host "[deploy] Account $account, region $Region"

# ---------- 1. Amplify app (frontend hosting) ----------
$appId = (Invoke-Aws amplify list-apps --query "apps[?name=='$AppName'].appId | [0]" --output text).Trim()
if (-not $appId -or $appId -eq 'None') {
    Write-Host '[deploy] Creating Amplify app...'
    $appId = (Invoke-Aws amplify create-app --name $AppName --platform WEB --query 'app.appId' --output text).Trim()
}
# Single-page-app routing: send unknown paths to index.html, keep real asset files.
$rules = '[{"source":"</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|wasm|xml|glb|ktx2|czml)$)([^.]+$)/>","target":"/index.html","status":"200"}]'
$rulesFile = Join-Path $env:TEMP 'aegis-amplify-rules.json'
[IO.File]::WriteAllText($rulesFile, $rules)
Invoke-Aws amplify update-app --app-id $appId --custom-rules "file://$rulesFile" | Out-Null
$branchExists = (Invoke-Aws amplify list-branches --app-id $appId --query "branches[?branchName=='$Branch'].branchName | [0]" --output text).Trim()
if (-not $branchExists -or $branchExists -eq 'None') {
    Invoke-Aws amplify create-branch --app-id $appId --branch-name $Branch --stage PRODUCTION | Out-Null
}
$frontendUrl = "https://$Branch.$appId.amplifyapp.com"
Write-Host "[deploy] Frontend URL: $frontendUrl"

# ---------- 2. Backend stack ----------
# Gemini key for JARVIS: read from the git-ignored backend/.env (never printed; NoEcho in CloudFormation).
$geminiKey = ''
$envFile = Join-Path $root 'backend\.env'
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^GEMINI_API_KEY=' } | Select-Object -Last 1
    if ($line) { $geminiKey = ($line -split '=', 2)[1].Trim() }
}
Write-Host ("[deploy] JARVIS LLM: " + ($(if ($geminiKey) { 'Gemini key found in backend/.env' } else { 'no key, local parser only' })))
& (Join-Path $PSScriptRoot 'build-backend.ps1')
$bucket = "aegis-nexus-artifacts-$account-$Region"
$bucketCheck = & aws s3api head-bucket --bucket $bucket @common 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "[deploy] Creating artifact bucket $bucket ..."
    if ($Region -eq 'us-east-1') { Invoke-Aws s3api create-bucket --bucket $bucket | Out-Null }
    else { Invoke-Aws s3api create-bucket --bucket $bucket --create-bucket-configuration "LocationConstraint=$Region" | Out-Null }
    Invoke-Aws s3api put-public-access-block --bucket $bucket --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true' | Out-Null
}
$packaged = Join-Path $root 'infrastructure\packaged.yaml'
Write-Host '[deploy] Packaging backend...'
Invoke-Aws cloudformation package --template-file (Join-Path $root 'infrastructure\template.yaml') `
    --s3-bucket $bucket --s3-prefix backend --output-template-file $packaged | Out-Null
Write-Host '[deploy] Deploying CloudFormation stack (first run takes ~2-3 minutes)...'
Invoke-Aws cloudformation deploy --template-file $packaged --stack-name $StackName `
    --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND `
    --parameter-overrides "AllowedOrigins=$frontendUrl,http://localhost:5173" "GeminiApiKey=$geminiKey" `
    --no-fail-on-empty-changeset | Out-Host
$apiUrl = (Invoke-Aws cloudformation describe-stacks --stack-name $StackName `
    --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text).Trim()
Write-Host "[deploy] API URL: $apiUrl"

# ---------- 3. Frontend build + Amplify deployment ----------
Push-Location (Join-Path $root 'frontend')
try {
    $env:VITE_API_URL = $apiUrl
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
} finally {
    Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
    Pop-Location
}
$zip = Join-Path $env:TEMP 'aegis-frontend.zip'
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path (Join-Path $root 'frontend\dist\*') -DestinationPath $zip
Write-Host ("[deploy] Uploading frontend ({0:N1} MB)..." -f ((Get-Item $zip).Length / 1MB))
$dep = Invoke-Aws amplify create-deployment --app-id $appId --branch-name $Branch --output json | ConvertFrom-Json
Invoke-WebRequest -Uri $dep.zipUploadUrl -Method Put -InFile $zip -ContentType 'application/zip' -UseBasicParsing | Out-Null
Invoke-Aws amplify start-deployment --app-id $appId --branch-name $Branch --job-id $dep.jobId | Out-Null
do {
    Start-Sleep 5
    $status = (Invoke-Aws amplify get-job --app-id $appId --branch-name $Branch --job-id $dep.jobId --query 'job.summary.status' --output text).Trim()
    Write-Host "[deploy] Amplify job $($dep.jobId): $status"
} while ($status -in @('PENDING', 'PROVISIONING', 'RUNNING'))
if ($status -ne 'SUCCEED') { throw "Amplify deployment ended with status $status" }

Write-Host ''
Write-Host '[deploy] DONE'
Write-Host "  App: $frontendUrl"
Write-Host "  API: $apiUrl/health"
