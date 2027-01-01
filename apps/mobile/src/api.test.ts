import { ESPRESSO_SHOT_Q_MAX } from '@coffee-companion/api/lib/espresso'
import {
  REQUEST_TIMEOUT_MS,
  createLiveAeroPressApi,
  createLiveBrewCoffeeIds,
  createLiveBrewDetailApi,
  createLiveCoffeesApi,
  createLiveColdBrewApi,
  createLiveDialedInApi,
  createLiveEquipmentApi,
  createLiveEspressoApi,
  createLiveFrenchPressApi,
  createLivePourOverApi,
} from './api'
import type { BrewFilters } from './brew-filters/types'

jest.unmock('@trpc/client')
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (json: unknown) => ({ json }),
    // Brings back the Dates superjson would, as JSON alone carries strings.
    deserialize: ({ json }: { json: unknown }) =>
      JSON.parse(JSON.stringify(json), (key, value) =>
        key === 'createdAt' ? new Date(value) : value,
      ),
  },
}))
const mockGetSessionCookie = jest.fn(() => Promise.resolve(''))
jest.mock('./auth/auth-client', () => ({
  getSessionCookie: () => mockGetSessionCookie(),
  reportDataRefused: () => {},
}))

const BREW_DAY = '2026-06-02'

function onBrewDay() {
  jest.useFakeTimers({
    now: new Date(2026, 5, 2, 23, 30),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
    ],
  })
}

afterEach(() => jest.useRealTimers())

function recordBodies() {
  const bodies: Array<{ url: string; body: unknown }> = []
  global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
    bodies.push({ url: String(url), body: JSON.parse(String(init?.body)) })
    return Promise.resolve(
      new Response(JSON.stringify([{ result: { data: { json: null } } }]), {
        headers: { 'content-type': 'application/json' },
      }),
    )
  })
  return bodies
}

describe('brew day on save', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it("sends the phone's day with a Pour Over and an Espresso save", async () => {
    const bodies = recordBodies()
    onBrewDay()

    await createLivePourOverApi().create({
      coffeeId: 'coffee-1',
      methodId: 'method-1',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '15',
      water: '250',
      time: 165,
      waterTemp: 94,
      brewEnvironment: null,
      grindSetting: '24',
      notes: null,
    })
    await createLiveEspressoApi().create({
      idempotencyKey: 'key-1',
      coffeeId: 'coffee-1',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '18',
      yield: '36',
      time: 28,
      grindSetting: '12',
      notes: null,
    })

    expect(bodies.map(({ url, body }) => [url, body])).toEqual([
      [
        expect.stringContaining('/api/trpc/pouroverBrew.create'),
        { 0: { json: expect.objectContaining({ brewedOn: BREW_DAY }) } },
      ],
      [
        expect.stringContaining('/api/trpc/espressoShot.create'),
        { 0: { json: expect.objectContaining({ brewedOn: BREW_DAY }) } },
      ],
    ])
  })
})

describe('createLiveEspressoApi', () => {
  const realFetch = global.fetch

  beforeEach(() => {
    jest.useFakeTimers()
    global.fetch = jest.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('Aborted')),
          )
        }),
    )
  })

  afterEach(() => {
    global.fetch = realFetch
    jest.useRealTimers()
  })

  it('rejects a save the server never answers', async () => {
    const saved = createLiveEspressoApi().create({
      idempotencyKey: 'key-1',
      coffeeId: 'coffee-1',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '18',
      yield: '36',
      time: 28,
      grindSetting: '1.5',
      notes: null,
    })
    const outcome = jest.fn()
    saved.then(outcome, outcome)

    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
    expect(outcome).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    await expect(saved).rejects.toThrow()
  })

  it('offers each Coffee with its roaster on a line of its own', async () => {
    jest.useRealTimers()
    serve({
      'coffee.getAll': [
        { id: 'c-sey', name: 'Guji', roaster: { name: 'Sey' } },
        { id: 'c-none', name: 'Huila', roaster: null },
      ],
      'grinder.list': [],
      'brewingDevice.list': [],
    })

    const { coffees } = await createLiveEspressoApi().load()

    expect(coffees).toStrictEqual([
      { id: 'c-sey', name: 'Guji', label: 'Guji · Sey', detail: 'Sey' },
      { id: 'c-none', name: 'Huila', label: 'Huila', detail: undefined },
    ])
  })

  it('reads the coffee name and its roaster apart', async () => {
    jest.useRealTimers()
    const shot = (id: string, roaster: { name: string } | null) => ({
      id,
      coffeeId: 'coffee-guji',
      coffee: { name: 'Guji', roaster },
      sealed: false,
      isDialedIn: false,
    })
    serve({
      'espressoShot.getRecent': {
        items: [
          shot('shot-sey', { name: 'Sey' }),
          shot('shot-blank', { name: '  ' }),
          shot('shot-none', null),
        ],
        total: 3,
        nextCursor: null,
      },
    })

    const { items } = await createLiveEspressoApi().listShots()

    expect(
      items.map((item) => [item.id, item.coffeeName, item.roasterName]),
    ).toEqual([
      ['shot-sey', 'Guji', 'Sey'],
      ['shot-blank', 'Guji', null],
      ['shot-none', 'Guji', null],
    ])
  })

  it('sends only the stored session cookie, never the system cookie jar', async () => {
    mockGetSessionCookie.mockReturnValueOnce(
      Promise.resolve('better-auth.session_token=abc'),
    )
    void createLiveEspressoApi()
      .listShots()
      .catch(() => {})

    await jest.advanceTimersByTimeAsync(0)
    const init = jest.mocked(global.fetch).mock.calls[0]?.[1]
    expect(new Headers(init?.headers).get('cookie')).toBe(
      'better-auth.session_token=abc',
    )
    expect(init?.credentials).toBe('omit')
  })
})

