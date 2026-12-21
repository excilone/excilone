import { DuplicateDependencyError } from '../errors.js'
import { type Unit, type UnitGenerator, UnitId, type UnitScope } from '../protocol.js'

export type UnitKey = string | symbol

const Key = Symbol.for('@excilone/core:key')

export type NamedUnit<U extends Unit, K extends UnitKey> = U & {
  [Key]?: K
}

export interface TaskPayload<T, S extends boolean, D extends readonly Unit[]> {
  using: D
  factory: TaskFactory<T, S, D>
}

export type TaskFactory<T, S extends boolean, D extends readonly Unit[]> = (
  deps: MapUnits<S, D>
) => T

export type MapUnits<S extends boolean, D extends readonly Unit[]> = {
  [K in D[number] as K extends NamedUnit<Unit, infer N> ? N : never]: K extends Unit<
    infer T,
    infer CSync
  >
    ? CSync extends true
      ? T
      : S extends true
        ? Promise<T>
        : Awaited<T>
    : never
}

export function as<U extends Unit, K extends UnitKey>(unit: U, key: K): NamedUnit<U, K> {
  return {
    ...unit,
    [Key]: key,
  }
}

export function* resolveTask<T, D extends readonly Unit[], S extends boolean>(
  id: symbol,
  deps: D,
  sync: S,
  factory: (deps: MapUnits<S, D>) => T,
  scope: UnitScope<T>
): UnitGenerator<T> {
  const values: Record<UnitKey, unknown> = {}

  for (const dependency of deps) {
    const dep = dependency as NamedUnit<Unit, UnitKey>
    if (Key in dep && dep[Key] !== undefined && dep[Key] in values)
      throw new DuplicateDependencyError(id.toString(), dep[UnitId].toString())

    const value = yield* scope.getDependency(dep)
    if (dep[Key] !== undefined) values[dep[Key]] = value
  }

  const value = (yield scope.execute(() => factory(values as MapUnits<S, D>), sync)) as T

  scope.update(value)

  return value
}
