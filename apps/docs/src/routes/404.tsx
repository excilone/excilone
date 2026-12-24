import { createFileRoute } from '@tanstack/react-router'
import { NotFound } from './__root.js'

export const Route = createFileRoute('/404')({
  head: () => ({
    meta: [
      { title: 'Page not found — Excilone' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: NotFound,
})
