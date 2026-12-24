import { createFileRoute } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, Boxes, CircuitBoard, Network } from 'lucide-react'
import { core, packages } from '../catalog.js'
import { DependencyGraph } from '../components/diagrams.js'
import { DocLink, Footer, SiteHeader } from '../components/navigation.js'

export const Route = createFileRoute('/')({ component: Home })

const features = [
  {
    icon: Network,
    title: 'Dependency graphs',
    description:
      'Declare named inputs once. Excilone infers types across the full graph.',
    path: '',
  },
  {
    icon: CircuitBoard,
    title: 'Scoped caching',
    description:
      'Share work while bindings match, and override inputs for a single branch.',
    path: 'scopes/',
  },
  {
    icon: Boxes,
    title: 'Managed resources',
    description: 'Start services on demand and close them at the end of their lifetime.',
    path: 'services/',
  },
]

function Home() {
  return (
    <>
      <SiteHeader />
      <main className="landing-shell" id="main-content">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="signal" /> JavaScript / TypeScript
            </p>
            <h1>
              Dependency
              <br />
              injection with
              <br />
              <em>clear boundaries.</em>
            </h1>
            <p className="hero-description">
              Compose typed dependency graphs, reuse work by scope, and manage a
              resource’s lifetime with the same resolver.
            </p>
            <div className="hero-actions">
              <DocLink className="button button-primary" href={`/docs/${core.id}/`}>
                Read the guide <ArrowRight size={18} />
              </DocLink>
              <DocLink
                className="button button-outline"
                href={`/docs/${core.id}/${core.latest}/api/`}
              >
                API reference
              </DocLink>
            </div>
            <div className="install-line">
              <span aria-hidden="true">$</span> <code>npm install @excilone/core</code>
            </div>
          </div>
          <DependencyGraph />
        </section>
        <section className="info-strip" aria-label="Project information">
          <div>
            <span>Stable release</span>
            <strong>v{core.latest}</strong>
          </div>
          <div>
            <span>Minimum runtime</span>
            <strong>Node.js 24</strong>
          </div>
          <div>
            <span>License</span>
            <strong>Apache-2.0</strong>
          </div>
        </section>
        <section className="feature-section">
          <p className="eyebrow">01 / Core concepts</p>
          <h2>What the resolver handles</h2>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, description, path }) => (
              <DocLink
                key={title}
                className="feature-card"
                href={`/docs/${core.id}/${core.latest}/${path}`}
              >
                <Icon size={24} />
                <h3>{title}</h3>
                <p>{description}</p>
                <span>
                  Explore <ArrowUpRight aria-hidden="true" size={16} />
                </span>
              </DocLink>
            ))}
          </div>
        </section>
        <section className="package-section">
          <div>
            <p className="eyebrow">02 / Packages</p>
            <h2>Find a package guide</h2>
          </div>
          <div className="package-list">
            {packages.map((pkg) => (
              <DocLink className="package-row" key={pkg.id} href={`/docs/${pkg.id}/`}>
                <strong>{pkg.name}</strong>
                <span>{pkg.description}</span>
                <ArrowRight size={18} />
              </DocLink>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
