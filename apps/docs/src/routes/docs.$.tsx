import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import defaultMdxComponents from 'fumadocs-ui/mdx'
import { ChevronDown, GitCommitHorizontal } from 'lucide-react'
import { type ComponentProps, use } from 'react'
import {
  asset,
  findPage,
  findVersion,
  type Package,
  type Page,
  packages,
  type Version,
} from '../catalog.js'
import { DependencyGraph, ResolutionPipeline } from '../components/diagrams.js'
import { BindingLab, hasLiveDemo, ServiceLab } from '../components/labs.js'
import { DocLink, Footer, SiteHeader } from '../components/navigation.js'
import { docsClient } from '../content.js'

export const Route = createFileRoute('/docs/$')({
  loader: async ({ params }) => {
    const [packageId, versionId, ...segments] = (params._splat ?? '')
      .split('/')
      .filter(Boolean)
    const pkg = packages.find((entry) => entry.id === packageId)
    if (!pkg) throw notFound()
    const version = findVersion(pkg, versionId ?? pkg.latest)
    const page = version && findPage(version, segments.join('/'))
    if (!version || !page) throw notFound()
    const content = docsClient.getPage(page.file)
    if (!content) throw new Error(`Missing MDX for ${page.url}`)
    await content.preload()
    return { packageId: pkg.id, versionId: version.id, path: page.path, page }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { page, versionId } = loaderData
    const origin = import.meta.env.VITE_DOCS_ORIGIN
    return {
      meta: [
        { title: `${page.title} · ${loaderData.packageId} ${versionId} — Excilone` },
        {
          name: 'description',
          content: page.description || 'Excilone package API reference.',
        },
        ...(versionId === 'next' ? [{ name: 'robots', content: 'noindex' }] : []),
      ],
      links: origin
        ? [{ rel: 'canonical', href: new URL(asset(page.url.slice(1)), origin).href }]
        : [],
    }
  },
  component: DocsPage,
})

function GuideLink({ href, base, ...props }: ComponentProps<'a'> & { base: string }) {
  if (href && !href.startsWith('#')) {
    const url = new URL(href, `https://docs.invalid${base}`)
    if (url.hostname === 'docs.invalid' && url.pathname.startsWith('/docs/')) {
      return <DocLink href={`${url.pathname}${url.hash}`} {...props} />
    }
  }
  return <a href={href} {...props} />
}

const mdxComponents = {
  ...defaultMdxComponents,
  DependencyGraph,
  ResolutionPipeline,
}

function Contents({
  pkg,
  version,
  page,
}: {
  pkg: Package
  version: Version
  page: Page
}) {
  const navigate = useNavigate()
  const guides = version.pages.filter((item) => !item.path.startsWith('api'))
  const api = version.pages.filter((item) => /^api(?:\/[^/]+)?$/.test(item.path))
  const listing = [
    { label: 'Guide', pages: guides },
    { label: 'Reference', pages: api },
  ]
  return (
    <>
      <div className="doc-selects">
        {packages.length > 1 && (
          <label>
            Package
            <select
              value={pkg.id}
              onChange={(event) => {
                void navigate({
                  to: '/docs/$/',
                  params: { _splat: event.currentTarget.value },
                })
              }}
            >
              {packages.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Version
          <select
            value={version.id}
            onChange={(event) => {
              const target = findVersion(pkg, event.currentTarget.value)
              if (!target) return
              const path = findPage(target, page.path)?.path ?? ''
              void navigate({
                to: '/docs/$/',
                params: {
                  _splat: path
                    ? `${pkg.id}/${target.id}/${path}`
                    : `${pkg.id}/${target.id}`,
                },
              })
            }}
          >
            {pkg.versions.map(({ id }) => (
              <option key={id} value={id}>
                {id === 'next'
                  ? 'Next · unreleased'
                  : `${id}${id === pkg.latest ? ' · stable' : ''}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {listing.map((section) => (
        <nav key={section.label} aria-label={section.label} className="section-nav">
          <p>{section.label}</p>
          {section.pages.map((entry) => (
            <DocLink
              href={entry.url}
              key={entry.path}
              aria-current={entry.path === page.path ? 'page' : undefined}
            >
              {entry.title}
            </DocLink>
          ))}
        </nav>
      ))}
    </>
  )
}

function DocsPage() {
  const { page, packageId, versionId } = Route.useLoaderData()
  const pkg = packages.find((candidate) => candidate.id === packageId)
  const version = pkg && findVersion(pkg, versionId)
  const content = docsClient.getPage(page.file)
  if (!pkg || !version || !content) throw new Error('Invalid documentation manifest')
  const { toc } = use(content.load())
  const Body = content.body
  const isApi = page.path.startsWith('api')
  const sourceRef = version.ref
  return (
    <>
      <SiteHeader pkg={pkg} version={version} />
      <div className="doc-shell">
        <aside className="doc-sidebar" aria-label="Documentation navigation">
          <p className="sidebar-package">{pkg.name}</p>
          <Contents pkg={pkg} version={version} page={page} />
        </aside>
        <details className="mobile-contents" key={page.url}>
          <summary>
            Browse documentation <ChevronDown size={16} />
          </summary>
          <Contents pkg={pkg} version={version} page={page} />
        </details>
        <main id="main-content" className="doc-main">
          <header className="doc-heading">
            <p className="eyebrow">
              {pkg.name} <span>/</span> {isApi ? 'API reference' : 'Guide'}
            </p>
            <h1>{page.title}</h1>
            {page.description && <p className="doc-description">{page.description}</p>}
            {version.id === 'next' && (
              <div className="release-notice">
                <span>
                  <i className="signal" /> Next · unreleased
                </span>
                <a href={`https://github.com/excilone/excilone/commit/${sourceRef}`}>
                  <GitCommitHorizontal size={16} /> {sourceRef.slice(0, 7)}
                </a>
              </div>
            )}
          </header>
          <div className="prose doc-prose">
            <Body
              components={{
                ...mdxComponents,
                a: (props) => <GuideLink base={page.url} {...props} />,
                BindingLab: () =>
                  hasLiveDemo(versionId) ? (
                    <BindingLab version={versionId} />
                  ) : (
                    <p>
                      Sharing the binding runs the factory twice; creating three bindings
                      runs it three times.
                    </p>
                  ),
                ServiceLab: () =>
                  hasLiveDemo(versionId) ? (
                    <ServiceLab version={versionId} />
                  ) : (
                    <p>
                      A local service initializes and disposes for each resolution. A
                      global service initializes once and disposes when the container
                      closes.
                    </p>
                  ),
              }}
            />
          </div>
        </main>
        {toc.length > 0 && (
          <aside className="doc-toc" aria-label="On this page">
            <p>On this page</p>
            <ul>
              {toc
                .filter((item) => item.depth <= 3)
                .map((item) => (
                  <li
                    key={item.url}
                    className={item.depth === 3 ? 'toc-nested' : undefined}
                  >
                    <a href={item.url}>{item.title}</a>
                  </li>
                ))}
            </ul>
          </aside>
        )}
      </div>
      <Footer />
    </>
  )
}
