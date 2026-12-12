# 把本仓库推到 GitHub，并把市场索引切到 git source。
#
#   .\push-github.ps1                                   # 用默认仓库地址
#   .\push-github.ps1 -Repo https://github.com/你/仓库.git
#   .\push-github.ps1 -SkipPush                          # 只改索引（仓库已经推过）
#
# 前提：仓库已经在网页上建好（空仓库即可），且本机 git 已能对该仓库认证一次。
# 推成功后会取 HEAD 的 40 位 SHA 写进 market/index.json，然后跑一次校验。
[CmdletBinding()]
param(
  [string]$Repo = 'https://github.com/Yiwan-star/dsh-lineage-forge.git',
  [switch]$SkipPush
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if (-not (Test-Path '.git')) { throw "not a git repository: $root （先 git init -b main）" }

  if (-not $SkipPush) {
    $existing = git remote get-url origin 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $existing) {
      git remote add origin $Repo
      if ($LASTEXITCODE -ne 0) { throw 'git remote add origin failed' }
      Write-Host "remote origin -> $Repo"
    } elseif ($existing -ne $Repo) {
      git remote set-url origin $Repo
      Write-Host "remote origin re-pointed: $existing -> $Repo"
    }

    Write-Host 'git push -u origin main ...'
    git push -u origin main
    if ($LASTEXITCODE -ne 0) { throw 'git push failed（多半是凭据/权限：先在网页建仓库，或用 PAT 认证一次）' }
  }

  $sha = (git rev-parse HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or $sha -notmatch '^[0-9a-f]{40}$') { throw 'cannot read HEAD sha' }

  $version = (node -e "process.stdout.write(require('./package.json').version)" 2>$null)
  $slug = ($Repo -replace '^https://github\.com/', '' -replace '\.git$', '')
  Write-Host "sync index: $version @ $sha"
  node (Join-Path $PSScriptRoot 'sync-index.mjs') $version --git-url ("https://github.com/$slug") --commit $sha
  if ($LASTEXITCODE -ne 0) { throw 'sync-index.mjs failed' }

  # 索引改了要重新提交并推送，否则远端索引还指旧 commit
  if (-not $SkipPush) {
    git add market/index.json
    git commit -m "market: point index at $($sha.Substring(0,7))" 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
      git push origin main | Out-Null
      $sha = (git rev-parse HEAD).Trim()
      git add market/index.json
    }
  }

  node (Join-Path $PSScriptRoot 'validate-index.mjs') (Join-Path $PSScriptRoot 'index.json') 'https://example.com/index.json'
  if ($LASTEXITCODE -ne 0) { throw 'index validation failed' }

  Write-Host ''
  Write-Host '在「插件 → 发现 → 索引源」里加这个地址：'
  Write-Host ("  https://cdn.jsdelivr.net/gh/{0}@main/market/index.json" -f $slug)
  Write-Host ("  https://raw.githubusercontent.com/{0}/main/market/index.json" -f $slug)
} finally {
  Pop-Location
}
