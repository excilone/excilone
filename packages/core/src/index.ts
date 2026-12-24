// biome-ignore-all lint/performance/noBarrelFile: public package entry point

export type {
  Container,
  ContainerOptions,
  ResolutionOptions,
  Result,
} from './container.js'
export {
  createContainer,
  createSyncContainer,
  resolve,
  resolveSync,
} from './container.js'
export type { Binding, Token } from './units/bindings.js'
export { createToken, withBindings } from './units/bindings.js'
export type { Service, ServiceOptions } from './units/service.js'
export { createService } from './units/service.js'
export type {
  Dependencies,
  ResolvedDependencies,
  Task,
  TaskFactory,
} from './units/task.js'
export { createSyncTask, createTask } from './units/task.js'
export type { Unit, UnitKey } from './units/unit.js'
