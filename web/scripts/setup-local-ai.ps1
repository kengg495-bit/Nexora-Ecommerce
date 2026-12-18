# Sets up Verity with a free local AI (Ollama + Gemma 3) on a Windows PC.
# Safe to run more than once: it skips what is already done.
#
# What it does:
#   1. Installs Git, Node.js LTS and Ollama with winget (if missing).
#   2. Downloads the AI model (gemma3:4b, about 3.3 GB) and checks that it answers.
#      gemma3:4b is the light option for PCs with 16 GB RAM and a small GPU. On a stronger PC,
#      set $Model = "qwen2.5vl:7b" (the app default; reads orders more accurately).
#   3. Gets the Verity code (if missing) and installs its packages.
#   4. Adds the local AI settings to web\.env.local (it never writes keys).
#
# Run it in PowerShell:
#   powershell -ExecutionPolicy Bypass -File setup-local-ai.ps1

$ErrorActionPreference = "Stop"
$Model = "gemma3:4b"
$Repo = "https://github.com/kengg495-bit/Nexora-Ecommerce.git"
$Folder = Join-Path $HOME "Nexora-Ecommerce"

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "    OK: $text" -ForegroundColor Green }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

# 1. Tools
Step "Checking Git, Node.js and Ollama"
if (-not (Has "winget")) {
  throw "winget is missing. Update 'App Installer' from the Microsoft Store, then run this again."
}
$tools = @(
  @{ Cmd = "git"; Id = "Git.Git"; Name = "Git" },
  @{ Cmd = "node"; Id = "OpenJS.NodeJS.LTS"; Name = "Node.js LTS" },
  @{ Cmd = "ollama"; Id = "Ollama.Ollama"; Name = "Ollama" }
)
foreach ($t in $tools) {
  if (Has $t.Cmd) { Ok "$($t.Name) is installed" ; continue }
  Write-Host "    Installing $($t.Name)..."
  winget install --id $t.Id -e --silent --accept-package-agreements --accept-source-agreements
  Refresh-Path
  if (-not (Has $t.Cmd)) { throw "$($t.Name) installed but is not found yet. Close PowerShell, open it again and rerun this script." }
  Ok "$($t.Name) installed"
}

# 2. Ollama running + model
Step "Starting Ollama and downloading the model ($Model)"
function Ollama-Up { try { Invoke-RestMethod "http://127.0.0.1:11434/api/version" -TimeoutSec 3 | Out-Null; $true } catch { $false } }
if (-not (Ollama-Up)) {
  Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
  for ($i = 0; $i -lt 20 -and -not (Ollama-Up); $i++) { Start-Sleep -Seconds 1 }
}
if (-not (Ollama-Up)) { throw "Ollama did not start. Open the Ollama app from the Start menu, then run this again." }
Ok "Ollama is running"
ollama pull $Model
if ($LASTEXITCODE -ne 0) { throw "Could not download $Model. Check the internet connection and free space on C:." }
Ok "Model downloaded"

Write-Host "    Asking the model a test question (the first answer can take a minute)..."
$body = @{ model = $Model; stream = $false; messages = @(@{ role = "user"; content = "Reply with just the word: ready" }) } | ConvertTo-Json -Depth 5
$reply = Invoke-RestMethod "http://127.0.0.1:11434/api/chat" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 600
if (-not $reply.message.content) { throw "The model gave no answer. Run: ollama run $Model" }
Ok "The model answered: $($reply.message.content.Trim())"

# 3. Verity code + packages
Step "Getting the Verity code"
if (-not (Test-Path (Join-Path $Folder ".git"))) {
  git clone $Repo $Folder
  if ($LASTEXITCODE -ne 0) { throw "git clone failed." }
  Ok "Code downloaded to $Folder"
} else {
  Ok "Code already in $Folder (not changed)"
}
$Web = Join-Path $Folder "web"
Push-Location $Web
try {
  npm install
  if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
  Ok "Packages installed"
} finally { Pop-Location }

# 4. Settings (no keys are written here)
Step "Adding the local AI settings to web\.env.local"
$EnvFile = Join-Path $Web ".env.local"
if (-not (Test-Path $EnvFile)) { Copy-Item (Join-Path $Web ".env.example") $EnvFile }
$lines = @(Get-Content $EnvFile | Where-Object { $_ -notmatch '^\s*#?\s*(AI_PROVIDER|OLLAMA_URL|VERITY_AI_MODEL)=' })
$lines += "AI_PROVIDER=ollama"
$lines += "OLLAMA_URL=http://127.0.0.1:11434"
$lines += "VERITY_AI_MODEL=$Model"
[IO.File]::WriteAllLines($EnvFile, [string[]]$lines)  # UTF-8 without a BOM, so Next.js reads the first line
Ok "Local AI settings saved"

$envText = Get-Content $EnvFile -Raw
$needs = $envText -match '(?m)^NEXT_PUBLIC_SUPABASE_URL=(https://your|\s*$)' -or $envText -match '(?m)^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(sb_publishable_xxx|\s*$)'
Write-Host ""
if ($needs) {
  Write-Host "LAST STEP: fill in 2 lines in the file that opens now:" -ForegroundColor Yellow
  Write-Host "  NEXT_PUBLIC_SUPABASE_URL=            (Supabase > Project Settings > API > Project URL)"
  Write-Host "  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= (the publishable key on the same page, NOT the secret key)"
  Write-Host "Save the file, then start Verity:"
  notepad $EnvFile
} else {
  Write-Host "All set. Start Verity:" -ForegroundColor Green
}
Write-Host "  cd `"$Web`""
Write-Host "  npm run dev"
Write-Host "Then open http://localhost:3000 > Encode an order > Fill in with AI."
