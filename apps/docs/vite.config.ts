import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { fumadocsMdx } from 'fumadocs-mdx/vite'
import { defineConfig } from 'vite'
// biome-ignore lint/correctness/useImportExtensions: this is generated JSON, not JavaScript.
import manifest from './.generated/manifest.json' with { type: 'json' }

const paths = [
  '/',
  '/404',
  ...manifest.flatMap((pkg) => [
    `/docs/${pkg.id}/`,
    ...pkg.versions.flatMap((version) => version.pages.map((page) => page.url)),
  ]),
]
const base = (process.env.DOCS_BASE_PATH ?? '').replace(/\/$/, '')

export default defineConfig({
  base: `${base}/`,
  publicDir: '.generated/public',
  plugins: [
    fumadocsMdx(),
    tailwindcss(),
    tanstackStart({
      router: { basepath: base || '/' },
      pages: paths.map((path) => ({
        path,
        ...(path === '/404' && { prerender: { outputPath: '/404.html' } }),
      })),
      prerender: {
        enabled: true,
        autoSubfolderIndex: true,
        autoStaticPathsDiscovery: false,
        crawlLinks: false,
        failOnError: true,
      },
    }),
    react(),
  ],
  resolve: { noExternal: ['fumadocs-core', 'fumadocs-ui', 'fumadocs-mdx'] },
})
