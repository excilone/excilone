import { definition } from './definition.js'
import type { Unit, UnitKey } from './unit.js'

export type Dependencies = Readonly<Record<UnitKey, Unit>>

export type ResolvedDependencies<D extends Dependencies, S extends boolean> = {
  [K in keyof D]: D[K] extends Unit<infer T, infer Sync>
    ? Sync extends true
      ? T
      : S extends true
        ? Promise<Awaited<T>>
        : Awaited<T>
    : never
}

export type TaskFactory<T, S extends boolean, D extends Dependencies> = (
  values: ResolvedDependencies<D, S>
) => T

interface TaskOptions<T, S extends boolean, D extends Dependencies> {
  using: D
  factory: TaskFactory<T, S, D>
}

export function createTask<T>(factory: () => T, tag?: string): Unit<Awaited<T>, false>
export function createTask<T, D extends Dependencies>(
  options: TaskOptions<T, false, D>,
  tag?: string
): Unit<Awaited<T>, false>
export function createTask<T, D extends Dependencies>(
  payload: TaskOptions<T, false, D> | (() => T),
  tag?: string
): Unit<Awaited<T>, false> {
  return createTaskUnit(payload, false, tag)
}

export function createSyncTask<T>(factory: () => T, tag?: string): Unit<T, true>
export function createSyncTask<T, D extends Dependencies>(
  options: TaskOptions<T, true, D>,
  tag?: string
): Unit<T, true>
export function createSyncTask<T, D extends Dependencies>(
  payload: TaskOptions<T, true, D> | (() => T),
  tag?: string
): Unit<T, true> {
  return createTaskUnit(payload, true, tag)
}

function createTaskUnit<T, S extends boolean, D extends Dependencies>(
  payload: TaskOptions<T, S, D> | (() => T),
  sync: S,
  tag: string | undefined
): Unit<S extends true ? T : Awaited<T>, S> {
  const using = typeof payload === 'function' ? {} : payload.using
  const factory = typeof payload === 'function' ? payload : payload.factory

  return Object.freeze({
    [definition]: Object.freeze({
      kind: 'task',
      label: tag ?? 'Task',
      sync,
      dependencies: Reflect.ownKeys(using).map(
        (key) => [key, (using as Dependencies)[key]] as const
      ),
      factory: (values: Record<UnitKey, unknown>) =>
        factory(values as ResolvedDependencies<D, S>),
    }),
  })
}
