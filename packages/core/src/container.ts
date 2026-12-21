import { resolveUnit } from './resolution/resolver.js'
import type { Scope } from './resolution/scope.js'
import { type Binding, installBindings } from './units/bindings.js'
import type { Unit } from './units/unit.js'

export interface ResolutionOptions {
  readonly bindings?: readonly Binding[]
}

export interface ContainerOptions {
  readonly bindings?: readonly Binding[]
}

type ResolutionResult<T, S extends boolean, USync extends boolean> = S extends true
  ? USync extends true
    ? T
    : Promise<T>
  : Promise<Awaited<T>>

export interface Container<S extends boolean = false> {
  get<T, USync extends boolean>(
    unit: Unit<T, USync>,
    options?: ResolutionOptions
  ): ResolutionResult<T, S, USync>
}

export function createContainer(options?: ContainerOptions): Container {
  const getValue = createGetter(options)
  return {
    get<T, USync extends boolean>(
      unit: Unit<T, USync>,
      options?: ResolutionOptions
    ): Promise<Awaited<T>> {
      try {
        return Promise.resolve<T>(getValue(unit, options))
      } catch (error) {
        return Promise.reject(error)
      }
    },
  }
}

export function createSyncContainer(options?: ContainerOptions): Container<true> {
  return { get: createGetter(options) }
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
): S extends true ? T : Promise<T> {
  return createSyncContainer().get(unit, options)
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
