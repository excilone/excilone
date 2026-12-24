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
const observedFailures = new WeakMap<SuppressedError, { error: unknown }>()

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

function originalError(failure: unknown): unknown {
  if (failure instanceof SuppressedError) {
    const observed = observedFailures.get(failure)
    if (observed) return originalError(observed.error)
  }
  const cause =
    failure instanceof ExecutionError ? executionCauses.get(failure) : undefined
  return cause ? cause.error : failure
}

function selectHandler(handlers: ErrorHandlers, error: unknown) {
  if (handlers.byPrototype.size > 0 && error !== null && typeof error === 'object') {
    // Walk from the instance's class toward its ancestors, independent of registration order.
    for (
      let prototype = Object.getPrototypeOf(error);
      prototype;
      prototype = Object.getPrototypeOf(prototype)
    ) {
      const callback = handlers.byPrototype.get(prototype)
      if (callback) return callback
    }
  }

  return handlers.fallback
}

export function recover(handlers: ErrorHandlers, failure: unknown): unknown {
  const error = originalError(failure)
  const callback = selectHandler(handlers, error)
  if (callback) return callback(error)
  throw failure
}

export async function reportFailure(
  handlers: ErrorHandlers | undefined,
  failure: unknown
): Promise<never> {
  if (handlers) {
    try {
      const error = originalError(failure)
      await selectHandler(handlers, error)?.(error)
    } catch (observerFailure) {
      const combined = new SuppressedError(
        observerFailure,
        failure,
        'A service error observer also failed'
      )
      observedFailures.set(combined, { error: failure })
      throw combined
    }
  }
  throw failure
}