describe('createLiveCoffeesApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  const LINTONG = '00000000-0000-4000-8000-00000000000a'
  const OTHER = '00000000-0000-4000-8000-00000000000b'
  const at = (day: number) =>
    `2026-11-${String(day).padStart(2, '0')}T12:00:00.000Z`
  const brew = (id: string, coffeeId: string, day: number, extra = {}) => ({
    id,
    coffeeId,
    createdAt: at(day),
    sealed: false,
    isDialedIn: false,
    grindSetting: null,
    dose: null,
    ...extra,
  })
  const shotPages: Record<string, unknown> = {
    first: {
      items: [brew('shot-new', LINTONG, 20, { yield: '36', time: 30 })],
      total: 2,
      nextCursor: 'page-2',
    },
    'page-2': {
      items: [
        brew('shot-old', LINTONG, 2, { sealed: true, yield: null, time: null }),
      ],
      total: 2,
      nextCursor: null,
    },
  }
  const feeds: Record<string, unknown> = {
    'pouroverBrew.getAll': [
      brew('pour', LINTONG, 15, { water: '250', brewTime: 165 }),
      brew('pour-other', OTHER, 25, { water: '250', brewTime: 1 }),
    ],
    'aeropressBrew.getAll': [],
    'frenchpressBrew.getAll': [
      brew('press-other', OTHER, 26, { water: '1', steepTime: 1 }),
    ],
    'coldBrewBrew.getAll': [
      brew('cold', LINTONG, 10, { water: '1000', steepTime: 1080 }),
    ],
  }

  it("lists one Coffee's Brews of every method, newest first", async () => {
    const shotCoffeeIds: Array<unknown> = []
    global.fetch = jest.fn((url: RequestInfo | URL) => {
      const parsed = new URL(String(url))
      const paths = decodeURIComponent(
        parsed.pathname.split('/api/trpc/')[1],
      ).split(',')
      const inputs = JSON.parse(parsed.searchParams.get('input') ?? '{}')
      const results = paths.map((path, i) => {
        if (path !== 'espressoShot.getRecent') return feeds[path]
        const input = inputs[i].json
        shotCoffeeIds.push(input.coffeeId)
        return shotPages[input.cursor ?? 'first']
      })
      return Promise.resolve(
        new Response(
          JSON.stringify(
            results.map((data) => ({ result: { data: { json: data } } })),
          ),
          { headers: { 'content-type': 'application/json' } },
        ),
      )
    })

    const brews = await createLiveCoffeesApi().listBrews(LINTONG)

    expect(
      brews.map((b) => [b.id, b.method, b.output, b.time, b.sealed]),
    ).toEqual([
      ['shot-new', 'Espresso', '36', 30, false],
      ['pour', 'Pour Over', '250', 165, false],
      ['cold', 'Cold Brew', '1000', 1080, false],
      ['shot-old', 'Espresso', null, null, true],
    ])
    // Shots are asked for this Coffee only, page after page.
    expect(shotCoffeeIds).toEqual([LINTONG, LINTONG])
  })

  it("cancels a Coffee's Brew reads when its query is cancelled", async () => {
    const signals: Array<AbortSignal | null | undefined> = []
    global.fetch = jest.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal)
      return new Promise<Response>(() => {})
    })
    const controller = new AbortController()

    void createLiveCoffeesApi()
      .listBrews(LINTONG, controller.signal)
      .catch(() => {})
    // tRPC batches on a later tick, after reading the session cookie.
    for (let i = 0; i < 20 && signals.length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    controller.abort()

    expect(signals.length).toBeGreaterThan(0)
    expect(signals.every((signal) => signal?.aborted)).toBe(true)
  })
})

