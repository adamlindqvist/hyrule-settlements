import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const worker = await readFile(new URL('./sw.js', import.meta.url), 'utf8')
const manifest = {}
for (const path of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const file = pathToFileURL(path.parentPath + '/' + path.name)
  const url = file.href.slice(dist.href.length)
  if (url === 'sw.js') continue
  manifest[url] = 'sha256-' + createHash('sha256').update(await readFile(file)).digest('base64')
}

const assets = JSON.stringify(manifest, Object.keys(manifest).sort(), 2)
const version = createHash('sha256').update(assets).update(worker).digest('hex')
await writeFile(new URL('sw.js', dist), `const version = '${version}'\nconst assets = ${assets}\n${worker}`)
