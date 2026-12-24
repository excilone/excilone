import {
  type ErrorCallback,
  type ErrorClass,
  type ErrorRegistration,
  registerErrorHandler,
} from '../resolution/error-handlers.js'
import { definition, type ServiceDefinition } from './definition.js'
import {
  type Dependencies,
  dependencyEntries,
  type ResolvedDependencies,
} from './task.js'
import type { Unit } from './unit.js'

/** A lazily initialized resource with a managed lifetime. */
export interface Service<T = unknown> extends Unit<T, false> {
  /** @internal */
  readonly [definition]: ServiceDefinition & Unit<T, false>[typeof definition]
  /** Observe a matching initialization failure without replacing the service value. */
  onInitError<E extends Error>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, unknown>
  ): Service<T>
  /** Observe initialization failures that do not match an error class. */
  onInitError(callback: ErrorCallback<unknown, unknown>): Service<T>
  /** Observe a matching disposal failure without interrupting cleanup of other services. */
  onDisposeError<E extends Error>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, unknown>
  ): Service<T>
  /** Observe disposal failures that do not match an error class. */
  onDisposeError(callback: ErrorCallback<unknown, unknown>): Service<T>
}

/** Dependencies and lifecycle callbacks used to construct a service. */
export interface ServiceOptions<T, D extends Dependencies> {
  readonly using?: D
  /** Acquire the resource when first requested. */
  readonly init: (values: ResolvedDependencies<D, false>) => T
  /** Release a successfully initialized resource. */
  readonly dispose: (value: NoInfer<Awaited<T>>) => void | PromiseLike<void>
}

/** Create a lazy service, owned by a resolution unless registered with a container. */
export function createService<T, D extends Dependencies = Record<never, never>>(
  options: ServiceOptions<T, D>,
  tag?: string
): Service<Awaited<T>> {
  const { using = {}, init, dispose } = options
  return defineService({
    kind: 'service',
    label: tag ?? 'Service',
    sync: false,
    dependencies: dependencyEntries(using),
    init: (values) => init(values as ResolvedDependencies<D, false>),
    dispose: (value) => dispose(value as Awaited<T>),
  })
}

function defineService<T>(service: ServiceDefinition): Service<T> {
  return Object.freeze<Service<T>>({
    [definition]: Object.freeze(service),
    onInitError<E extends Error>(...registration: ErrorRegistration<E, unknown>) {
      return defineService<T>({
        ...service,
        initErrorHandlers: registerErrorHandler(service.initErrorHandlers, registration),
      })
    },
    onDisposeError<E extends Error>(...registration: ErrorRegistration<E, unknown>) {
      return defineService<T>({
        ...service,
        disposeErrorHandlers: registerErrorHandler(
          service.disposeErrorHandlers,
          registration
        ),
      })
    },
  })
}
