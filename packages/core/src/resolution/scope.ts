import { MissingBindingError } from '../errors.js'
import type { InstalledBinding, Token } from '../units/bindings.js'
import { definition } from '../units/definition.js'

export interface Scope {
  readonly bindings: ReadonlyMap<Token<unknown>, InstalledBinding>
  readonly parent?: Scope
}

export function lookupBinding(scope: Scope, token: Token<unknown>): InstalledBinding {
  for (let current: Scope | undefined = scope; current; current = current.parent) {
    const binding = current.bindings.get(token)
    if (binding) return binding
  }
  throw new MissingBindingError(token[definition].label)
}