function serve(feeds: Record<string, unknown>) {
  global.fetch = jest.fn((url: RequestInfo | URL) => {
    const paths = decodeURIComponent(
      new URL(String(url)).pathname.split('/api/trpc/')[1],
    ).split(',')
    return Promise.resolve(
      new Response(
        JSON.stringify(
          paths.map((path) => ({ result: { data: { json: feeds[path] } } })),
        ),
        { headers: { 'content-type': 'application/json' } },
      ),
    )
  })
}

describe('createLivePourOverApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it('offers only Pour Over devices, since the server refuses others', async () => {
    serve({
      'coffee.getAll': [
        { id: 'c-sey', name: 'Guji', roaster: { name: 'Sey' } },
        { id: 'c-none', name: 'Huila', roaster: null },
      ],
      'pouroverMethod.list': [{ id: 'm-1', name: 'Standard' }],
      'grinder.list': [{ id: 'g-1', name: 'C40', brand: 'Comandante' }],
      'brewingDevice.list': [
        { id: 'd-v60', name: 'V60', brand: 'Hario', type: { name: 'Pour Over' } },
        {
          id: 'd-linea',
          name: 'Linea',
          brand: 'La Marzocco',
          type: { name: 'Espresso Machine' },
        },
      ],
    })

    const catalog = await createLivePourOverApi().catalog()

    expect(catalog.devices).toStrictEqual([
      {
        id: 'd-v60',
        name: 'V60',
        label: 'V60 · Hario',
        detail: 'Hario',
      },
    ])
    expect(catalog.grinders).toStrictEqual([
      {
        id: 'g-1',
        name: 'C40',
        label: 'C40 · Comandante',
        detail: 'Comandante',
      },
    ])
    expect(catalog.methods).toEqual([{ id: 'm-1', name: 'Standard' }])
    expect(catalog.coffees).toStrictEqual([
      { id: 'c-sey', name: 'Guji', label: 'Guji · Sey', detail: 'Sey' },
      { id: 'c-none', name: 'Huila', label: 'Huila', detail: undefined },
    ])
  })

  it("prefills from the Coffee's newest brew that is not Sealed", async () => {
    const brew = (id: string, coffeeId: string, sealed: boolean) => ({
      id,
      coffeeId,
      sealed,
      methodId: `method-${id}`,
      grinderId: `grinder-${id}`,
      brewingDeviceId: `device-${id}`,
      roastDate: '2026-11-20',
    })
    // getAll is newest first.
    serve({
      'pouroverBrew.getAll': [
        brew('other-coffee', 'coffee-b', false),
        brew('sealed', 'coffee-a', true),
        brew('open', 'coffee-a', false),
        brew('older', 'coffee-a', false),
      ],
    })

    await expect(createLivePourOverApi().latest('coffee-a')).resolves.toEqual({
      methodId: 'method-open',
      grinderId: 'grinder-open',
      brewingDeviceId: 'device-open',
      roastDate: '2026-11-20',
    })
  })
})

describe('createLiveFrenchPressApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it('offers only French Press devices and reads steep time', async () => {
    serve({
      'coffee.getAll': [],
      'frenchpressMethod.list': [{ id: 'm-1', name: 'Hoffmann' }],
      'grinder.list': [],
      'brewingDevice.list': [
        {
          id: 'd-bodum',
          name: 'Chambord',
          brand: '  ',
          type: { name: 'French Press' },
        },
        { id: 'd-v60', name: 'V60', brand: 'Hario', type: { name: 'Pour Over' } },
      ],
      'frenchpressBrew.getRecent': {
        total: 1,
        items: [
          {
            id: 'press-1',
            coffee: { name: 'Huila', roaster: null },
            method: { name: 'Hoffmann' },
            grindSetting: '30',
            dose: '30',
            water: '500',
            steepTime: 240,
            sealed: false,
          },
        ],
      },
    })
    const api = createLiveFrenchPressApi()

    expect((await api.catalog()).devices).toStrictEqual([
      { id: 'd-bodum', name: 'Chambord' },
    ])
    expect((await api.catalog()).methods).toEqual([
      { id: 'm-1', name: 'Hoffmann' },
    ])
    expect((await api.list(0)).items[0]).toMatchObject({
      id: 'press-1',
      methodName: 'Hoffmann',
      time: 240,
    })
  })

  it("prefills from the Coffee's newest French Press brew that is not Sealed", async () => {
    const brew = (id: string, coffeeId: string, sealed: boolean) => ({
      id,
      coffeeId,
      sealed,
      methodId: `method-${id}`,
      grinderId: `grinder-${id}`,
      brewingDeviceId: `device-${id}`,
      roastDate: '2026-11-20',
    })
    // getAll is newest first. Pour Over history must not be read.
    serve({
      'pouroverBrew.getAll': [brew('pour', 'coffee-a', false)],
      'frenchpressBrew.getAll': [
        brew('sealed', 'coffee-a', true),
        brew('press', 'coffee-a', false),
      ],
    })

    await expect(createLiveFrenchPressApi().latest('coffee-a')).resolves.toEqual({
      methodId: 'method-press',
      grinderId: 'grinder-press',
      brewingDeviceId: 'device-press',
      roastDate: '2026-11-20',
    })
  })

  it('saves the time as steep time', async () => {
    const bodies: Array<unknown> = []
    global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return Promise.resolve(
        new Response(JSON.stringify([{ result: { data: { json: null } } }]), {
          headers: { 'content-type': 'application/json' },
        }),
      )
    })

    onBrewDay()
    await createLiveFrenchPressApi().create({
      coffeeId: 'coffee-1',
      methodId: 'method-1',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '30',
      water: '500',
      time: 270,
      waterTemp: 96,
      brewEnvironment: null,
      grindSetting: '30',
      notes: null,
    })

    expect(bodies).toEqual([
      {
        url: expect.stringContaining('/api/trpc/frenchpressBrew.create'),
        body: {
          0: {
            json: {
              coffeeId: 'coffee-1',
              methodId: 'method-1',
              grinderId: 'grinder-1',
              brewingDeviceId: 'device-1',
              roastDate: null,
              brewedOn: BREW_DAY,
              dose: '30',
              water: '500',
              steepTime: 270,
              waterTemp: 96,
              grindSetting: '30',
              notes: null,
            },
          },
        },
      },
    ])
  })
})

