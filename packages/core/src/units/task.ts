import {
  type ErrorCallback,
  type ErrorClass,
  type ErrorRegistration,
  registerErrorHandler,
} from '../resolution/error-handlers.js'
import { definition, type TaskDefinition } from './definition.js'
import type { Unit, UnitKey } from './unit.js'

/** Named units supplied to a task or service. */
export type Dependencies = Readonly<Record<UnitKey, Unit>>

/** The values received by a factory, including promises for async units in sync factories. */
export type ResolvedDependencies<D extends Dependencies, S extends boolean> = {
  [K in keyof D]: D[K] extends Unit<infer T, infer Sync>
    ? Sync extends true
      ? T
      : S extends true
        ? Promise<Awaited<T>>
        : Awaited<T>
    : never
}

/** A function that produces a task's result from its dependencies. */
export type TaskFactory<T, S extends boolean, D extends Dependencies> = (
  values: ResolvedDependencies<D, S>
) => T

type TaskResult<T, S extends boolean> = S extends true ? T : Awaited<T>

/** A cached computation with typed dependencies and an optional recovery policy. */
export interface Task<T = unknown, S extends boolean = boolean> extends Unit<T, S> {
  /** Return a variant that handles a matching error. The most specific class wins. */
  mapError<E extends Error, V>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, V>
  ): Task<T | TaskResult<V, S>, S>
  /** Return a variant with a fallback for errors not matched by another mapper. */
  mapError<V>(callback: ErrorCallback<unknown, V>): Task<T | TaskResult<V, S>, S>
}

interface TaskOptions<T, S extends boolean, D extends Dependencies> {
  using: D
  factory: TaskFactory<T, S, D>
}

/** Create an asynchronous task with no dependencies. */
export function createTask<T>(factory: () => T, tag?: string): Task<Awaited<T>, false>
/** Create an asynchronous task that awaits its asynchronous dependencies. */
export function createTask<T, D extends Dependencies>(
  options: TaskOptions<T, false, D>,
  tag?: string
): Task<Awaited<T>, false>
export function createTask<T, D extends Dependencies>(
  payload: TaskOptions<T, false, D> | (() => T),
  tag?: string
): Task<Awaited<T>, false> {
  return createTaskUnit(payload, false, tag)
}

/** Create a synchronous task with no dependencies. Its return value is kept as-is. */
export function createSyncTask<T>(factory: () => T, tag?: string): Task<T, true>
/** Create a synchronous task that receives asynchronous dependencies as promises. */
export function createSyncTask<T, D extends Dependencies>(
  options: TaskOptions<T, true, D>,
  tag?: string
): Task<T, true>
export function createSyncTask<T, D extends Dependencies>(
  payload: TaskOptions<T, true, D> | (() => T),
  tag?: string
): Task<T, true> {
  return createTaskUnit(payload, true, tag)
}

function createTaskUnit<T, S extends boolean, D extends Dependencies>(
  payload: TaskOptions<T, S, D> | (() => T),
  sync: S,
  tag: string | undefined
): Task<TaskResult<T, S>, S> {
  const using = typeof payload === 'function' ? {} : payload.using
  const factory = typeof payload === 'function' ? payload : payload.factory

  return defineTask({
    kind: 'task',
    label: tag ?? 'Task',
    sync,
    dependencies: dependencyEntries(using),
    factory: (values) => factory(values as ResolvedDependencies<D, S>),
  })
}

export function dependencyEntries(using: Dependencies) {
  return Reflect.ownKeys(using).map((key) => [key, using[key]] as const)
}

function defineTask<T, S extends boolean>(
  task: TaskDefinition & { sync: S }
): Task<T, S> {
  const unit: Task<T, S> = Object.freeze({
    [definition]: Object.freeze(task),
    mapError<E extends Error, V>(...registration: ErrorRegistration<E, V>) {
      return defineTask<T | TaskResult<V, S>, S>({
        ...task,
        recovery: {
          source: task.recovery?.source ?? unit,
          handlers: registerErrorHandler(task.recovery?.handlers, registration),
        },
      })
    },
  })
  return unit
}
