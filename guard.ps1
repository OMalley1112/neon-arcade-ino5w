# ============================================================
#  guard.ps1 — NEON ARCADE link watchdog
#
#  Checks that the CURRENT link still serves the site. If it's
#  dead (repo deleted, GitHub hiccup, link taken down), it runs
#  publish.ps1 to mint a fresh link — and emails it to you if
#  email.json is set up.
#
#  Install as a task that checks every 30 minutes:
#      powershell -File guard.ps1 -Install
#
#  NOTE: this watches from YOUR computer. A school-network block
#  can't be seen from outside the school — when you're at school
#  and the link won't open, just run publish.ps1 there (or from
#  your phone's hotspot once) and you'll get a brand-new one.
# ============================================================
param([switch]$Install)

$site = $PSScriptRoot

if ($Install) {
    $action = New-ScheduledTaskAction -Execute "powershell.exe" `
        -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) `
        -RepetitionInterval (New-TimeSpan -Minutes 30)
    Register-ScheduledTask -TaskName "NeonArcadeLinkGuard" `
        -Action $action -Trigger $trigger -Force | Out-Null
    Write-Host "Installed 'NeonArcadeLinkGuard' - checks every 30 minutes while your PC is on." -ForegroundColor Green
    exit 0
}

$appPath = Join-Path $site "app.js"
if (-not (Test-Path $appPath)) { exit 1 }

$app = Get-Content $appPath -Raw -Encoding UTF8
$current = [regex]::Match($app, 'const CURRENT_LINK = "([^"]*)"').Groups[1].Value

$alive = $false
if ($current) {
    try {
        $r = Invoke-WebRequest -Uri $current -UseBasicParsing -TimeoutSec 25 -ErrorAction Stop
        if ($r.StatusCode -eq 200 -and $r.Content -match "NEON ARCADE") { $alive = $true }
    } catch { }
}

if ($alive) { exit 0 }

Write-Host "$(Get-Date -Format s) current link is DEAD: $current - publishing a new one"
& (Join-Path $site "publish.ps1")
