import type { InstalledBinding, Token } from './bindings.js'
import type { Unit, UnitKey } from './unit.js'

export const definition: unique symbol = Symbol.for('@excilone/core:definition')

export interface TaskDefinition {
  readonly kind: 'task'
  readonly label: string
  readonly sync: boolean
  readonly dependencies: readonly (readonly [UnitKey, Unit])[]
  readonly factory: (values: Record<UnitKey, unknown>) => unknown
}

export type UnitDefinition =
  | TaskDefinition
  | { readonly kind: 'token'; readonly label: string; readonly sync: true }
  | {
      readonly kind: 'scope'
      readonly label: string
      readonly sync: boolean
      readonly unit: Unit
      readonly bindings: ReadonlyMap<Token<unknown>, InstalledBinding>
    }
