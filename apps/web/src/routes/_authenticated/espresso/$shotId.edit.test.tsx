import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryObserver } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { useFieldContext } from '@/hooks/form-context'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import {
  makeBrewingDevice,
  makeCoffee,
  makeGrinder,
  makeRecentShot,
} from '@/test/factories'
import { Route } from './$shotId.edit'

const SHOT = '00000000-0000-4000-8000-0000000000bb'
const COFFEE = '00000000-0000-4000-8000-000000000001'
const GRINDER = '00000000-0000-4000-8000-000000000003'
const ESP_DEVICE = '00000000-0000-4000-8000-000000000005'
const AERO_DEVICE = '00000000-0000-4000-8000-000000000004'
const ts = new Date('2026-06-01T08:00:00.000Z')

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), shotId: '' }))
mocks.shotId = SHOT

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useParams: () => mocks,
  }),
  useNavigate: () => mocks.navigate,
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
  const { queryClient: qc, trpc } = providers
  qc.setQueryData(trpc.coffee.getAll.queryKey(), [
    makeCoffee({ id: COFFEE, name: 'Ethiopia Guji' }),
  ])
  qc.setQueryData(trpc.grinder.list.queryKey(), [
    makeGrinder({ id: GRINDER, name: 'Niche Zero' }),
  ])
  qc.setQueryData(trpc.brewingDevice.list.queryKey(), [
    makeBrewingDevice({
      id: ESP_DEVICE,
      name: 'Linea Mini',
      type: {
        id: 't2',
        userId: null,
        name: 'Espresso',
        nameKey: 'espresso',
        createdAt: ts,
        updatedAt: ts,
      },
    }),
    makeBrewingDevice({ id: AERO_DEVICE, name: 'AeroPress Go' }),
  ])
  qc.setQueryData(
    trpc.espressoShot.getById.queryKey(SHOT),
    makeRecentShot({
      id: SHOT,
      coffeeId: COFFEE,
      grinderId: GRINDER,
      brewingDeviceId: ESP_DEVICE,
      dose: '18',
      yield: '36',
      roastDate: '2026-05-01',
    }),
  )
  return providers
}

const EditEspressoShot = Route.options.component!

