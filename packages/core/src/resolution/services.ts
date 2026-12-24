import { ContainerClosedError, GlobalServiceDependencyError } from '../errors.js'
import { definition, type ServiceDefinition } from '../units/definition.js'
import type { Service } from '../units/service.js'
import type { Unit } from '../units/unit.js'
import { executionError, reportFailure } from './error-handlers.js'
import { createPlanner, type Planner, planUnit } from './plan.js'
import type { Scope } from './scope.js'

export class ContainerLifecycle {
  readonly plan: Planner
  private readonly globals: ReadonlySet<Unit>
  private readonly services = new ServiceRegistry()
  private readonly instances = new Map<Unit, Promise<unknown>>()
  private readonly pending = new Set<Promise<void>>()
  private closing?: Promise<void>

  constructor(
    readonly scope: Scope,
    services: readonly Service[] = []
  ) {
    this.globals = new Set(services)
    this.plan = this.globals.size > 0 ? createPlanner(this.globals) : planUnit
    for (const service of services) {
      const { kind, label } = service[definition]
      if (kind !== 'service')
        throw new TypeError('Only services may be registered as global')
      if (this.plan(service).hasLocalServices)
        throw new GlobalServiceDependencyError(label)
    }
  }

  isGlobal(unit: Unit): boolean {
    return this.globals.has(unit)
  }

  acquire(
    unit: Unit,
    service: ServiceDefinition,
    init: () => Promise<unknown>
  ): Promise<unknown> {
    const existing = this.instances.get(unit)
    if (existing) return existing

    const pending = this.services.acquire(service, this.plan(unit).serviceDepth, init)
    this.instances.set(unit, pending)
    // Each active resolution keeps its own failed lookup. A new resolution may retry.
    void pending.catch(() => this.instances.delete(unit))
    return pending
  }

  assertOpen(): void {
    if (this.closing !== undefined) throw new ContainerClosedError()
  }

  async run(evaluate: () => Promise<unknown>): Promise<unknown> {
    this.assertOpen()
    const { promise, resolve } = Promise.withResolvers<void>()
    this.pending.add(promise)
    try {
      return await evaluate()
    } finally {
      this.pending.delete(promise)
      resolve()
    }
  }

  close(): Promise<void> {
    this.closing ??= Promise.resolve().then(async () => {
      await Promise.allSettled(this.pending)
      this.instances.clear()
      await this.services.dispose()
    })
    return this.closing
  }
}

class ServiceRegistry {
  private readonly acquired: {
    depth: number
    release: () => void | PromiseLike<void>
    service: ServiceDefinition
  }[] = []

  async acquire(
    service: ServiceDefinition,
    depth: number,
    init: () => Promise<unknown>
  ): Promise<unknown> {
    const value = await init()
    this.acquired.push({ depth, service, release: () => service.dispose(value) })
    return value
  }

  async dispose(): Promise<void> {
    const errors: unknown[] = []
    // A dependent can finish acquiring before an async dependency hidden behind
    // a sync task. Release by dependency depth, then by reverse acquisition order.
    const acquired = this.acquired
      .splice(0)
      .reverse()
      .sort((a, b) => b.depth - a.depth)
    for (const { release, service } of acquired) {
      try {
        await release()
      } catch (error) {
        try {
          await reportFailure(service.disposeErrorHandlers, error)
        } catch (failure) {
          errors.push(failure)
        }
      }
    }
    if (errors.length > 1)
      throw new AggregateError(errors, 'Multiple services failed to close')
    if (errors.length === 1) throw errors[0]
  }
}

export class ResolutionLifecycle {
  readonly services = new ServiceRegistry()
  private readonly pending = new Set<Promise<unknown>>()

  track(value: unknown): void {
    const pending = Promise.resolve(value)
    if (this.pending.has(pending)) return
    this.pending.add(pending)
    const settled = () => this.pending.delete(pending)
    void pending.then(settled, settled)
  }

  private async dispose(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled(this.pending)
    await this.services.dispose()
  }

  async run(evaluate: () => Promise<unknown>): Promise<unknown> {
    let value: unknown
    try {
      value = await evaluate()
    } catch (failure) {
      try {
        await this.dispose()
      } catch (cleanup) {
        throw new SuppressedError(
          cleanup,
          failure,
          'Resolution and service cleanup both failed'
        )
      }
      throw failure
    }
    await this.dispose()
    return value
  }
}

export async function initializeService(
  service: ServiceDefinition,
  values: Parameters<ServiceDefinition['init']>[0]
): Promise<unknown> {
  try {
    return await service.init(values)
  } catch (error) {
    return reportFailure(service.initErrorHandlers, executionError(service.label, error))
  }
}
