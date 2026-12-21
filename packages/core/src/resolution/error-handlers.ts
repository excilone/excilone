import { ExciloneError, ExecutionError } from '../errors.js'

export type ErrorClass<E extends Error> = abstract new (...args: never[]) => E
export type ErrorCallback<E, V> = (error: E) => V

export type ErrorRegistration<E extends Error, V> =
  | [callback: ErrorCallback<unknown, V>]
  | [type: ErrorClass<E>, callback: ErrorCallback<E, V>]

export interface ErrorHandlers {
  readonly byPrototype: ReadonlyMap<object, ErrorCallback<unknown, unknown>>
  readonly fallback?: ErrorCallback<unknown, unknown>
}

// Only unwrap ExecutionErrors created by the resolver, never ones thrown by callers.
const executionCauses = new WeakMap<ExecutionError, { error: unknown }>()

export function executionError(label: string, error: unknown) {
  if (error instanceof ExciloneError) return error

  const wrapped = new ExecutionError(label, error)
  executionCauses.set(wrapped, { error })
  return wrapped
}

export function registerErrorHandler<E extends Error, V>(
  handlers: ErrorHandlers | undefined,
  registration: ErrorRegistration<E, V>
): ErrorHandlers {
  const byPrototype =
    handlers?.byPrototype ?? new Map<object, ErrorCallback<unknown, unknown>>()
  if (registration.length === 1) return { byPrototype, fallback: registration[0] }

  const [type, callback] = registration
  const next = new Map(byPrototype)
  next.set(type.prototype, callback as ErrorCallback<unknown, V>)
  return { byPrototype: next, fallback: handlers?.fallback }
}

export function recover(handlers: ErrorHandlers, failure: unknown): unknown {
  const cause =
    failure instanceof ExecutionError ? executionCauses.get(failure) : undefined
  const error = cause ? cause.error : failure

  if (handlers.byPrototype.size > 0 && error !== null && typeof error === 'object') {
    // Walk from the instance's class toward its ancestors, independent of registration order.
    for (
      let prototype = Object.getPrototypeOf(error);
      prototype;
      prototype = Object.getPrototypeOf(prototype)
    ) {
      const callback = handlers.byPrototype.get(prototype)
      if (callback) return callback(error)
    }
  }

  if (handlers.fallback) return handlers.fallback(error)
  throw failure
}
