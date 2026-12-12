// Validate a format-1 DSH plugin market index with the official validator.
// Usage: node validate-index.mjs [index.json] [index-url]
// The index URL matters: relative icon references resolve against it, and the
// reader requires an absolute http(s) URL, so pass the URL you will serve it from.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = resolve(process.argv[2] ?? 'index.json')
const indexUrl = process.argv[3] ?? 'http://127.0.0.1:8823/index.json'

const modulePath = process.env.DSH_MARKET_INDEX_MODULE
  ?? 'file:///E:/DeepSeek/resources/app/dsh/node_modules/@deepseek-ai/dsh-plugin-market-index/lib/index.js'
const { parseMarketIndex, marketInstallTarget } = await import(modulePath)

const value = JSON.parse(readFileSync(file, 'utf8'))
try {
  const index = parseMarketIndex(value, indexUrl)
  const summary = index.plugins.map(plugin => ({
    name: plugin.name,
    title: plugin.title,
    icon: plugin.icon ?? null,
    category: plugin.metadata.category ?? null,
    labels: plugin.metadata.labels,
    latest: plugin.versions[0].version,
    install: marketInstallTarget(plugin.name, plugin.versions[0]),
  }))
  console.log(JSON.stringify({ ok: true, format: index.format, indexUrl, plugins: summary }, null, 2))
} catch (error) {
  console.log(JSON.stringify({ ok: false, path: error?.path, reason: error?.reason ?? String(error) }, null, 2))
  process.exitCode = 1
}
