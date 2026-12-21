import {
  type ErrorCallback,
  type ErrorClass,
  type ErrorHandlers,
  type ErrorRegistration,
  recover,
  registerErrorHandler,
} from './resolution/error-handlers.js'
import { resolveUnit } from './resolution/resolver.js'
import type { Scope } from './resolution/scope.js'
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

export interface Container<S extends boolean = false, F = never> {
  get<T, USync extends boolean>(
    unit: Unit<T, USync>,
    options?: ResolutionOptions
  ): ResolutionResult<T, S, USync, F>
  onError<E extends Error, V>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, V>
  ): Container<S, F | V>
  onError<V>(callback: ErrorCallback<unknown, V>): Container<S, F | V>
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
  return createContainer().get(unit, options)
}

export function resolveSync<T, S extends boolean>(
  unit: Unit<T, S>,
  options?: ResolutionOptions
): ResolutionResult<T, true, S, never> {
  return createSyncContainer().get(unit, options)
}

function defineContainer<S extends boolean, F = never>(
  sync: S,
  getValue: ReturnType<typeof createGetter>,
  errorHandlers?: ErrorHandlers
): Container<S, F> {
  function getResult(unit: Unit, options?: ResolutionOptions): unknown {
    if (sync && (!errorHandlers || unit[definition].sync)) {
      try {
        return getValue(unit, options)
      } catch (error) {
        if (errorHandlers) return recover(errorHandlers, error)
        throw error
      }
    }

    return getAsync(unit, options)
  }

  async function getAsync(unit: Unit, options?: ResolutionOptions): Promise<unknown> {
    try {
      return await getValue(unit, options)
    } catch (error) {
      if (errorHandlers) return recover(errorHandlers, error)
      throw error
    }
  }

  return {
    get<T, USync extends boolean>(unit: Unit<T, USync>, options?: ResolutionOptions) {
      return getResult(unit, options) as ResolutionResult<T, S, USync, F>
    },
    onError<E extends Error, V>(...registration: ErrorRegistration<E, V>) {
      return defineContainer<S, F | V>(
        sync,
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
    options?: ResolutionOptions
  ) {
    const scope = options?.bindings
      ? { bindings: installBindings(options.bindings), parent: globalScope }
      : globalScope
    return resolveUnit(unit, scope)
  }
}