describe('EditEspressoShot form', () => {
  it('opens the number keyboard for dose, yield and time', () => {
    const { Wrapper } = seeded()
    render(<EditEspressoShot />, { wrapper: Wrapper })

    expect(screen.getByLabelText(/^Dose/).getAttribute('inputmode')).toBe(
      'decimal',
    )
    expect(screen.getByLabelText(/^Yield/).getAttribute('inputmode')).toBe(
      'decimal',
    )
    expect(screen.getByLabelText(/^Time/).getAttribute('inputmode')).toBe(
      'numeric',
    )
  })

  it('stops the grind setting at 120 characters and notes at 2,000', () => {
    const { Wrapper } = seeded()
    render(<EditEspressoShot />, { wrapper: Wrapper })

    expect(
      screen.getByLabelText(/^Grind Setting/).getAttribute('maxlength'),
    ).toBe('120')
    expect(screen.getByLabelText(/^Notes/).getAttribute('maxlength')).toBe(
      '2000',
    )
  })

  it('offers only Espresso-type brewing devices', () => {
    const { Wrapper } = seeded()
    render(<EditEspressoShot />, { wrapper: Wrapper })

    const deviceSelect = screen.getByRole('combobox', {
      name: 'Brewing Device',
    })
    expect(
      within(deviceSelect).getByRole('option', { name: 'Linea Mini' }),
    ).toBeTruthy()
    expect(
      within(deviceSelect).queryByRole('option', { name: 'AeroPress Go' }),
    ).toBeNull()
  })

  it('loads the shot’s existing values into the form', () => {
    const { Wrapper } = seeded()
    render(<EditEspressoShot />, { wrapper: Wrapper })

    // The dose/yield inputs are prefilled from the loaded shot.
    expect(screen.getByDisplayValue('18')).toBeTruthy()
    expect(screen.getByDisplayValue('36')).toBeTruthy()
    expect(screen.getByText('May 1st, 2026')).toBeTruthy()
    expect(screen.queryByText('April 30th, 2026')).toBeNull()
  })

  it('names a saved roast date after the brew day at the field and sends nothing', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { Wrapper, queryClient, trpc } = seeded()
      queryClient.setQueryData(
        trpc.espressoShot.getById.queryKey(SHOT),
        makeRecentShot({
          id: SHOT,
          coffeeId: COFFEE,
          grinderId: GRINDER,
          brewingDeviceId: ESP_DEVICE,
          dose: '18',
          yield: '36',
          brewedOn: '2026-06-01',
          roastDate: '2026-06-02',
        }),
      )
      render(<EditEspressoShot />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '19' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(
        await screen.findByText("Roast date can't be after the brew date"),
      ).toBeTruthy()
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('accepts a roast date on the brew day wherever the shot is edited from', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { Wrapper, queryClient, trpc } = seeded()
      queryClient.setQueryData(
        trpc.espressoShot.getById.queryKey(SHOT),
        makeRecentShot({
          id: SHOT,
          coffeeId: COFFEE,
          grinderId: GRINDER,
          brewingDeviceId: ESP_DEVICE,
          dose: '18',
          yield: '36',
          createdAt: new Date('2026-06-01T15:30:00Z'),
          brewedOn: '2026-06-02',
          roastDate: '2026-06-02',
        }),
      )
      render(<EditEspressoShot />, { wrapper: Wrapper })

      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      expect(
        screen.queryByText("Roast date can't be after the brew date"),
      ).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('submits an update carrying the shot id', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { Wrapper } = seeded()
      render(<EditEspressoShot />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '19' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('espressoShot.update')
      const body = String(init?.body ?? '')
      expect(body).toContain(SHOT)
      expect(body).toContain('19')
      expect(body).toContain('2026-05-01')
      expect(body).not.toContain('2026-04-30')
      expect(body).not.toMatch(/2026-05-01T/)
      await waitFor(() =>
        expect(mocks.navigate).toHaveBeenCalledWith({
          to: '/brews',
          search: { method: 'espresso' },
        }),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('does not go to Brews when the update lands after the form closed', async () => {
    mocks.navigate.mockClear()
    let answer: (response: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) =>
        String(input).includes('espressoShot.update')
          ? new Promise<Response>((resolve) => {
              answer = resolve
            })
          : Promise.resolve(trpcSuccess()),
      )
    try {
      const { queryClient, Wrapper } = seeded()
      const { unmount } = render(<EditEspressoShot />, { wrapper: Wrapper })
      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '19' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('espressoShot.update'),
          ),
        ).toBe(true),
      )

      unmount()
      await act(async () => {
        answer(trpcSuccess())
      })
      // onSuccess has run once the mutation reads as succeeded.
      await waitFor(() =>
        expect(
          queryClient
            .getMutationCache()
            .getAll()
            .map((mutation) => mutation.state.status),
        ).toContain('success'),
      )
      expect(mocks.navigate).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('reopens on the saved values while the shot history still refreshes', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
      // Other reads fail and keep their cached data.
      String(input).includes('espressoShot.update')
        ? Promise.resolve(trpcSuccess())
        : String(input).includes('espressoShot.getById')
          ? Promise.resolve(
              trpcSuccess(
                makeRecentShot({
                  id: SHOT,
                  coffeeId: COFFEE,
                  grinderId: GRINDER,
                  brewingDeviceId: ESP_DEVICE,
                  dose: '19',
                  yield: '36',
                  roastDate: '2026-05-01',
                }),
              ),
            )
          : Promise.reject(new Error('Network request failed')),
    )
    // A shown latest-shot read the save refreshes, held until the end.
    const { queryClient, trpc, Wrapper } = seeded()
    let release: () => void = () => {}
    const history = new QueryObserver(queryClient, {
      queryKey: trpc.espressoShot.getLatestUnsealed.queryKey({
        coffeeId: COFFEE,
      }),
      queryFn: () =>
        new Promise<null>((resolve) => {
          release = () => resolve(null)
        }),
    })
    const unsubscribe = history.subscribe(() => {})
    try {
      await act(async () => release())
      const first = render(<EditEspressoShot />, { wrapper: Wrapper })
      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '19' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('espressoShot.update'),
          ),
        ).toBe(true),
      )
      // The save has landed; its refresh waits on the held history read.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50))
      })

      // Back and in again before the history read lands.
      first.unmount()
      render(<EditEspressoShot />, { wrapper: Wrapper })
      expect(screen.getByLabelText<HTMLInputElement>(/^Dose/).value).toBe('19')
    } finally {
      await act(async () => release())
      // Let the save's refresh finish here, not in the next test.
      await waitFor(() =>
        expect(
          queryClient
            .getMutationCache()
            .getAll()
            .map((mutation) => mutation.state.status),
        ).toContain('success'),
      )
      unsubscribe()
      fetchSpy.mockRestore()
    }
  })

  it('invalidates dialed-in lookups after save', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = seeded()
      const setKey = {
        coffeeId: COFFEE,
        brewingMethod: 'espresso' as const,
        brewingDeviceId: ESP_DEVICE,
      }
      queryClient.setQueryData(trpc.dialedInBrew.get.queryKey(setKey), [])

      render(<EditEspressoShot />, { wrapper: Wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => {
        expect(
          queryClient.getQueryState(trpc.dialedInBrew.get.queryKey(setKey))
            ?.isInvalidated,
        ).toBe(true)
      })
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
