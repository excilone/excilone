import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const output = join(app, 'dist/client')
const manifest = JSON.parse(await readFile(join(app, '.generated/manifest.json'), 'utf8'))
const base = (process.env.DOCS_BASE_PATH ?? '').replace(/\/$/, '')
const entrypoints = ['/', '/404.html']
const guides = manifest.flatMap((pkg) => pkg.versions.flatMap((version) => version.pages))
const pages = [
  ...entrypoints,
  ...manifest.map((pkg) => `/docs/${pkg.id}/`),
  ...guides.map(({ url }) => url),
]
const origin = 'https://excilone.invalid'

function outputPath(path) {
  return join(
    output,
    /\.[a-z]+$/i.test(path) ? path : `${path.replace(/\/$/, '')}/index.html`
  )
}

const html = new Map(
  await Promise.all(
    pages.map(async (page) => [page, await readFile(outputPath(page), 'utf8')])
  )
)
for (const { url } of guides) {
  const body = html.get(url)
  assert.match(body, /class="doc-heading"/, `No prerendered guide found for ${url}`)
  assert.doesNotMatch(
    body,
    /This page was not found/,
    `Wrong page prerendered for ${url}`
  )
  if (url.includes('/api/')) {
    assert.doesNotMatch(
      body,
      /href="[^"]*\/(?:node_modules|\.\.)\/[^"]*"/,
      `An API source link points outside the package: ${url}`
    )
  }
}

for (const [page, body] of html) {
  for (const [, href] of body.matchAll(
    /<(?:a|img|script|link)\b[^>]*?\b(?:href|src)="([^"]+)"/g
  )) {
    const url = new URL(href, `${origin}${base}${page}`)
    if (url.origin !== origin) continue
    assert.ok(
      !base || url.pathname.startsWith(`${base}/`),
      `${page} links outside the site base: ${href}`
    )
    const path = decodeURI(url.pathname.slice(base.length))
    const normalized = path.endsWith('/') || /\.[a-z]+$/i.test(path) ? path : `${path}/`
    await access(outputPath(normalized)).catch(() => {
      throw new Error(`${page} links to missing output: ${href}`)
    })
    if (url.hash && html.has(normalized)) {
      assert.ok(
        html.get(normalized).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`),
        `${page} links to a missing anchor: ${href}`
      )
    }
  }
}

for (const pkg of manifest) {
  for (const version of pkg.versions) {
    const search = JSON.parse(
      await readFile(join(output, 'search', pkg.id, `${version.id}.json`), 'utf8')
    )
    assert.equal(
      search.length,
      version.pages.length,
      `Incomplete search index for ${pkg.id}/${version.id}`
    )
  }
}

process.stdout.write(`Verified ${pages.length} static pages and their search indexes.\n`)
