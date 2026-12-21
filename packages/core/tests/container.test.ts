import { expect, it, vi } from 'vitest'
import { DuplicateBindingError } from '../src/errors.js'
import {
  createContainer,
  createSyncContainer,
  createSyncTask,
  createTask,
  createToken,
  withBindings,
} from '../src/index.js'

it('uses branch bindings before resolution bindings and resolution bindings before globals', () => {
  const Value = createToken<string>()
  const container = createSyncContainer({ bindings: [Value.bind('global')] })
  const Read = createSyncTask({
    using: { value: Value },
    factory: ({ value }) => value,
  })
  const Root = createSyncTask({
    using: { direct: Read, local: withBindings(Read, [Value.bind('branch')]) },
    factory: ({ direct, local }) => [direct, local],
  })

  expect(container.get(Root)).toEqual(['global', 'branch'])
  expect(container.get(Root, { bindings: [Value.bind('resolution')] })).toEqual([
    'resolution',
    'branch',
  ])
  expect(container.get(Root)).toEqual(['global', 'branch'])
})

it('shares global inputs, but not task executions, between concurrent resolutions', async () => {
  const Database = createToken<{ lookup(id: string): Promise<string> }>()
  const RequestId = createToken<string>()
  const lookup = vi.fn((id: string) => Promise.resolve(id))
  const container = createContainer({ bindings: [Database.bind({ lookup })] })
  const User = createTask({
    using: { db: Database, id: RequestId },
    factory: ({ db, id }) => db.lookup(id),
  })
  const Authorization = createTask({
    using: { user: User },
    factory: ({ user }) => `for ${user}`,
  })
  const Route = createTask({
    using: { user: User, authorization: Authorization },
    factory: ({ user, authorization }) => ({ user, authorization }),
  })

  await expect(
    Promise.all([
      container.get(Route, { bindings: [RequestId.bind('alice')] }),
      container.get(Route, { bindings: [RequestId.bind('bob')] }),
    ])
  ).resolves.toEqual([
    { user: 'alice', authorization: 'for alice' },
    { user: 'bob', authorization: 'for bob' },
  ])
  expect(lookup.mock.calls).toEqual([['alice'], ['bob']])
})

it('rejects duplicate globals at creation and takes a snapshot of the bindings list', async () => {
  const Value = createToken<string>()
  const original = [Value.bind('first')]
  const container = createContainer({ bindings: original })
  original.push(Value.bind('second'))
  await expect(container.get(Value)).resolves.toBe('first')
  expect(() => createContainer({ bindings: original })).toThrow(DuplicateBindingError)
})
