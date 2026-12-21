import {
  type Container,
  createContainer as createContainerInternal,
} from './internal/container.js'
import { createUnit, type Unit } from './protocol.js'
import { resolveTask, type TaskFactory, type TaskPayload } from './resolvers/task.js'
import { bindToken, noToken, type Token } from './resolvers/token.js'

export function createTask<T>(
  factory: TaskFactory<T | Promise<T>, false, []>,
  tag?: string
): Unit<T, false>
export function createTask<T, D extends readonly Unit[] = []>(
  payload: TaskPayload<T | Promise<T>, false, D>,
  tag?: string
): Unit<T, false>
export function createTask<T, D extends readonly Unit[] = []>(
  payload: TaskPayload<T | Promise<T>, false, D> | TaskFactory<T | Promise<T>, false, D>,
  tag?: string
) {
  const id = Symbol(tag)
  const deps: readonly Unit[] = typeof payload === 'function' ? [] : payload.using
  const factory = typeof payload === 'function' ? payload : payload.factory

  return createUnit(Symbol(tag), (ctx) => resolveTask(id, deps, false, factory, ctx), {
    sync: false,
    force: false,
  })
}

export function createSyncTask<T>(
  factory: TaskFactory<T, true, []>,
  tag?: string
): Unit<T, true>
export function createSyncTask<T, const D extends readonly Unit[] = []>(
  payload: TaskPayload<T, true, D>,
  tag?: string
): Unit<T, true>
export function createSyncTask<T, const D extends readonly Unit[] = []>(
  payload: TaskPayload<T, true, D> | TaskFactory<T, true, D>,
  tag?: string
) {
  const id = Symbol(tag)
  const deps: readonly Unit[] = typeof payload === 'function' ? [] : payload.using
  const factory = typeof payload === 'function' ? payload : payload.factory

  return createUnit(Symbol(tag), (ctx) => resolveTask(id, deps, true, factory, ctx), {
    sync: true,
    force: false,
  })
}

export function createToken<T>(tag?: string): Token<T> {
  const id = Symbol(tag)

  return {
    ...createUnit(id, (ctx) => noToken(id, ctx), {
      sync: true,
    }),
    bind(data: T) {
      return createUnit(id, (ctx) => bindToken(data, ctx), {
        sync: true,
        force: true,
      })
    },
  }
}

export function createContainer(): Container<false> {
  return createContainerInternal(false)
}

export function createSyncContainer(): Container<true> {
  return createContainerInternal(true)
}

export function resolve<T>(unit: Unit<T>): Promise<T> {
  return createContainer().get(unit)
}

export { as } from './resolvers/task.js'

export function resolveSync<T, S extends boolean>(
  unit: Unit<T, S>
): S extends true ? T : Promise<T> {
  return createSyncContainer().get(unit)
}

export type { UnitKey } from './internal/meta.js'
export type * from './protocol.js'
