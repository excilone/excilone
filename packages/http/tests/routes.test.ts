import { createContainer, createTask, createToken } from '@excilone/core'
import { expect, expectTypeOf, it, vi } from 'vitest'
import { createHttpApp, RequestToken, t } from '../src/index.js'

it('shares a typed dependency within a request and isolates concurrent requests', async () => {
  const SessionStore = createToken<{ lookup(id: string): Promise<string> }>()
  const lookup = vi.fn((id: string) => Promise.resolve(id))
  const app = createHttpApp({
    container: createContainer({ bindings: [SessionStore.bind({ lookup })] }),
  })
  const Viewer = createTask({
    using: { request: RequestToken, sessions: SessionStore },
    factory: ({ request, sessions }) =>
      sessions.lookup(request.headers.get('x-user') ?? ''),
  })
  const Permissions = createTask({
    using: { viewer: Viewer },
    factory: ({ viewer }) => `read:${viewer}`,
  })

  app.get('/users/:id', {
    params: t.Object({ id: t.String() }),
    response: t.Object({
      id: t.String(),
      viewer: t.String(),
      permissions: t.String(),
    }),
    using: { viewer: Viewer, permissions: Permissions },
    handler({ params }, { viewer, permissions }) {
      expectTypeOf(params).toEqualTypeOf<{ id: string }>()
      expectTypeOf(viewer).toEqualTypeOf<string>()
      return { id: params.id, viewer, permissions }
    },
  })

  const responses = await Promise.all([
    app.fetch(
      new Request('http://localhost/users/1', { headers: { 'x-user': 'alice' } })
    ),
    app.fetch(new Request('http://localhost/users/2', { headers: { 'x-user': 'bob' } })),
  ])
  expect(responses.map(({ status }) => status)).toEqual([200, 200])
  await expect(
    Promise.all(responses.map((response) => response.json()))
  ).resolves.toEqual([
    { id: '1', viewer: 'alice', permissions: 'read:alice' },
    { id: '2', viewer: 'bob', permissions: 'read:bob' },
  ])
  expect(lookup.mock.calls).toEqual([['alice'], ['bob']])
})

it('validates and decodes HTTP inputs before running route dependencies', async () => {
  const app = createHttpApp({ container: createContainer() })
  const execute = vi.fn(() => 1)
  const Offset = createTask(execute)
  app.route('POST', '/values/:id', {
    params: t.Object({ id: t.Numeric() }),
    query: t.Object({ increment: t.Numeric() }),
    body: t.Object({ value: t.Number() }),
    response: t.Number(),
    using: { offset: Offset },
    handler({ params, query, body }, { offset }) {
      expectTypeOf(params.id).toEqualTypeOf<number>()
      expectTypeOf(query.increment).toEqualTypeOf<number>()
      expectTypeOf(body.value).toEqualTypeOf<number>()
      return params.id + query.increment + body.value + offset
    },
  })

  const request = (id: string, body: string) =>
    new Request(`http://localhost/values/${id}?increment=2`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    })

  expect((await app.fetch(request('invalid', '{"value":3}'))).status).toBe(422)
  expect((await app.fetch(request('1', '{"value":"3"}'))).status).toBe(422)
  expect(execute).not.toHaveBeenCalled()
  const response = await app.fetch(request('1', '{"value":3}'))
  expect(response.status).toBe(200)
  await expect(response.json()).resolves.toBe(7)
  expect(execute).toHaveBeenCalledTimes(1)
})

it('infers path parameters without a schema and rejects an invalid response', async () => {
  const app = createHttpApp({ container: createContainer() })
  app
    .get('/items/:id', {
      response: t.String(),
      handler({ params }, deps) {
        expectTypeOf(params.id).toEqualTypeOf<string>()
        expectTypeOf(deps).toEqualTypeOf<Record<never, never>>()
        return params.id
      },
    })
    .get('/invalid', {
      response: t.Number(),
      // @ts-expect-error A string is not a valid response for this route.
      handler: () => 'invalid',
    })

  const valid = await app.fetch(new Request('http://localhost/items/example'))
  expect(valid.status).toBe(200)
  await expect(valid.text()).resolves.toBe('example')
  expect((await app.fetch(new Request('http://localhost/invalid'))).status).toBe(422)
})
