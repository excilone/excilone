import type { definition, UnitDefinition } from './definition.js'

export type UnitKey = string | symbol

export interface Unit<T = unknown, S extends boolean = boolean> {
  readonly [definition]: UnitDefinition & {
    readonly sync: S
    // Wrap T so inferring it from this optional field preserves undefined.
    readonly result?: { readonly value: T }
  }
}
