import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Github, Search } from 'lucide-react'
import { type ComponentProps, useId, useRef, useState } from 'react'
import { asset, core, findVersion, type Package, type Version } from '../catalog.js'

export function DocLink({
  href,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & { href: string }) {
  const [route, hash] = href.slice('/docs/'.length).split('#')
  return (
    <Link
      to="/docs/$/"
      params={{ _splat: route.replace(/\/$/, '') }}
      activeOptions={{ exact: true }}
      hash={hash}
      {...props}
    />
  )
}

export function SiteHeader({
  pkg = core,
  version = findVersion(core, core.latest),
}: {
  pkg?: Package
  version?: Version
}) {
  const prefix = `/docs/${pkg.id}/${version?.id ?? pkg.latest}/`
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="wordmark" to="/" aria-label="Excilone home">
          <img alt="" src={asset('excilone.webp')} width="34" height="34" />
          <span>EXCILONE</span>
        </Link>
        <nav className="top-nav" aria-label="Primary navigation">
          <DocLink href={prefix}>Guide</DocLink>
          <DocLink href={`${prefix}api/`}>API</DocLink>
          <a
            className="github-nav"
            href="https://github.com/excilone/excilone"
            aria-label="GitHub repository"
          >
            <Github size={18} /> <span>GitHub</span>
          </a>
        </nav>
        {version && (
          <SearchDialog key={`${pkg.id}/${version.id}`} pkg={pkg} version={version} />
        )}
      </div>
    </header>
  )
}

interface SearchEntry {
  url: string
  title: string
  description: string
  text: string
}

function SearchDialog({ pkg, version }: { pkg: Package; version: Version }) {
  const title = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const queryField = useRef<HTMLInputElement>(null)
  const index = useRef<Promise<SearchEntry[]> | undefined>(undefined)
  const [entries, setEntries] = useState<SearchEntry[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  async function open() {
    dialog.current?.showModal()
    queryField.current?.focus()
    if (entries.length > 0) return
    setLoading(true)
    setFailed(false)
    try {
      index.current ??= fetch(asset(`search/${pkg.id}/${version.id}.json`)).then(
        (response) => {
          if (!response.ok) throw new Error('Search index unavailable')
          return response.json() as Promise<SearchEntry[]>
        }
      )
      setEntries(await index.current)
    } catch {
      setFailed(true)
      index.current = undefined
    } finally {
      setLoading(false)
    }
  }
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const results =
    terms.length === 0
      ? []
      : entries
          .map((entry) => {
            const title = entry.title.toLowerCase()
            const description = entry.description.toLowerCase()
            const text = entry.text.toLowerCase()
            const scores = terms.map((term) =>
              title.includes(term)
                ? 8
                : description.includes(term)
                  ? 3
                  : Number(text.includes(term))
            )
            return {
              entry,
              score: scores.every(Boolean)
                ? scores.reduce((sum, score) => sum + score, 0)
                : 0,
            }
          })
          .filter(({ score }) => score > 0)
          .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
          .slice(0, 12)

  return (
    <>
      <button
        className="search-trigger"
        type="button"
        aria-label="Search documentation"
        onClick={() => void open()}
      >
        <Search size={17} />
        <span>Search</span>
      </button>
      <dialog className="search-dialog" aria-labelledby={title} ref={dialog}>
        <div className="panel-strip">
          <span id={title}>
            Search · {pkg.name} / {version.id}
          </span>
          <form method="dialog">
            <button className="quiet-button" type="submit">
              Close
            </button>
          </form>
        </div>
        <div className="search-body">
          <label className="search-label" htmlFor={`${title}-query`}>
            Search documentation
          </label>
          <input
            ref={queryField}
            id={`${title}-query`}
            type="search"
            placeholder="Search this version…"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <p className="search-status" aria-live="polite">
            {failed
              ? 'Could not load the search index.'
              : loading
                ? 'Loading index…'
                : terms.length > 0
                  ? `${results.length} results`
                  : 'Search guides and API signatures.'}
          </p>
          <ul className="search-results">
            {results.map(({ entry }) => (
              <li key={entry.url}>
                <DocLink href={entry.url} onClick={() => dialog.current?.close()}>
                  <span>{entry.title}</span>
                  <ArrowUpRight size={16} />
                  {entry.description && <small>{entry.description}</small>}
                </DocLink>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <span>EXCILONE / DOCUMENTATION</span>
      <a href="https://github.com/excilone/excilone/blob/main/LICENSE">Apache-2.0</a>
    </footer>
  )
}
