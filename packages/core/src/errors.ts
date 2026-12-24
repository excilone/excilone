/** Base class for errors raised by Excilone. */
export class ExciloneError extends Error {
  constructor(message: string) {
    super(`[Excilone]: ${message}`)
    this.name = 'ExciloneError'
  }
}

/** A dependency cycle was found while planning a resolution. */
export class CycleError extends ExciloneError {
  constructor(path: string[]) {
    const chain = path.join(' -> ')
    super(`Circular dependency detected: ${chain}`)
    this.name = 'CycleError'
  }
}

/** More than one binding for the same token was supplied in one scope. */
export class DuplicateBindingError extends ExciloneError {
  constructor(tokenKey: string) {
    super(`Multiple bindings for token "${tokenKey}" in the same scope`)
    this.name = 'DuplicateBindingError'
  }
}

/** A token was resolved without an applicable binding or default. */
export class MissingBindingError extends ExciloneError {
  constructor(tokenKey: string) {
    super(`No binding found for token "${tokenKey}"`)
    this.name = 'MissingBindingError'
  }
}

/** A unit failed during execution. The original thrown value is available as cause. */
export class ExecutionError extends ExciloneError {
  constructor(unitKey: string, originalError: unknown) {
    super(
      `Error executing unit "${unitKey}": ${originalError instanceof Error ? originalError.message : String(originalError)}`
    )
    this.name = 'ExecutionError'
    this.cause = originalError
  }
}

/** A graph with services was requested through a synchronous container. */
export class SyncServiceResolutionError extends ExciloneError {
  constructor() {
    super('Services must be resolved through an async container')
    this.name = 'SyncServiceResolutionError'
  }
}

/** A registered global service depends on an unregistered service. */
export class GlobalServiceDependencyError extends ExciloneError {
  constructor(label: string) {
    super(
      `Global service "${label}" depends on a service not registered with the container`
    )
    this.name = 'GlobalServiceDependencyError'
  }
}

/** A resolution was requested after the container began shutting down. */
export class ContainerClosedError extends ExciloneError {
  constructor() {
    super('The container is closing or closed')
    this.name = 'ContainerClosedError'
  }
}
