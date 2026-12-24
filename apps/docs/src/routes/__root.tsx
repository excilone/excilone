import '@fontsource-variable/hubot-sans'
import '@fontsource-variable/commissioner'
import '@fontsource-variable/source-code-pro'
// biome-ignore lint/correctness/useImportExtensions: Vite loads this stylesheet directly.
import '../styles.css'
import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
} from '@tanstack/react-router'
import { RootProvider } from 'fumadocs-ui/provider/tanstack'
import { asset, core } from '../catalog.js'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#0C0E12' },
      { title: 'Excilone — Dependency injection for TypeScript' },
      {
        name: 'description',
        content:
          'Typed dependency graphs, scoped caching, and resource lifecycles for JavaScript and TypeScript.',
      },
    ],
    links: [{ rel: 'icon', type: 'image/webp', href: asset('excilone.webp') }],
  }),
  component: RootDocument,
  notFoundComponent: NotFound,
})

export function NotFound() {
  return (
    <main className="landing-shell not-found" id="main-content">
      <p className="eyebrow">404 / route unavailable</p>
      <h1>This page was not found.</h1>
      <p>It may not exist in the selected version.</p>
      <Link className="button button-primary" to="/docs/$/" params={{ _splat: core.id }}>
        Return to the guide
      </Link>
    </main>
  )
}

function RootDocument() {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <RootProvider theme={{ enabled: false }} search={{ enabled: false }}>
          <Outlet />
        </RootProvider>
        <Scripts />
      </body>
    </html>
  )
}
