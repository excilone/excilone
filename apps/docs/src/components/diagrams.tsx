import { useId } from 'react'

export function DependencyGraph() {
  const id = useId()
  return (
    <figure className="graph-frame">
      <div className="panel-strip">
        <span>Dependency graph</span>
        <span>01 / scope</span>
      </div>
      <svg
        viewBox="0 0 520 276"
        role="img"
        aria-labelledby={`${id}-title ${id}-description`}
      >
        <title id={`${id}-title`}>A shared dependency graph</title>
        <desc id={`${id}-description`}>
          A request binding feeds a user task. Both permissions and profile consume that
          same user task.
        </desc>
        <g fill="none" stroke="var(--outline)" strokeWidth="1">
          <path d="M34 65H486M34 132H486M34 199H486" opacity=".5" />
          <path
            d="M170 132H195M325 132h29l24-52h22M354 132l24 52h22"
            stroke="var(--cyan)"
            strokeWidth="2"
          />
          <path
            d="M38 107h120l12 12v38H38zM195 107h118l12 12v38H195z"
            fill="var(--surface)"
          />
          <path
            d="M400 55h88l10 10v39h-98zM400 159h88l10 10v39h-98z"
            fill="var(--surface)"
          />
          <path d="M195 107h118l12 12v38H195z" stroke="var(--orange)" />
        </g>
        <g fill="var(--cyan)">
          <rect x="166" y="129" width="6" height="6" />
          <rect x="351" y="129" width="6" height="6" />
          <rect x="396" y="77" width="6" height="6" />
          <rect x="396" y="181" width="6" height="6" />
        </g>
        <g className="graph-text">
          <text x="50" y="137">
            Request binding
          </text>
          <text x="209" y="137">
            User task
          </text>
          <text x="410" y="85">
            Permissions
          </text>
          <text x="410" y="189">
            Profile
          </text>
        </g>
        <g className="graph-label">
          <text x="39" y="97">
            INPUT
          </text>
          <text x="196" y="97">
            RESOLVE ONCE
          </text>
          <text x="39" y="239">
            SHARED WITHIN ONE RESOLUTION
          </text>
        </g>
      </svg>
      <figcaption className="panel-strip">
        <span>
          <i className="signal" /> Cached execution
        </span>
        <span>Two consumers · one task</span>
      </figcaption>
    </figure>
  )
}

export function ResolutionPipeline() {
  return (
    <figure className="pipeline">
      <ol aria-label="Stages of a resolution">
        <li>
          <span>01</span>
          <strong>Plan</strong>
          <small>Traverse dependencies and identify tokens.</small>
        </li>
        <li>
          <span>02</span>
          <strong>Evaluate</strong>
          <small>Read scopes and reuse cached executions.</small>
        </li>
        <li>
          <span>03</span>
          <strong>Clean up</strong>
          <small>Wait for pending work and close local services.</small>
        </li>
      </ol>
      <figcaption>
        Each <code>Result.get()</code> creates its own resolution.
      </figcaption>
    </figure>
  )
}