describe('createLiveAeroPressApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it('offers only AeroPress devices and reads steep time', async () => {
    serve({
      'coffee.getAll': [],
      'aeropressMethod.list': [{ id: 'm-1', name: 'Inverted' }],
      'grinder.list': [],
      'brewingDevice.list': [
        { id: 'd-go', name: 'Go', brand: 'AeroPress', type: { name: 'AeroPress' } },
        {
          id: 'd-bodum',
          name: 'Chambord',
          brand: 'Bodum',
          type: { name: 'French Press' },
        },
      ],
      'aeropressBrew.getRecent': {
        total: 1,
        items: [
          {
            id: 'aero-1',
            coffee: { name: 'Huila', roaster: null },
            method: { name: 'Inverted' },
            grindSetting: '18',
            dose: '15',
            water: '220',
            steepTime: 90,
            sealed: false,
          },
        ],
      },
    })
    const api = createLiveAeroPressApi()

    const catalog = await api.catalog()
    expect(catalog.devices).toStrictEqual([
      {
        id: 'd-go',
        name: 'Go',
        label: 'Go · AeroPress',
        detail: 'AeroPress',
      },
    ])
    expect(catalog.methods).toEqual([{ id: 'm-1', name: 'Inverted' }])
    expect((await api.list(0)).items[0]).toMatchObject({
      id: 'aero-1',
      methodName: 'Inverted',
      time: 90,
    })
  })

  it("prefills from the Coffee's newest AeroPress brew that is not Sealed", async () => {
    const brew = (id: string, coffeeId: string, sealed: boolean) => ({
      id,
      coffeeId,
      sealed,
      methodId: `method-${id}`,
      grinderId: `grinder-${id}`,
      brewingDeviceId: `device-${id}`,
      roastDate: '2026-11-20',
    })
    // getAll is newest first. French Press history must not be read.
    serve({
      'frenchpressBrew.getAll': [brew('press', 'coffee-a', false)],
      'aeropressBrew.getAll': [
        brew('sealed', 'coffee-a', true),
        brew('aero', 'coffee-a', false),
      ],
    })

    await expect(createLiveAeroPressApi().latest('coffee-a')).resolves.toEqual({
      methodId: 'method-aero',
      grinderId: 'grinder-aero',
      brewingDeviceId: 'device-aero',
      roastDate: '2026-11-20',
    })
  })

  it('saves the time as steep time and sends no water temp', async () => {
    const bodies: Array<unknown> = []
    global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return Promise.resolve(
        new Response(JSON.stringify([{ result: { data: { json: null } } }]), {
          headers: { 'content-type': 'application/json' },
        }),
      )
    })

    onBrewDay()
    await createLiveAeroPressApi().create({
      coffeeId: 'coffee-1',
      methodId: 'method-1',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '15',
      water: '220',
      time: 90,
      waterTemp: null,
      brewEnvironment: null,
      grindSetting: '18',
      notes: null,
    })

    expect(bodies).toEqual([
      {
        url: expect.stringContaining('/api/trpc/aeropressBrew.create'),
        body: {
          0: {
            json: {
              coffeeId: 'coffee-1',
              methodId: 'method-1',
              grinderId: 'grinder-1',
              brewingDeviceId: 'device-1',
              roastDate: null,
              brewedOn: BREW_DAY,
              dose: '15',
              water: '220',
              steepTime: 90,
              grindSetting: '18',
              notes: null,
            },
          },
        },
      },
    ])
  })
})

