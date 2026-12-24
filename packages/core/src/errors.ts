export class ExciloneError extends Error {
  constructor(message: string) {
    super(`[Excilone]: ${message}`)
    this.name = 'ExciloneError'
  }
}

export class CycleError extends ExciloneError {
  constructor(path: string[]) {
    const chain = path.join(' -> ')
    super(`Circular dependency detected: ${chain}`)
    this.name = 'CycleError'
  }
}

export class DuplicateBindingError extends ExciloneError {
  constructor(tokenKey: string) {
    super(`Multiple bindings for token "${tokenKey}" in the same scope`)
    this.name = 'DuplicateBindingError'
  }
}

export class MissingBindingError extends ExciloneError {
  constructor(tokenKey: string) {
    super(`No binding found for token "${tokenKey}"`)
    this.name = 'MissingBindingError'
  }
}

export class ExecutionError extends ExciloneError {
  constructor(unitKey: string, originalError: unknown) {
    super(
      `Error executing unit "${unitKey}": ${originalError instanceof Error ? originalError.message : String(originalError)}`
    )
    this.name = 'ExecutionError'
    this.cause = originalError
  }
}

export class SyncServiceResolutionError extends ExciloneError {
  constructor() {
    super('Services must be resolved through an async container')
    this.name = 'SyncServiceResolutionError'
  }
}

export class GlobalServiceDependencyError extends ExciloneError {
  constructor(label: string) {
    super(
      `Global service "${label}" depends on a service not registered with the container`
    )
    this.name = 'GlobalServiceDependencyError'
  }
}

export class ContainerClosedError extends ExciloneError {
  constructor() {
    super('The container is closing or closed')
    this.name = 'ContainerClosedError'
  }
}
