import { Play, RotateCcw } from 'lucide-react'
import { useId, useState } from 'react'

export function hasLiveDemo(version: string) {
  return version === 'next' || version === '0.5.0'
}

function demoCore(version: string) {
  return version === '0.5.0' ? import('@excilone/core-stable') : import('@excilone/core')
}

export function BindingLab({ version }: { version: string }) {
  const id = useId()
  const [reuse, setReuse] = useState(true)
  const [result, setResult] = useState<{ calls: number; values: string[] }>()
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run() {
    setRunning(true)
    setFailed(false)
    try {
      const { createToken, createTask, resolve, withBindings } = await demoCore(version)
      const Name = createToken<string>()
      const binding = Name.bind('John')
      let calls = 0
      const Hello = createTask({
        using: { name: Name },
        factory: ({ name }) => {
          calls++
          return `Hello, ${name}!`
        },
      })
      const Greeting = createTask({
        using: {
          first: withBindings(Hello, [binding]),
          second: withBindings(Hello, [reuse ? binding : Name.bind('John')]),
          third: withBindings(Hello, [Name.bind('John')]),
        },
        factory: ({ first, second, third }) => [first, second, third],
      })
      const values = await resolve(Greeting)
      setResult({ calls, values })
    } catch {
      setFailed(true)
    } finally {
      setRunning(false)
    }
  }

  return (
    <section className="lab" aria-labelledby={id}>
      <div className="panel-strip">
        <span>Interactive demo</span>
        <span>01 / cache</span>
      </div>
      <div className="lab-body">
        <h3 id={id}>Reuse a binding</h3>
        <p>
          All three scopes pass the same string. Change whether the first two pass the
          same binding object.
        </p>
        <div className="lab-controls">
          <label className="check-control">
            <input
              type="checkbox"
              checked={reuse}
              disabled={running}
              onChange={(event) => {
                setReuse(event.currentTarget.checked)
                setResult(undefined)
                setFailed(false)
              }}
            />
            Share the first binding
          </label>
          <button
            className="button button-primary"
            type="button"
            disabled={running}
            onClick={() => void run()}
          >
            <Play size={16} /> Run resolution
          </button>
        </div>
        <output className="lab-output" aria-live="polite">
          {failed
            ? 'Resolution failed.'
            : result
              ? `${result.calls} factory executions · ${result.values.join(' / ')}`
              : 'Run to inspect the execution count.'}
        </output>
      </div>
    </section>
  )
}

export function ServiceLab({ version }: { version: string }) {
  const id = useId()
  const [global, setGlobal] = useState(false)
  const [events, setEvents] = useState<string[]>([])
  const [running, setRunning] = useState(false)

  async function run() {
    setRunning(true)
    const trace: string[] = []
    try {
      const { createService, createTask, createContainer } = await demoCore(version)
      const Resource = createService({
        init: () => {
          trace.push('init')
          return 'resource'
        },
        dispose: () => {
          trace.push('dispose')
        },
      })
      const UseResource = createTask({
        using: { resource: Resource },
        factory: ({ resource }) => {
          trace.push(`use ${resource}`)
        },
      })
      const container = createContainer({ services: global ? [Resource] : [] })
      try {
        await container.resolve(UseResource).get()
        await container.resolve(UseResource).get()
      } finally {
        trace.push('close container')
        await container.close()
      }
    } catch {
      trace.push('operation failed')
    } finally {
      setEvents(trace)
      setRunning(false)
    }
  }

  return (
    <section className="lab" aria-labelledby={id}>
      <div className="panel-strip">
        <span>Interactive demo</span>
        <span>02 / lifetime</span>
      </div>
      <div className="lab-body">
        <h3 id={id}>Trace a resource</h3>
        <p>
          The same task resolves twice, then the container closes. Switch the service
          lifetime to compare the trace.
        </p>
        <div className="lab-controls">
          <label className="check-control">
            <input
              type="checkbox"
              checked={global}
              disabled={running}
              onChange={(event) => {
                setGlobal(event.currentTarget.checked)
                setEvents([])
              }}
            />
            Register as global
          </label>
          <button
            className="button button-primary"
            type="button"
            disabled={running}
            onClick={() => void run()}
          >
            <RotateCcw size={16} /> Trace lifecycle
          </button>
        </div>
        <output className="lab-output" aria-live="polite">
          {events.length > 0
            ? events.join(' → ')
            : 'Run to inspect the service lifecycle.'}
        </output>
      </div>
    </section>
  )
}
