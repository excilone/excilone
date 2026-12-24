import {
  type ErrorCallback,
  type ErrorClass,
  type ErrorHandlers,
  type ErrorRegistration,
  recover,
  registerErrorHandler,
} from './resolution/error-handlers.js'
import { planUnit } from './resolution/plan.js'
import { resolveUnit } from './resolution/resolver.js'
import type { Scope } from './resolution/scope.js'
import { ResolutionLifecycle } from './resolution/services.js'
import { type Binding, installBindings } from './units/bindings.js'
import { definition } from './units/definition.js'
import type { Unit } from './units/unit.js'

export interface ResolutionOptions {
  readonly bindings?: readonly Binding[]
}

export interface ContainerOptions {
  readonly bindings?: readonly Binding[]
}

type ResolutionResult<T, S extends boolean, USync extends boolean, F> = S extends true
  ? USync extends true
    ? T | F
    : Promise<T | Awaited<F>>
  : Promise<Awaited<T | F>>

export interface Container<S extends boolean = false> {
  resolve<T, USync extends boolean>(
    unit: Unit<T, USync>,
    options?: ResolutionOptions
  ): Result<T, S, USync>
}

export interface Result<T, S extends boolean, USync extends boolean, F = never> {
  get(): ResolutionResult<T, S, USync, F>
  mapError<E extends Error, V>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, V>
  ): Result<T, S, USync, F | V>
  mapError<V>(callback: ErrorCallback<unknown, V>): Result<T, S, USync, F | V>
}

export function createContainer(options?: ContainerOptions): Container {
  return defineContainer(false, createGetter(options))
}

export function createSyncContainer(options?: ContainerOptions): Container<true> {
  return defineContainer(true, createGetter(options))
}

export function resolve<T>(
  unit: Unit<T>,
  options?: ResolutionOptions
): Promise<Awaited<T>> {
  return createContainer().resolve(unit, options).get()
}

export function resolveSync<T, S extends boolean>(
  unit: Unit<T, S>,
  options?: ResolutionOptions
): ResolutionResult<T, true, S, never> {
  return createSyncContainer().resolve(unit, options).get()
}

function defineContainer<S extends boolean>(
  sync: S,
  getValue: ReturnType<typeof createGetter>
): Container<S> {
  return {
    resolve<T, USync extends boolean>(unit: Unit<T, USync>, options?: ResolutionOptions) {
      return defineResult(sync, unit, (lifecycle) => getValue(unit, options, lifecycle))
    },
  }
}

function defineResult<T, S extends boolean, USync extends boolean, F = never>(
  sync: S,
  unit: Unit<T, USync>,
  getValue: (lifecycle?: ResolutionLifecycle) => unknown,
  errorHandlers?: ErrorHandlers
): Result<T, S, USync, F> {
  function getSync(): unknown {
    try {
      return getValue()
    } catch (error) {
      if (errorHandlers) return recover(errorHandlers, error)
      throw error
    }
  }

  function getAsync(): Promise<unknown> {
    const lifecycle = new ResolutionLifecycle()
    return lifecycle.run(async () => {
      try {
        return await getValue(sync ? undefined : lifecycle)
      } catch (error) {
        if (errorHandlers) return recover(errorHandlers, error)
        throw error
      }
    })
  }

  return {
    get() {
      const value = sync && unit[definition].sync ? getSync() : getAsync()
      return value as ResolutionResult<T, S, USync, F>
    },
    mapError<E extends Error, V>(...registration: ErrorRegistration<E, V>) {
      return defineResult<T, S, USync, F | V>(
        sync,
        unit,
        getValue,
        registerErrorHandler(errorHandlers, registration)
      )
    },
  }
}

function createGetter(options?: ContainerOptions) {
  const globalScope: Scope = { bindings: installBindings(options?.bindings ?? []) }

  return function getValue<T, S extends boolean>(
    unit: Unit<T, S>,
    options?: ResolutionOptions,
    lifecycle?: ResolutionLifecycle
  ) {
    const { serviceDepth } = planUnit(unit)
    if (serviceDepth && !lifecycle) throw new SyncServiceResolutionError()
    const scope = options?.bindings
      ? { bindings: installBindings(options.bindings), parent: globalScope }
      : globalScope
    return resolveUnit(unit, scope, serviceDepth ? lifecycle : undefined)
  }
}

import { SyncServiceResolutionError } from './errors.js'