describe('createLiveColdBrewApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it('refuses a Cold Brew with no environment and sends nothing', async () => {
    global.fetch = jest.fn()

    await expect(
      createLiveColdBrewApi().create({
        coffeeId: 'coffee-1',
        methodId: '',
        grinderId: 'grinder-1',
        brewingDeviceId: 'device-1',
        roastDate: null,
        dose: '100',
        water: '1000',
        time: 1110,
        waterTemp: null,
        brewEnvironment: null,
        grindSetting: '28',
        notes: null,
      }),
    ).rejects.toThrow('Select Counter or Fridge')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('offers only Cold Brew devices, no methods, and reads steep minutes', async () => {
    serve({
      'coffee.getAll': [],
      'grinder.list': [],
      'brewingDevice.list': [
        {
          id: 'd-toddy',
          name: 'Cold Brew System',
          brand: 'Toddy',
          type: { name: 'Cold Brew' },
        },
        { id: 'd-go', name: 'Go', brand: 'AeroPress', type: { name: 'AeroPress' } },
      ],
      'coldBrewBrew.getRecent': {
        total: 1,
        items: [
          {
            id: 'cold-1',
            coffee: { name: 'Huila', roaster: { name: ' Onyx ' } },
            grindSetting: '28',
            dose: '100',
            water: '1000',
            steepTime: 1080,
            brewEnvironment: 'Fridge',
            sealed: false,
          },
        ],
      },
    })
    const api = createLiveColdBrewApi()

    const catalog = await api.catalog()
    expect(catalog.devices).toStrictEqual([
      {
        id: 'd-toddy',
        name: 'Cold Brew System',
        label: 'Cold Brew System · Toddy',
        detail: 'Toddy',
      },
    ])
    expect(catalog.methods).toEqual([])
    expect((await api.list(0)).items[0]).toMatchObject({
      id: 'cold-1',
      coffeeName: 'Huila',
      roasterName: 'Onyx',
      methodName: '',
      time: 1080,
    })
  })

  it("prefills from the Coffee's newest Cold Brew that is not Sealed", async () => {
    const brew = (id: string, coffeeId: string, sealed: boolean) => ({
      id,
      coffeeId,
      sealed,
      grinderId: `grinder-${id}`,
      brewingDeviceId: `device-${id}`,
      roastDate: '2026-11-20',
    })
    // getAll is newest first. AeroPress history must not be read.
    serve({
      'aeropressBrew.getAll': [{ ...brew('aero', 'coffee-a', false), methodId: 'm' }],
      'coldBrewBrew.getAll': [
        brew('sealed', 'coffee-a', true),
        brew('cold', 'coffee-a', false),
      ],
    })

    await expect(createLiveColdBrewApi().latest('coffee-a')).resolves.toEqual({
      methodId: null,
      grinderId: 'grinder-cold',
      brewingDeviceId: 'device-cold',
      roastDate: '2026-11-20',
    })
  })

  it('saves steep minutes and the environment, with no method or water temp', async () => {
    const bodies: Array<unknown> = []
    global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return Promise.resolve(
        new Response(JSON.stringify([{ result: { data: { json: null } } }]), {
          headers: { 'content-type': 'application/json' },
        }),
      )
    })

    onBrewDay()
    await createLiveColdBrewApi().create({
      coffeeId: 'coffee-1',
      methodId: '',
      grinderId: 'grinder-1',
      brewingDeviceId: 'device-1',
      roastDate: null,
      dose: '100',
      water: '1000',
      time: 1110,
      waterTemp: null,
      brewEnvironment: 'Fridge',
      grindSetting: '28',
      notes: null,
    })

    expect(bodies).toEqual([
      {
        url: expect.stringContaining('/api/trpc/coldBrewBrew.create'),
        body: {
          0: {
            json: {
              coffeeId: 'coffee-1',
              grinderId: 'grinder-1',
              brewingDeviceId: 'device-1',
              roastDate: null,
              brewedOn: BREW_DAY,
              dose: '100',
              water: '1000',
              steepTime: 1110,
              brewEnvironment: 'Fridge',
              grindSetting: '28',
              notes: null,
            },
          },
        },
      },
    ])
  })
})

