#!/usr/bin/env pwsh
# Turn the locally-linked plugin package into a publishable npm package and pack it.
# This script NEVER publishes: it edits package.json in place, runs `npm pack`,
# then restores the original file, so the local link install keeps working.
#
#   ./prepare-publish.ps1 [-PackageName dsh-lineage-forge] [-OutDir dist]
#
# What it changes (temporarily):
#   name      @local/lineage-forge -> dsh-lineage-forge   (market installs use this name)
#   private   true                 -> removed             (npm refuses private packages)
#   description / keywords / license / repository / engines.dsh  -> publish metadata
# It also copies market/index.json, market/icon.svg and this README's sibling files
# into the tarball via the `files` list, so an install from the index carries the docs.

[CmdletBinding()]
param(
  [string]$PackageName = 'dsh-lineage-forge',
  [string]$OutDir = 'dist'
)

$ErrorActionPreference = 'Stop'
$pluginRoot = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $pluginRoot 'package.json'
$backupPath = Join-Path $pluginRoot 'package.json.publish-backup'

if (-not (Test-Path $manifestPath)) { throw "package.json not found at $manifestPath" }
if (Test-Path $backupPath) { throw "stale backup at $backupPath - restore or delete it first (a previous run did not finish)" }

$original = Get-Content -Raw -Encoding UTF8 $manifestPath
Copy-Item $manifestPath $backupPath -Force

try {
  $manifest = $original | ConvertFrom-Json
  $manifest.name = $PackageName
  $manifest.PSObject.Properties.Remove('private')
  $manifest | Add-Member -NotePropertyName license -NotePropertyValue 'MIT' -Force
  $manifest | Add-Member -NotePropertyName keywords -NotePropertyValue @(
    'dsh', 'dsh-plugin', 'lineage', 'reasoning', 'anti-sycophancy',
    'human-in-the-loop', 'logic-graph', 'multi-agent'
  ) -Force
  $manifest | Add-Member -NotePropertyName dsh -NotePropertyValue $manifest.dsh -Force
  if ($manifest.dsh.PSObject.Properties.Name -notcontains 'engines') {
    $manifest.dsh | Add-Member -NotePropertyName engines -NotePropertyValue ([pscustomobject]@{ dsh = '>=0.2.2-rc.3' }) -Force
  }
  if ($manifest.PSObject.Properties.Name -notcontains 'files') {
    $manifest | Add-Member -NotePropertyName files -NotePropertyValue @('index.js', 'client.js', 'icon.svg', 'locale', 'cordis.patch.yml', 'README.md', 'market') -Force
  } else {
    $manifest.files = @($manifest.files) + @('README.md', 'market')
  }

  $json = $manifest | ConvertTo-Json -Depth 20
  [System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

  $distPath = Join-Path $pluginRoot $OutDir
  New-Item -ItemType Directory -Force -Path $distPath | Out-Null
  Push-Location $pluginRoot
  try {
    $packed = npm pack --pack-destination $distPath --json 2>&1 | Out-String
    Write-Output $packed
  } finally {
    Pop-Location
  }

  $tarballs = Get-ChildItem $distPath -Filter "$PackageName-*.tgz" | Sort-Object LastWriteTime -Descending
  if ($tarballs.Count -eq 0) { throw "npm pack produced no tarball in $distPath" }
  $tarball = $tarballs[0]

  Write-Output ''
  Write-Output "packed: $($tarball.FullName) ($([math]::Round($tarball.Length / 1KB, 1)) KiB)"
  Write-Output ''
  Write-Output 'Next (needs your own npm account - this script does not publish):'
  Write-Output "  npm login"
  Write-Output "  npm publish `"$($tarball.FullName)`" --access public"
  Write-Output ''
  Write-Output "Then keep market/index.json in sync: plugins[0].name = $PackageName, versions[0].version = $($manifest.version), versions[0].publishTimestamp = $([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
} finally {
  Copy-Item $backupPath $manifestPath -Force
  Remove-Item $backupPath -Force
  Write-Output 'package.json restored (local link install unaffected).'
}
