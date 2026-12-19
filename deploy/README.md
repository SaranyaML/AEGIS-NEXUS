# Deploying AEGIS NEXUS to AWS

## One-time setup (you do this — credentials never go into the repo)

1. **Install the AWS CLI v2** (PowerShell):
   ```powershell
   winget install --id Amazon.AWSCLI -e
   ```
   Close and reopen the terminal, then check `aws --version`.

2. **Create an access key** for an IAM user in the AWS console (IAM → Users → your user → Security credentials).
   The user needs permissions for CloudFormation, Lambda, API Gateway, DynamoDB, S3, CloudWatch Logs, IAM role creation (for the Lambda role) and Amplify.
   Delete the access key after the hackathon.

3. **Configure the CLI** — pick a region, e.g. `ap-south-1` (Mumbai):
   ```powershell
   aws configure
   ```

4. **Set a billing alert**: AWS console → Billing → Budgets → Create budget (e.g. $5 monthly, email alert).

## Deploy (backend + frontend)

From the repository root:

```powershell
.\deploy\deploy.ps1
```

Options: `-Region ap-south-1`, `-AwsProfile myprofile`, `-StackName aegis-nexus`, `-AppName aegis-nexus`.

The script prints the app URL (`https://main.<appId>.amplifyapp.com`) and the API URL.
Re-run it any time to deploy changes.

## Tear down

```powershell
.\deploy\destroy.ps1
```
