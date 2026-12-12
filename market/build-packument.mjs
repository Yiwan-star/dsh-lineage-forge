// Build a minimal npm packument for one packed tarball, so a dsh market entry can
// point at a local registry (`"source": {"type":"npm","registry":"http://127.0.0.1:8823"}`)
// and actually install without any npm account.
//
//   node build-packument.mjs ../dist/dsh-lineage-forge-0.6.1.tgz http://127.0.0.1:8823
//
// Writes registry/<name>.json and copies the tarball under registry/tarballs/.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const tarball = process.argv[2] ?? join(here, '..', 'dist', 'dsh-lineage-forge-0.6.1.tgz')
const base = (process.argv[3] ?? 'http://127.0.0.1:8823').replace(/\/+$/, '')

const bytes = readFileSync(tarball)
const manifest = JSON.parse(execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], { encoding: 'utf8' }))
const shasum = createHash('sha1').update(bytes).digest('hex')
const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`

const tarballName = basename(tarball)
const tarballPath = `${manifest.name}/-/${tarballName}`

const version = {
  ...manifest,
  dist: {
    tarball: `${base}/${tarballPath}`,
    shasum,
    integrity,
  },
}

const packument = {
  name: manifest.name,
  'dist-tags': { latest: manifest.version },
  versions: { [manifest.version]: version },
  // pnpm/arborist read `time` for resolution ordering and `_id` for identity.
  time: { created: new Date().toISOString(), modified: new Date().toISOString(), [manifest.version]: new Date().toISOString() },
  _id: manifest.name,
}

const registryDir = join(here, 'registry')
const tarballDir = join(registryDir, 'tarballs')
mkdirSync(tarballDir, { recursive: true })
copyFileSync(tarball, join(tarballDir, tarballName))
writeFileSync(join(registryDir, `${manifest.name}.json`), `${JSON.stringify(packument, null, 2)}\n`, 'utf8')

console.log(JSON.stringify({
  ok: true,
  name: manifest.name,
  version: manifest.version,
  shasum,
  packument: `registry/${manifest.name}.json`,
  tarball: `registry/tarballs/${tarballName}`,
  tarballUrl: `${base}/${tarballPath}`,
}, null, 2))
