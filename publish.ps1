# ============================================================
#  publish.ps1 — NEON ARCADE link rotator + publisher
#
#  Run with no arguments to get a BRAND-NEW site address (use this
#  when the school blocks the current one). Old links keep working.
#
#  Usage:  .\publish.ps1                    -> fresh random link
#          .\publish.ps1 -Name my-name-2    -> pick the name
#          .\publish.ps1 -NoEmail           -> skip the email
#
#  Email: copy email.example.json to email.json and fill in your
#  SMTP details (Gmail needs an "app password"), and every new
#  link gets emailed to you automatically.
# ============================================================
param([string]$Name, [switch]$NoEmail)

$site = $PSScriptRoot
Write-Host "NEON ARCADE publisher" -ForegroundColor Cyan

# --- which GitHub account? -----------------------------------
$owner = (gh api user --jq .login 2>$null)
if (-not $owner) { Write-Host "ERROR: run 'gh auth login' first." -ForegroundColor Red; exit 1 }
$owner = $owner.Trim()

# --- pick a name ---------------------------------------------
if (-not $Name) {
    $abc = "0123456789abcdfghijklmnopqrstuvwxyz"
    $rand = -join (1..5 | ForEach-Object { $abc[(Get-Random -Maximum $abc.Length)] })
    # "arcade" gets flagged by school filters — keep the style, swap the word
    $Name = "neon-hub-$rand"
}
$newLink = "https://$owner.github.io/$Name/"
Write-Host "Link will be: $newLink" -ForegroundColor Yellow

# --- rotate CURRENT_LINK / MIRRORS inside app.js --------------
$appJs = Join-Path $site "app.js"
if (-not (Test-Path $appJs)) { Write-Host "ERROR: app.js not found next to publish.ps1" -ForegroundColor Red; exit 1 }

$text = Get-Content $appJs -Raw -Encoding UTF8
if ($text -notmatch 'const CURRENT_LINK = "') { Write-Host "ERROR: CURRENT_LINK marker missing from app.js" -ForegroundColor Red; exit 1 }

$oldLink = [regex]::Match($text, 'const CURRENT_LINK = "([^"]*)"').Groups[1].Value

if ($oldLink -and $oldLink -ne $newLink -and $text -notmatch [regex]::Escape('const MIRRORS = ["' + $oldLink)) {
    $text = $text -replace [regex]::Escape('const MIRRORS = ['), ('const MIRRORS = ["' + $oldLink + '", ')
}
$text = $text -replace 'const CURRENT_LINK = "[^"]*"', ('const CURRENT_LINK = "' + $newLink + '"')
# UTF-8 without BOM (PowerShell 5.1's Set-Content would mangle symbols)
[System.IO.File]::WriteAllText($appJs, $text, (New-Object System.Text.UTF8Encoding($false)))

# --- git: init if needed, commit everything -------------------
if (-not (Test-Path (Join-Path $site ".git"))) { git -C $site init -b main | Out-Null }
git -C $site config user.email "neon-arcade@users.noreply.github.com" | Out-Null
git -C $site config user.name "neon-arcade" | Out-Null
git -C $site add -A | Out-Null
git -C $site commit -m "deploy $Name" | Out-Null

# --- repo: origin MUST point at THIS name before pushing ------
$repoUrl = "https://github.com/$owner/$Name.git"
$exists = gh repo view "$owner/$Name" --json name --jq .name 2>$null
if (-not $exists) {
    $null = gh repo create $Name --public 2>&1
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: could not create repo $Name" -ForegroundColor Red; exit 1 }
}
$null = git -C $site remote remove origin 2>&1
$null = git -C $site remote add origin $repoUrl 2>&1
git -C $site push -f origin main 2>&1 | ForEach-Object { "  $_" }
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: git push failed" -ForegroundColor Red; exit 1 }

# --- turn on GitHub Pages -------------------------------------
$null = gh api "repos/$owner/$Name/pages" -X POST -f "source[branch]=main" -f "source[path]=/" 2>&1
if ($LASTEXITCODE -ne 0) {
    $null = gh api "repos/$owner/$Name/pages" -X PUT -f "source[branch]=main" -f "source[path]=/" 2>&1
}

# --- wait until it is really live -----------------------------
Write-Host "Publishing (usually 10-60 seconds)..." -ForegroundColor DarkGray
$live = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 4
    try {
        $r = Invoke-WebRequest -Uri $newLink -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
        if ($r.StatusCode -eq 200 -and $r.Content -match "NEON ARCADE") { $live = $true; break }
    } catch { }
}
if ($live) { Write-Host "LIVE -> $newLink" -ForegroundColor Green }
else       { Write-Host "Pushed; page may still be building: $newLink" -ForegroundColor Yellow }

# --- email the new link (email.json required) -----------------
if (-not $NoEmail) {
    $cfgPath = Join-Path $site "email.json"
    if (Test-Path $cfgPath) {
        try {
            $cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $mail = New-Object System.Net.Mail.MailMessage($cfg.smtpUser, $cfg.to)
            $mail.Subject = "NEON ARCADE new link"
            $body = "New link: $newLink"
            if ($oldLink -and $oldLink -ne $newLink) { $body += "`nPrevious (still alive): $oldLink" }
            $mail.Body = $body
            $smtp = New-Object System.Net.Mail.SmtpClient($cfg.smtpHost, [int]$cfg.smtpPort)
            $smtp.EnableSsl = [bool]$cfg.smtpSsl
            $smtp.Credentials = New-Object System.Net.NetworkCredential($cfg.smtpUser, $cfg.smtpPass)
            $smtp.Send($mail)
            Write-Host "Email sent to $($cfg.to)" -ForegroundColor Green
        } catch {
            Write-Host "Email failed: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "(no email.json yet - copy email.example.json and fill it in to get emails)" -ForegroundColor DarkGray
    }
}

Write-Host ""
Write-Host "Current link: $newLink" -ForegroundColor Cyan
if ($oldLink -and $oldLink -ne $newLink) { Write-Host "Old link still alive: $oldLink" -ForegroundColor DarkGray }