describe('createLiveEquipmentApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  function record() {
    const calls: Array<{ url: string; body: unknown }> = []
    global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      return Promise.resolve(
        new Response(JSON.stringify([{ result: { data: { json: 4 } } }]), {
          headers: { 'content-type': 'application/json' },
        }),
      )
    })
    return calls
  }

  it("lists grinders and devices with each device's type name", async () => {
    serve({
      'grinder.list': [
        { id: 'g-1', name: 'Zero', brand: 'Niche', userId: 'u-1' },
      ],
      'brewingDevice.list': [
        {
          id: 'd-1',
          name: 'V60',
          brand: 'Hario',
          typeId: 't-1',
          userId: 'u-1',
          type: { id: 't-1', name: 'Pour Over', userId: null },
        },
      ],
      'plan.current': { plan: 'pro', limits: {} },
    })
    const api = createLiveEquipmentApi()

    expect(await api.list()).toEqual({
      grinders: [{ id: 'g-1', name: 'Zero', brand: 'Niche' }],
      devices: [
        {
          id: 'd-1',
          name: 'V60',
          brand: 'Hario',
          typeId: 't-1',
          typeName: 'Pour Over',
        },
      ],
    })
    expect(await api.plan()).toBe('pro')
  })

  it('creates new gear and updates existing gear of each kind, sending no kind', async () => {
    const calls = record()
    const api = createLiveEquipmentApi()

    await api.save({ kind: 'grinder', name: 'Zero', brand: 'Niche' })
    await api.save({ kind: 'grinder', id: 'g-1', name: 'Ode', brand: 'Fellow' })
    await api.save({ kind: 'device', name: 'V60', brand: 'Hario', typeId: 't-1' })
    await api.save({
      kind: 'device',
      id: 'd-1',
      name: 'V60 02',
      brand: 'Hario',
      typeId: 't-1',
    })

    expect(
      calls.map(({ url, body }) => [new URL(url).pathname, body]),
    ).toEqual([
      [
        '/api/trpc/grinder.create',
        { 0: { json: { name: 'Zero', brand: 'Niche' } } },
      ],
      [
        '/api/trpc/grinder.update',
        { 0: { json: { id: 'g-1', name: 'Ode', brand: 'Fellow' } } },
      ],
      [
        '/api/trpc/brewingDevice.create',
        { 0: { json: { name: 'V60', brand: 'Hario', typeId: 't-1' } } },
      ],
      [
        '/api/trpc/brewingDevice.update',
        {
          0: {
            json: { id: 'd-1', name: 'V60 02', brand: 'Hario', typeId: 't-1' },
          },
        },
      ],
    ])
  })

  it('counts and deletes on the endpoint of the kind asked for', async () => {
    const calls = record()
    const api = createLiveEquipmentApi()

    expect(await api.brewCount('device', 'd-1')).toBe(4)
    await api.remove('grinder', 'g-1')

    expect(calls.map(({ url }) => new URL(url).pathname)).toEqual([
      '/api/trpc/brewingDevice.brewCount',
      '/api/trpc/grinder.delete',
    ])
    expect(new URL(calls[0]?.url ?? '').searchParams.get('input')).toBe(
      JSON.stringify({ 0: { json: 'd-1' } }),
    )
    expect(calls[1]?.body).toEqual({ 0: { json: 'g-1' } })
  })

  it('adds a device type and reads the types back', async () => {
    serve({
      'brewingDeviceType.list': [{ id: 't-1', name: 'Pour Over', userId: null }],
    })
    expect(await createLiveEquipmentApi().deviceTypes()).toEqual([
      { id: 't-1', name: 'Pour Over' },
    ])

    const calls: Array<{ url: string; body: unknown }> = []
    global.fetch = jest.fn((url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { result: { data: { json: { id: 't-new', name: 'Siphon' } } } },
          ]),
          { headers: { 'content-type': 'application/json' } },
        ),
      )
    })
    expect(await createLiveEquipmentApi().addDeviceType('Siphon')).toEqual({
      id: 't-new',
      name: 'Siphon',
    })
    expect(calls).toEqual([
      {
        url: expect.stringContaining('/api/trpc/brewingDeviceType.create'),
        body: { 0: { json: { name: 'Siphon' } } },
      },
    ])
  })
})

