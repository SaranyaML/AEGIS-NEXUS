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

## Keys used by the deployment (read from your git-ignored local files)

- `backend/.env` → `GEMINI_API_KEY` is passed to CloudFormation as the `NoEcho` parameter `GeminiApiKey`
  and stored as an encrypted Lambda environment variable. Without it, JARVIS runs the local parser.
- `frontend/.env.local` → `VITE_CESIUM_ION_ACCESS_TOKEN` is compiled into the frontend (Cesium tokens are
  browser tokens). Add the Amplify URL printed by the deploy to the token's **Allowed URLs** in Cesium ion.
- On AWS, assessments are stored in DynamoDB (`STORAGE_BACKEND=dynamodb`); SQLite is for local use only.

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
