import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useFieldContext } from '@/hooks/form-context'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import { Route } from './new'

const ESPRESSO = '00000000-0000-4000-8000-000000000011'
const POUR_OVER = '00000000-0000-4000-8000-000000000012'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  back: vi.fn(),
  search: {},
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: () => mocks.search,
  }),
  useNavigate: () => mocks.navigate,
  useRouter: () => ({
    history: { back: mocks.back, canGoBack: () => true },
  }),
}))

vi.mock('@/components/form/search-select', () => ({
  SearchSelect: ({
    label,
    options,
  }: {
    label: string
    options: Array<{ value: string; label: string }>
  }) => {
    const field = useFieldContext<string>()
    return (
      <select
        aria-label={label}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
      >
        <option value="">Select {label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  },
}))

function seeded() {
  const providers = createTestProviders()
  const stamps = { createdAt: new Date(), updatedAt: new Date(), userId: null }
  providers.queryClient.setQueryData(
    providers.trpc.brewingDeviceType.list.queryKey(),
    [
      { id: ESPRESSO, name: 'Espresso', nameKey: 'espresso', ...stamps },
      { id: POUR_OVER, name: 'Pour Over', nameKey: 'pour over', ...stamps },
    ],
  )
  return providers
}

function fillAndAdd() {
  fireEvent.change(screen.getByLabelText(/^Name/), {
    target: { value: 'Linea Mini' },
  })
  fireEvent.change(screen.getByLabelText(/^Brand/), {
    target: { value: 'La Marzocco' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

function NewBrewingDevice() {
  const Component = Route.options.component
  return Component ? <Component /> : null
}

describe('NewBrewingDevice from the first-brew checklist', () => {
  it("starts on the method's type and goes back after saving", async () => {
    mocks.search = { from: 'setup', type: 'Espresso' }
    mocks.navigate.mockClear()
    mocks.back.mockClear()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(trpcSuccess({})))
    try {
      const { Wrapper } = seeded()
      render(<NewBrewingDevice />, { wrapper: Wrapper })
      expect(screen.getByRole('combobox', { name: 'Type' })).toHaveProperty(
        'value',
        ESPRESSO,
      )

      fillAndAdd()

      await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1))
      expect(mocks.navigate).not.toHaveBeenCalled()
      const create = fetchSpy.mock.calls.find(([url]) =>
        String(url).includes('brewingDevice.create'),
      )
      expect(String(create?.[1]?.body ?? '')).toContain(ESPRESSO)
    } finally {
      mocks.search = {}
      fetchSpy.mockRestore()
    }
  })

  it('goes back only once the cached device list holds the saved device', async () => {
    mocks.search = { from: 'setup', type: 'Espresso' }
    mocks.back.mockClear()
    const saved = [{ id: 'device-linea', name: 'Linea Mini' }]
    let listReads = 0
    let finishList: (value: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (!String(input).includes('brewingDevice.list')) {
          return Promise.resolve(trpcSuccess({}))
        }
        listReads += 1
        if (listReads === 1) return Promise.resolve(trpcSuccess([]))
        return new Promise((resolve) => {
          finishList = resolve
        })
      })
    try {
      const { Wrapper, queryClient, trpc } = seeded()
      await queryClient.prefetchQuery(trpc.brewingDevice.list.queryOptions())
      render(<NewBrewingDevice />, { wrapper: Wrapper })

      fillAndAdd()
      await waitFor(() => expect(listReads).toBe(2))
      expect(mocks.back).not.toHaveBeenCalled()

      finishList(trpcSuccess(saved))
      await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1))
      expect(
        queryClient.getQueryData(trpc.brewingDevice.list.queryKey()),
      ).toEqual(saved)
    } finally {
      mocks.search = {}
      fetchSpy.mockRestore()
    }
  })

  it('drops a device list read begun before the save', async () => {
    mocks.search = { from: 'setup', type: 'Espresso' }
    mocks.back.mockClear()
    const saved = [{ id: 'device-linea', name: 'Linea Mini' }]
    let listReads = 0
    let finishEarly: (value: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (!String(input).includes('brewingDevice.list')) {
          return Promise.resolve(trpcSuccess({}))
        }
        listReads += 1
        if (listReads === 1) {
          return new Promise((resolve) => {
            finishEarly = resolve
          })
        }
        return Promise.resolve(trpcSuccess(saved))
      })
    try {
      const { Wrapper, queryClient, trpc } = seeded()
      void queryClient.prefetchQuery(trpc.brewingDevice.list.queryOptions())
      await waitFor(() => expect(listReads).toBe(1))
      render(<NewBrewingDevice />, { wrapper: Wrapper })

      fillAndAdd()
      await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1))
      finishEarly(trpcSuccess([]))

      expect(
        await queryClient.fetchQuery({
          ...trpc.brewingDevice.list.queryOptions(),
          staleTime: 30_000,
        }),
      ).toEqual(saved)
    } finally {
      mocks.search = {}
      fetchSpy.mockRestore()
    }
  })

  it('stays put when the save settles after the form closed', async () => {
    mocks.search = { from: 'setup', type: 'Espresso' }
    mocks.navigate.mockClear()
    mocks.back.mockClear()
    let finishCreate: (value: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (String(input).includes('brewingDevice.create')) {
          return new Promise((resolve) => {
            finishCreate = resolve
          })
        }
        return Promise.resolve(trpcSuccess([]))
      })
    try {
      const { Wrapper, queryClient } = seeded()
      const view = render(<NewBrewingDevice />, { wrapper: Wrapper })
      fillAndAdd()
      await waitFor(() => expect(queryClient.isMutating()).toBe(1))

      view.unmount()
      finishCreate(trpcSuccess({}))
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(mocks.back).not.toHaveBeenCalled()
      expect(mocks.navigate).not.toHaveBeenCalled()
    } finally {
      mocks.search = {}
      fetchSpy.mockRestore()
    }
  })
})