describe('brew filters on the live APIs', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  function record() {
    const urls: Array<URL> = []
    global.fetch = jest.fn((url: RequestInfo | URL) => {
      const parsed = new URL(String(url))
      urls.push(parsed)
      const paths = decodeURIComponent(
        parsed.pathname.split('/api/trpc/')[1],
      ).split(',')
      const data = (path: string) =>
        path.endsWith('.getCoffeeIds')
          ? [`coffee-from-${path.split('.')[0]}`]
          : { items: [], total: 0, nextCursor: null }
      return Promise.resolve(
        new Response(
          JSON.stringify(
            paths.map((path) => ({ result: { data: { json: data(path) } } })),
          ),
          { headers: { 'content-type': 'application/json' } },
        ),
      )
    })
    return urls
  }
  const inputOf = (url: URL | undefined) =>
    JSON.parse(url?.searchParams.get('input') ?? '{}')[0]?.json

  it('sends only the filters that are set', async () => {
    const urls = record()

    await createLiveColdBrewApi().list(20, undefined, {
      coffeeId: 'coffee-huila',
      dialedInOnly: true,
      search: '',
    })
    await createLiveColdBrewApi().list(0, undefined, {
      coffeeId: null,
      dialedInOnly: false,
      search: '   ',
    })
    await createLiveEspressoApi().listShots(null, undefined, {
      coffeeId: null,
      dialedInOnly: true,
      search: '',
    })

    expect(urls[0]?.pathname).toBe('/api/trpc/coldBrewBrew.getRecent')
    expect(inputOf(urls[0])).toEqual({
      limit: 20,
      offset: 20,
      coffeeId: 'coffee-huila',
      dialedIn: true,
    })
    expect(inputOf(urls[1])).toEqual({ limit: 20, offset: 0 })
    expect(urls[2]?.pathname).toBe('/api/trpc/espressoShot.getRecent')
    expect(inputOf(urls[2])).toEqual({ limit: 20, dialedIn: true })
  })

  it('sends a Shot search as q, trimmed and cut to what the server takes', async () => {
    const urls = record()

    await createLiveEspressoApi().listShots(null, undefined, {
      coffeeId: 'coffee-guji',
      dialedInOnly: false,
      search: `  ${'x'.repeat(ESPRESSO_SHOT_Q_MAX + 5)}  `,
    })

    expect(inputOf(urls[0])).toEqual({
      limit: 20,
      coffeeId: 'coffee-guji',
      q: 'x'.repeat(ESPRESSO_SHOT_Q_MAX),
    })
  })

  it("searches a method's Brews on what web searches, never on what a Sealed one withholds", async () => {
    const urls: Array<URL> = []
    const brew = (id: string, extra: Record<string, unknown>) => ({
      id,
      coffeeId: 'coffee-huila',
      coffee: { name: 'Huila', roaster: null },
      method: null,
      brewingDeviceId: 'toddy',
      grindSetting: null,
      dose: null,
      water: null,
      steepTime: null,
      notes: null,
      grinder: null,
      brewingDevice: null,
      sealed: false,
      isDialedIn: false,
      ...extra,
    })
    const all = [
      brew('by-notes', { notes: 'Bright and jammy' }),
      brew('by-grinder', { grinder: { name: 'Comandante' } }),
      brew('by-device', { brewingDevice: { name: 'Toddy Pro' } }),
      brew('by-time', { steepTime: 1080, dose: '100', water: '1000' }),
      brew('other-coffee', {
        coffeeId: 'coffee-guji',
        coffee: { name: 'Guji', roaster: null },
        notes: 'jammy too',
        isDialedIn: true,
      }),
      brew('sealed', {
        coffeeId: 'coffee-lintong',
        coffee: { name: 'Lintong', roaster: null },
        sealed: true,
      }),
    ]
    global.fetch = jest.fn((url: RequestInfo | URL) => {
      urls.push(new URL(String(url)))
      return Promise.resolve(
        new Response(JSON.stringify([{ result: { data: { json: all } } }]), {
          headers: { 'content-type': 'application/json' },
        }),
      )
    })
    const api = createLiveColdBrewApi()
    const search = async (filters: Partial<BrewFilters>) =>
      (
        await api.list(0, undefined, {
          coffeeId: null,
          dialedInOnly: false,
          search: '',
          ...filters,
        })
      ).items.map((item) => item.id)

    expect(await search({ search: 'JAMMY' })).toEqual([
      'by-notes',
      'other-coffee',
    ])
    expect(await search({ search: 'comandante' })).toEqual(['by-grinder'])
    expect(await search({ search: 'toddy pro' })).toEqual(['by-device'])
    expect(await search({ search: '18h' })).toEqual(['by-time'])
    expect(await search({ search: '1:10' })).toEqual(['by-time'])
    expect(await search({ search: 'jammy', coffeeId: 'coffee-huila' })).toEqual(
      ['by-notes'],
    )
    expect(await search({ search: 'jammy', dialedInOnly: true })).toEqual([
      'other-coffee',
    ])
    expect(await search({ search: 'lintong' })).toEqual(['sealed'])
    expect(await search({ search: '-' })).toEqual([])
    expect(await search({ search: 'null' })).toEqual([])
    expect(urls.map((url) => url.pathname)).toEqual(
      Array(urls.length).fill('/api/trpc/coldBrewBrew.getAll'),
    )
  })

  it("reads each method's Coffees from that method", async () => {
    record()
    const coffeeIds = createLiveBrewCoffeeIds()

    expect(await coffeeIds('espresso')).toEqual(['coffee-from-espressoShot'])
    expect(await coffeeIds('pourover')).toEqual(['coffee-from-pouroverBrew'])
    expect(await coffeeIds('frenchpress')).toEqual([
      'coffee-from-frenchpressBrew',
    ])
    expect(await coffeeIds('aeropress')).toEqual(['coffee-from-aeropressBrew'])
    expect(await coffeeIds('coldbrew')).toEqual(['coffee-from-coldBrewBrew'])
  })
})

