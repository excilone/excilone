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

export interface Service<T = unknown> extends Unit<T, false> {
  readonly [definition]: ServiceDefinition & Unit<T, false>[typeof definition]
  onInitError<E extends Error>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, unknown>
  ): Service<T>
  onInitError(callback: ErrorCallback<unknown, unknown>): Service<T>
  onDisposeError<E extends Error>(
    type: ErrorClass<E>,
    callback: ErrorCallback<E, unknown>
  ): Service<T>
  onDisposeError(callback: ErrorCallback<unknown, unknown>): Service<T>
}

export interface ServiceOptions<T, D extends Dependencies> {
  readonly using?: D
  readonly init: (values: ResolvedDependencies<D, false>) => T
  readonly dispose: (value: NoInfer<Awaited<T>>) => void | PromiseLike<void>
}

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
