import type { ErrorHandlers } from '../resolution/error-handlers.js'
import type { InstalledBinding } from './bindings.js'
import type { Unit, UnitKey } from './unit.js'

export const definition: unique symbol = Symbol.for('@excilone/core:definition')

export interface TaskDefinition {
  readonly kind: 'task'
  readonly label: string
  readonly sync: boolean
  readonly dependencies: readonly (readonly [UnitKey, Unit])[]
  readonly factory: (values: Record<UnitKey, unknown>) => unknown
  readonly recovery?: {
    readonly source: Unit
    readonly handlers: ErrorHandlers
  }
}

export interface TokenDefinition {
  readonly kind: 'token'
  readonly label: string
  readonly sync: true
  readonly identity: symbol
  readonly baseFallback?: InstalledBinding
  readonly fallback?: InstalledBinding
}

export interface ServiceDefinition {
  readonly kind: 'service'
  readonly label: string
  readonly sync: false
  readonly dependencies: readonly (readonly [UnitKey, Unit])[]
  readonly init: (values: Record<UnitKey, unknown>) => unknown
  readonly dispose: (value: unknown) => void | PromiseLike<void>
  readonly initErrorHandlers?: ErrorHandlers
  readonly disposeErrorHandlers?: ErrorHandlers
}

export type UnitDefinition =
  | TaskDefinition
  | TokenDefinition
  | ServiceDefinition
  | {
      readonly kind: 'scope'
      readonly label: string
      readonly sync: boolean
      readonly unit: Unit
      readonly bindings: ReadonlyMap<symbol, InstalledBinding>
    }