describe('createLiveDialedInApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it("reads the reference's output from the server's output grams", async () => {
    serve({
      'dialedInBrew.get': [
        {
          coffeeId: 'coffee-1',
          brewingMethod: 'coldBrew',
          brewingDeviceId: 'device-1',
          brewId: 'cold-1',
          coffeeName: 'Huila',
          deviceName: 'Toddy',
          grindSetting: '28',
          dose: '100',
          outputGrams: '1000',
          outputLabel: 'Water',
          time: 1080,
          timeUnit: 'min',
          sealed: false,
        },
      ],
    })
    const api = createLiveDialedInApi()

    expect(
      await api.reference({
        coffeeId: 'coffee-1',
        brewingMethod: 'coldBrew',
        brewingDeviceId: 'device-1',
      }),
    ).toEqual({
      deviceName: 'Toddy',
      sealed: false,
      grindSetting: '28',
      dose: '100',
      output: '1000',
      time: 1080,
    })

    serve({ 'dialedInBrew.get': [] })
    expect(
      await api.reference({
        coffeeId: 'coffee-1',
        brewingMethod: 'coldBrew',
        brewingDeviceId: 'device-1',
      }),
    ).toBeNull()
  })
})

describe('createLiveBrewDetailApi', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  const loggedAt = '2026-11-20T12:00:00.000Z'
  const shared = {
    id: 'brew-1',
    coffee: { name: 'Guji', roaster: { name: 'Sey' } },
    createdAt: loggedAt,
    sealed: false,
    isDialedIn: true,
    brewingDeviceId: 'device-1',
    grinder: { name: 'Comandante', brand: 'C40' },
    brewingDevice: { name: 'Clever', brand: 'Clever' },
    roastDate: '2026-11-08',
    grindSetting: '24',
    dose: '20',
    notes: 'Bright',
  }
  const read = {
    id: 'brew-1',
    coffeeName: 'Guji',
    roasterName: 'Sey',
    createdAt: new Date(loggedAt),
    sealed: false,
    isDialedIn: true,
    brewingDeviceId: 'device-1',
    grinder: { name: 'Comandante', brand: 'C40' },
    brewingDevice: { name: 'Clever', brand: 'Clever' },
    roastDate: '2026-11-08',
    grindSetting: '24',
    dose: '20',
    notes: 'Bright',
  }

  it("reads each method's own water, time and temperature columns", async () => {
    serve({
      'espressoShot.getById': { ...shared, yield: '38', time: 29 },
      'aeropressBrew.getById': {
        ...shared,
        method: { name: 'Inverted' },
        water: '230',
        steepTime: 95,
      },
      'pouroverBrew.getById': {
        ...shared,
        method: { name: 'Hoffmann' },
        water: '320',
        brewTime: 210,
        waterTemp: 94,
      },
      'frenchpressBrew.getById': {
        ...shared,
        method: { name: 'Standard' },
        water: '300',
        steepTime: 240,
        waterTemp: 96,
      },
      'coldBrewBrew.getById': {
        ...shared,
        water: '800',
        steepTime: 1080,
        brewEnvironment: 'Fridge',
      },
    })
    const api = createLiveBrewDetailApi()

    await expect(api.get('espresso', 'brew-1')).resolves.toEqual({
      ...read,
      method: 'Espresso',
      variant: null,
      output: '38',
      time: 29,
      waterTemp: null,
      brewEnvironment: null,
    })
    await expect(api.get('aeropress', 'brew-1')).resolves.toEqual({
      ...read,
      method: 'AeroPress',
      variant: 'Inverted',
      output: '230',
      time: 95,
      waterTemp: null,
      brewEnvironment: null,
    })
    await expect(api.get('pourover', 'brew-1')).resolves.toEqual({
      ...read,
      method: 'Pour Over',
      variant: 'Hoffmann',
      output: '320',
      time: 210,
      waterTemp: 94,
      brewEnvironment: null,
    })
    await expect(api.get('frenchpress', 'brew-1')).resolves.toEqual({
      ...read,
      method: 'French Press',
      variant: 'Standard',
      output: '300',
      time: 240,
      waterTemp: 96,
      brewEnvironment: null,
    })
    await expect(api.get('coldbrew', 'brew-1')).resolves.toEqual({
      ...read,
      method: 'Cold Brew',
      variant: null,
      output: '800',
      time: 1080,
      waterTemp: null,
      brewEnvironment: 'Fridge',
    })
  })
})
