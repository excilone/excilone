import { MissingBindingError } from '../errors.js'
import type { Unit, UnitGenerator, UnitScope } from '../protocol.js'

export interface Token<T> extends Unit<T, true> {
  bind(data: T): Unit<T, true>
}

export function* noToken<T>(id: symbol, scope: UnitScope<T>): UnitGenerator<T> {
  return (yield scope.execute(() => {
    throw new MissingBindingError(id.toString())
  }, true)) as T
}

export function* bindToken<T>(data: T, scope: UnitScope<T>): UnitGenerator<T> {
  scope.bump()
  scope.update(data)
  return data
}
