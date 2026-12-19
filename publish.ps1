# ============================================================
#  publish.ps1 — NEON ARCADE link rotator
#
#  Creates a BRAND-NEW site address in one run, so if your school
#  blocks the current link you just run this and get a fresh one.
#  Old links keep working forever (old repos are never deleted).
#
#  Usage:  .\publish.ps1              -> random name
#          .\publish.ps1 my-secret-2  -> name it yourself
# ============================================================
param([string]$Name)

$site = $PSScriptRoot
Write-Host "NEON ARCADE publisher" -ForegroundColor Cyan

# --- which GitHub account are we on? -------------------------
$owner = (gh api user --jq .login 2>$null)
if (-not $owner) { Write-Host "ERROR: run 'gh auth login' first." -ForegroundColor Red; exit 1 }
$owner = $owner.Trim()

# --- pick a name ---------------------------------------------
if (-not $Name) {
    $abc = "0123456789abcdfghijklmnopqrstuvwxyz"
    $rand = -join (1..5 | ForEach-Object { $abc[(Get-Random -Maximum $abc.Length)] })
    $Name = "neon-arcade-$rand"
}
$newLink = "https://$owner.github.io/$Name/"
Write-Host "New link will be: $newLink" -ForegroundColor Yellow

# --- rotate CURRENT_LINK / MIRRORS inside app.js --------------
$appJs = Join-Path $site "app.js"
if (-not (Test-Path $appJs)) { Write-Host "ERROR: app.js not found next to publish.ps1" -ForegroundColor Red; exit 1 }

$text = Get-Content $appJs -Raw
if ($text -notmatch 'const CURRENT_LINK = "') {
    Write-Host "ERROR: CURRENT_LINK marker missing from app.js" -ForegroundColor Red; exit 1
}

$oldLink = [regex]::Match($text, 'const CURRENT_LINK = "([^"]*)"').Groups[1].Value

if ($oldLink -and $oldLink -ne $newLink -and $text -notmatch [regex]::Escape('const MIRRORS = ["' + $oldLink)) {
    $text = $text -replace [regex]::Escape('const MIRRORS = ['), ('const MIRRORS = ["' + $oldLink + '", ')
}
$text = $text -replace 'const CURRENT_LINK = "[^"]*"', ('const CURRENT_LINK = "' + $newLink + '"')
Set-Content -Path $appJs -Value $text -NoNewline

# --- git: init if needed, commit everything -------------------
if (-not (Test-Path (Join-Path $site ".git"))) { git -C $site init -b main 2>&1 | Out-Null }
git -C $site config user.email "neon-arcade@users.noreply.github.com" | Out-Null
git -C $site config user.name "neon-arcade" | Out-Null
git -C $site add -A | Out-Null
git -C $site commit -m "deploy $Name" 2>&1 | Out-Null

# --- create the repo (or push to it if it exists) -------------
$exists = gh repo view "$owner/$Name" --json name --jq .name 2>$null
if ($exists) {
    git -C $site push -f origin main 2>&1 | Out-Null
} else {
    # fresh name: drop the old origin first, otherwise gh pushes the
    # new site into the PREVIOUS repo (or refuses outright)
    git -C $site remote remove origin 2>$null | Out-Null
    gh repo create $Name --public --source $site --push 2>&1 | Out-Null
}
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: could not push the repo (gh/git failed)." -ForegroundColor Red; exit 1 }

# --- turn on GitHub Pages -------------------------------------
gh api "repos/$owner/$Name/pages" -X POST -f "source[branch]=main" -f "source[path]=/" --jq .html_url 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    gh api "repos/$owner/$Name/pages" -X PUT -f "source[branch]=main" -f "source[path]=/" --jq .html_url 2>$null | Out-Null
}

# --- wait until it is really live -----------------------------
Write-Host "Publishing (usually 10-60 seconds)..." -ForegroundColor DarkGray
$live = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 4
    try {
        $r = Invoke-WebRequest -Uri $newLink -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
        if ($r.StatusCode -eq 200) { $live = $true; break }
    } catch { }
}

if ($live) {
    Write-Host ""
    Write-Host "LIVE -> $newLink" -ForegroundColor Green
    Write-Host "This link is also listed on the site's Links tab now." -ForegroundColor DarkGray
} else {
    Write-Host ""
    Write-Host "Repo created, but the page is still waking up." -ForegroundColor Yellow
    Write-Host "Check it in a minute: $newLink" -ForegroundColor Yellow
}
