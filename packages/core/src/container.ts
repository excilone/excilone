import { SyncServiceResolutionError } from './errors.js'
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
import { ContainerLifecycle, ResolutionLifecycle } from './resolution/services.js'
import { type Binding, installBindings } from './units/bindings.js'
import { definition } from './units/definition.js'
import type { Service } from './units/service.js'
import type { Unit } from './units/unit.js'

/** Inputs that apply only to a single resolution. */
export interface ResolutionOptions {
  /** Bindings that shadow the container's bindings. */
  readonly bindings?: readonly Binding[]
}

/** Bindings and services shared by one container. */
export interface ContainerOptions {
  readonly bindings?: readonly Binding[]
  /** Lazily initialized services owned by the container. */
  readonly services?: readonly Service[]
}

type ResolutionResult<T, S extends boolean, USync extends boolean, F> = S extends true
  ? USync extends true
    ? T | F
    : Promise<T | Awaited<F>>
  : Promise<Awaited<T | F>>

/** Prepares isolated resolutions and owns any registered global services. */
export interface Container<S extends boolean = false> extends AsyncDisposable {
  /** Prepare a resolution without executing any units. */
  resolve<T, USync extends boolean>(
    unit: Unit<T, USync>,
    options?: ResolutionOptions
  ): Result<T, S, USync>
  /** Stop accepting resolutions, wait for active ones, and dispose global services. */
  close(): Promise<void>
}

/** A deferred resolution with optional error recovery. */
export interface Result<T, S extends boolean, USync extends boolean, F = never> {
  /** Start a new resolution with an isolated cache. */
  get(): ResolutionResult<T, S, USync, F>
  /** Recover a matching failure without changing the original result. */
  mapError<E extends Error, V>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, V>
  ): Result<T, S, USync, F | V>
  /** Recover failures that do not match a registered error class. */
  mapError<V>(callback: ErrorCallback<unknown, V>): Result<T, S, USync, F | V>
}

/** Create a container whose results are always asynchronous. */
export function createContainer(options?: ContainerOptions): Container {
  return defineContainer(false, options)
}

/** Create a container that returns synchronous unit results directly and does not support services. */
export function createSyncContainer(
  options?: ContainerOptions & { readonly services?: never }
): Container<true> {
  return defineContainer(true, options)
}

/** Resolve a unit asynchronously in a fresh container. */
export function resolve<T>(
  unit: Unit<T>,
  options?: ResolutionOptions
): Promise<Awaited<T>> {
  return createContainer().resolve(unit, options).get()
}

/** Resolve a unit without awaiting synchronous unit results. Service graphs are unsupported. */
export function resolveSync<T, S extends boolean>(
  unit: Unit<T, S>,
  options?: ResolutionOptions
): ResolutionResult<T, true, S, never> {
  return createSyncContainer().resolve(unit, options).get()
}

function defineContainer<S extends boolean>(
  sync: S,
  options?: ContainerOptions
): Container<S> {
  if (sync && (options?.services?.length ?? 0) > 0) throw new SyncServiceResolutionError()
  const scope: Scope = { bindings: installBindings(options?.bindings ?? []) }
  const container = new ContainerLifecycle(scope, options?.services)
  const close = () => container.close()

  return {
    resolve<T, USync extends boolean>(unit: Unit<T, USync>, options?: ResolutionOptions) {
      return defineResult(sync, unit, container, options)
    },
    close,
    [Symbol.asyncDispose]: close,
  }
}

function defineResult<T, S extends boolean, USync extends boolean, F = never>(
  sync: S,
  unit: Unit<T, USync>,
  container: ContainerLifecycle,
  options?: ResolutionOptions,
  errorHandlers?: ErrorHandlers
): Result<T, S, USync, F> {
  function getValue(lifecycle?: ResolutionLifecycle): unknown {
    const { serviceDepth } = container.plan(unit)
    if (serviceDepth && !lifecycle) throw new SyncServiceResolutionError()
    const scope = options?.bindings
      ? { bindings: installBindings(options.bindings), parent: container.scope }
      : container.scope
    return resolveUnit(unit, scope, container, serviceDepth ? lifecycle : undefined)
  }

  function getSync(): unknown {
    container.assertOpen()
    try {
      return getValue()
    } catch (error) {
      if (errorHandlers) return recover(errorHandlers, error)
      throw error
    }
  }

  function getAsync(): Promise<unknown> {
    return container.run(() => {
      const lifecycle = new ResolutionLifecycle()
      return lifecycle.run(async () => {
        try {
          return await getValue(sync ? undefined : lifecycle)
        } catch (error) {
          if (errorHandlers) return recover(errorHandlers, error)
          throw error
        }
      })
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
        container,
        options,
        registerErrorHandler(errorHandlers, registration)
      )
    },
  }
}
