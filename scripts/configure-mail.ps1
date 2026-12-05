# Secure helper: stores the Gmail App Password for this project.
# Usage (from the finishing-tracker folder):
#   powershell -ExecutionPolicy Bypass -File .\scripts\configure-mail.ps1
# The password is typed with hidden input, is set as a Netlify env var,
# and is written only to the gitignored server/smtp-config.local.mjs.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$secure = Read-Host -AsSecureString 'Gmail App Password (16 chars, hidden)'
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $pass = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

$pass = ($pass -replace '\s', '')
if ([string]::IsNullOrEmpty($pass)) { throw 'Empty password, nothing changed.' }
if ($pass.Length -ne 16) {
  Write-Warning "Gmail App Passwords are 16 characters; got $($pass.Length). Continuing anyway."
}

Write-Host 'Setting Netlify environment variable SMTP_PASS ...'
& npx --yes netlify env:set SMTP_PASS $pass | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'netlify env:set failed. Run: npx netlify login' }

$localPath = Join-Path $root 'server/smtp-config.local.mjs'
$content = @"
// Gitignored local SMTP config.
export default {
  SMTP_USER: 'ahmad.abu.siam.pro@gmail.com',
  SMTP_PASS: '$pass',
  NOTIFY_EMAIL: 'ahmad.abu.siam.pro@gmail.com',
};
"@
Set-Content -Path $localPath -Value $content -Encoding UTF8

Write-Host 'Done: SMTP_PASS saved in Netlify and in server/smtp-config.local.mjs.'
Write-Host 'Redeploy with: npx netlify deploy --prod --skip-functions-cache'
