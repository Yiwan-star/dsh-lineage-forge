#!/usr/bin/env pwsh
# Publish the packed plugin to npm, then bring market/index.json in step with it.
#
#   ./publish-npm.ps1                 # publish package.json's version
#   ./publish-npm.ps1 -SkipPublish    # only sync + validate the index
#
# Requires an authenticated npm account on the machine: run `npm login` first.
# This script never handles credentials; it stops and tells you to log in.

[CmdletBinding()]
param(
  [string]$PackageName = 'dsh-lineage-forge',
  [switch]$SkipPublish
)

$ErrorActionPreference = 'Stop'
$marketRoot = $PSScriptRoot
$pluginRoot = Split-Path -Parent $marketRoot
$manifest = Get-Content -Raw -Encoding UTF8 (Join-Path $pluginRoot 'package.json') | ConvertFrom-Json
$version = $manifest.version
$tarball = Join-Path $pluginRoot "dist\$PackageName-$version.tgz"

Write-Output "== $PackageName@$version =="

if (-not $SkipPublish) {
  # Native commands write to stderr on failure; with ErrorActionPreference=Stop that
  # becomes a terminating error before we can read the exit code, so relax it here.
  $ErrorActionPreference = 'Continue'
  $who = (& npm whoami 2>&1 | Out-String).Trim()
  $whoCode = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($whoCode -ne 0) {
    Write-Output 'npm is not logged in on this machine. Run this in the same shell, then rerun:'
    Write-Output '  npm login'
    Write-Output "  $($MyInvocation.MyCommand.Path)"
    exit 1
  }
  Write-Output "npm user: $who"

  if (-not (Test-Path $tarball)) {
    Write-Output "no tarball at $tarball - packaging first"
    & (Join-Path $marketRoot 'prepare-publish.ps1') -PackageName $PackageName
    if (-not (Test-Path $tarball)) { throw "packaging did not produce $tarball" }
  }

  Write-Output "publishing $tarball"
  $ErrorActionPreference = 'Continue'
  & npm publish $tarball --access public
  $publishCode = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($publishCode -ne 0) {
    Write-Output 'publish failed - if it says 403 you cannot publish this name, pick another -PackageName'
    exit $publishCode
  }

  $ErrorActionPreference = 'Continue'
  $remote = (& npm view "$PackageName@$version" version 2>&1 | Out-String).Trim()
  $ErrorActionPreference = 'Stop'
  Write-Output "registry reports: $remote"
}

Push-Location $marketRoot
try {
  & node sync-index.mjs $version --name $PackageName
  if ($LASTEXITCODE -ne 0) { throw 'sync-index.mjs failed' }
  & node validate-index.mjs index.json 'http://127.0.0.1:8823/index.json'
  if ($LASTEXITCODE -ne 0) { throw 'validate-index.mjs failed - the index would be rejected by dsh' }
} finally {
  Pop-Location
}

Write-Output ''
Write-Output 'Index is in step with the published version. In dsh: Plugins -> Discover -> refresh.'
Write-Output "Entry now installs via: npm install $PackageName@$version"
