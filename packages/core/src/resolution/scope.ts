import type { InstalledBinding } from '../units/bindings.js'
import type { TokenDefinition } from '../units/definition.js'

export interface Scope {
  readonly bindings: ReadonlyMap<symbol, InstalledBinding>
  readonly parent?: Scope
}

export function findBinding(
  scope: Scope,
  token: TokenDefinition
): InstalledBinding | undefined {
  for (let current: Scope | undefined = scope; current; current = current.parent) {
    const binding = current.bindings.get(token.identity)
    if (binding) return binding
  }
  return token.fallback ?? token.baseFallback
}
