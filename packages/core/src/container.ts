import { resolveUnit } from './resolution/resolver.js'
import { type Binding, installBindings } from './units/bindings.js'
import type { Unit } from './units/unit.js'

export interface ResolutionOptions {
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

export function createContainer(): Container {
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

export function createSyncContainer(): Container<true> {
  return { get: getValue }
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
  return getValue(unit, options)
}

function getValue<T, S extends boolean>(unit: Unit<T, S>, options?: ResolutionOptions) {
  return resolveUnit(unit, { bindings: installBindings(options?.bindings ?? []) })
}
