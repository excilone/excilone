import type { definition, UnitDefinition } from './definition.js'

/** Property names accepted in a dependency map. */
export type UnitKey = string | symbol

/** A resolvable token, task, service, or scoped unit. */
export interface Unit<T = unknown, S extends boolean = boolean> {
  /** @internal */
  readonly [definition]: UnitDefinition & {
    readonly sync: S
    // Wrap T so inferring it from this optional field preserves undefined.
    readonly result?: { readonly value: T }
  }
}
