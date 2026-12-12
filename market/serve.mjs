// Tiny static server for a local dsh market AND a minimal npm registry, so an index
// entry can point at `{"type":"npm","registry":"http://127.0.0.1:8823"}` and install
// without any npm account.
//
//   node serve.mjs [port] [root]
//
// Routes:
//   /index.json, /icon.svg, ...            static files under root
//   /<package-name>                        registry/<name>.json  (npm packument)
//   /<package-name>/-/<file>.tgz           registry/tarballs/<file>.tgz
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'

const port = Number(process.argv[2] ?? 8823)
const root = resolve(process.argv[3] ?? '.')
const types = {
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
  '.tgz': 'application/octet-stream',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
}

const PACKUMENT = /^\/((?:@[^/]+\/)?[a-z0-9][a-z0-9._-]*)$/i
const TARBALL = /^\/((?:@[^/]+\/)?[a-z0-9][a-z0-9._-]*)\/-\/([^/]+\.tgz)$/i

async function send(response, file, fallbackType) {
  try {
    const bytes = await readFile(file)
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? fallbackType ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    response.end(bytes)
    return true
  } catch {
    return false
  }
}

createServer(async (request, response) => {
  const path = decodeURIComponent((request.url ?? '/').split('?')[0])

  const tarball = TARBALL.exec(path)
  if (tarball) {
    if (await send(response, join(root, 'registry', 'tarballs', tarball[2]))) return
    response.writeHead(404).end('not found')
    return
  }

  const packument = PACKUMENT.exec(path)
  if (packument) {
    if (await send(response, join(root, 'registry', `${packument[1]}.json`), 'application/json')) return
  }

  const target = normalize(join(root, path === '/' ? '/index.json' : path))
  if (!target.startsWith(root)) {
    response.writeHead(403).end('forbidden')
    return
  }
  if (await send(response, target)) return
  response.writeHead(404).end('not found')
}).listen(port, '127.0.0.1', () => {
  console.log(`market + registry served at http://127.0.0.1:${port}/ (root ${root})`)
})
