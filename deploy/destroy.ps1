# Removes the AEGIS NEXUS AWS resources (stack, Amplify app). Asks before deleting.
param([string]$Region = '', [string]$AwsProfile = '', [string]$StackName = 'aegis-nexus', [string]$AppName = 'aegis-nexus')
$ErrorActionPreference = 'Stop'
$common = @()
if ($AwsProfile) { $common += @('--profile', $AwsProfile) }
if ($Region) { $common += @('--region', $Region) }

$answer = Read-Host "Delete CloudFormation stack '$StackName' (Lambda, API, DynamoDB data) and Amplify app '$AppName'? Type DELETE to confirm"
if ($answer -ne 'DELETE') { Write-Host 'Cancelled.'; exit 0 }

aws cloudformation delete-stack --stack-name $StackName @common
aws cloudformation wait stack-delete-complete --stack-name $StackName @common
$appId = (aws amplify list-apps --query "apps[?name=='$AppName'].appId | [0]" --output text @common).Trim()
if ($appId -and $appId -ne 'None') { aws amplify delete-app --app-id $appId @common | Out-Null }
Write-Host 'Deleted. The S3 artifact bucket (aegis-nexus-artifacts-*) is kept; empty and delete it in the S3 console if no longer needed.'
