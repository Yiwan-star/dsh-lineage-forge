// Keep market/index.json in step with the version you actually published.
//
//   node sync-index.mjs            # uses package.json's version
//   node sync-index.mjs 0.6.2      # override
//   node sync-index.mjs --name dsh-lineage-forge
//
// It updates plugins[0].name, upserts versions[] for that version (newest first),
// stamps publishTimestamp with "now" in Unix seconds, and writes UTF-8 without BOM.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const indexFile = join(here, 'index.json')
const manifestFile = join(here, '..', 'package.json')

const args = process.argv.slice(2)
const nameFlag = args.indexOf('--name')
const name = nameFlag >= 0 ? args[nameFlag + 1] : 'dsh-lineage-forge'
const outFlag = args.indexOf('--out')
const outFile = outFlag >= 0 ? join(here, args[outFlag + 1]) : indexFile
const registryFlag = args.indexOf('--registry')
const registry = registryFlag >= 0 ? args[registryFlag + 1] : undefined
const gitFlag = args.indexOf('--git-url')
const gitUrl = gitFlag >= 0 ? args[gitFlag + 1] : undefined
const commitFlag = args.indexOf('--commit')
const commit = commitFlag >= 0 ? args[commitFlag + 1] : undefined
const consumed = new Set([nameFlag, nameFlag + 1, registryFlag, registryFlag + 1, gitFlag, gitFlag + 1, commitFlag, commitFlag + 1, outFlag, outFlag + 1])
const positional = args.filter((arg, position) => !consumed.has(position))
const version = positional[0] ?? JSON.parse(readFileSync(manifestFile, 'utf8')).version
const source = gitUrl
  ? (commit ? { type: 'git', url: gitUrl, commit } : { type: 'git', url: gitUrl })
  : (registry ? { type: 'npm', registry } : { type: 'npm' })

if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`not an exact SemVer version: ${version}`)
  process.exit(1)
}

const index = JSON.parse(readFileSync(existsSync(outFile) ? outFile : indexFile, 'utf8'))
const plugin = index.plugins[0]
plugin.name = name
plugin.versions = (plugin.versions ?? []).filter(entry => entry.version !== version)
plugin.versions.push({
  version,
  publishTimestamp: Math.floor(Date.now() / 1000),
  source,
  engines: { dsh: '>=0.2.2-rc.3' },
})
plugin.versions.sort((left, right) => {
  const parse = value => value.split(/[.-]/).map(part => (/^\d+$/.test(part) ? Number(part) : part))
  const a = parse(left.version)
  const b = parse(right.version)
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x === y) continue
    return x > y ? -1 : 1
  }
  return 0
})
plugin.latest = plugin.versions[0].version

writeFileSync(outFile, `${JSON.stringify(index, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({ ok: true, name, version, versions: plugin.versions.map(entry => entry.version) }))
