import { describe, expect, it, vi } from 'vitest'
import { withCanonicalHost } from './canonical-host'

function setup(canonicalURL: string | undefined) {
  const fetch = vi.fn<(request: Request) => Promise<Response>>(
    async () => new Response('served', { status: 200 }),
  )
  const entry = withCanonicalHost({ fetch }, canonicalURL)
  return { entry, fetch }
}

describe('withCanonicalHost', () => {
  it('sends a page load on the bare domain to the www address, keeping path and query', async () => {
    const { entry, fetch } = setup('https://www.coffee.example')

    const response = await entry.fetch(
      new Request('https://coffee.example/pricing?interest=proPlus'),
    )

    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe(
      'https://www.coffee.example/pricing?interest=proPlus',
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends the redirect with its reason text and a content type, which Railway needs to pass it on', async () => {
    const { entry } = setup('https://www.coffee.example')

    const response = await entry.fetch(new Request('https://coffee.example/'))

    expect(response.statusText).toBe('Moved Permanently')
    expect(response.headers.get('content-type')).toMatch(/^text\/plain/)
  })

  it('redirects by host even when the proxy hands the server a plain http URL', async () => {
    const { entry } = setup('https://www.coffee.example')

    const response = await entry.fetch(
      new Request('http://coffee.example/sign-in'),
    )

    expect(response.headers.get('location')).toBe(
      'https://www.coffee.example/sign-in',
    )
  })

  it.each([
    [
      'an API call on the bare domain',
      'https://coffee.example/api/trpc/x',
      'GET',
    ],
    ['the bare /api path', 'https://coffee.example/api', 'GET'],
    [
      'a form post on the bare domain',
      'https://coffee.example/sign-in',
      'POST',
    ],
    ['a page on www', 'https://www.coffee.example/pricing', 'GET'],
    ['a lookalike host', 'https://coffee.example.evil/pricing', 'GET'],
  ])('serves %s directly', async (_, url, method) => {
    const { entry, fetch } = setup('https://www.coffee.example')

    const response = await entry.fetch(new Request(url, { method }))

    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('still redirects a page whose path only starts with "api"', async () => {
    const { entry } = setup('https://www.coffee.example')

    const response = await entry.fetch(
      new Request('https://coffee.example/apis'),
    )

    expect(response.headers.get('location')).toBe(
      'https://www.coffee.example/apis',
    )
  })

  it('answers a redirect asynchronously, like the handler it wraps', () => {
    const { entry } = setup('https://www.coffee.example')

    const result = entry.fetch(new Request('https://coffee.example/sign-in'))

    expect(result).toBeInstanceOf(Promise)
  })

  it('serves everything directly when the configured address has no www', async () => {
    const { entry, fetch } = setup('https://coffee-staging.example')

    const response = await entry.fetch(
      new Request('https://coffee-staging.example/pricing'),
    )

    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('serves everything directly when no address is configured', async () => {
    const { entry, fetch } = setup(undefined)

    const response = await entry.fetch(new Request('https://coffee.example/'))

    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
