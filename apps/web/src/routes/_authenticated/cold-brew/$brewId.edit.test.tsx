import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useFieldContext } from '@/hooks/form-context'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import {
  makeBrewingDevice,
  makeCoffee,
  makeColdBrewBrew,
  makeGrinder,
} from '@/test/factories'
import { Route } from './$brewId.edit'

const BREW = '00000000-0000-4000-8000-0000000000aa'
const COFFEE = '00000000-0000-4000-8000-000000000001'
const GRINDER = '00000000-0000-4000-8000-000000000003'
const CB_DEVICE = '00000000-0000-4000-8000-000000000004'
const ESP_DEVICE = '00000000-0000-4000-8000-000000000005'
const ts = new Date('2026-06-01T08:00:00.000Z')

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), brewId: '' }))
mocks.brewId = BREW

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
    makeGrinder({ id: GRINDER, name: 'Ode' }),
  ])
  qc.setQueryData(trpc.brewingDevice.list.queryKey(), [
    makeBrewingDevice({
      id: CB_DEVICE,
      name: 'Toddy',
      brand: 'Toddy',
      type: {
        id: 't5',
        userId: null,
        name: 'Cold Brew',
        nameKey: 'cold brew',
        createdAt: ts,
        updatedAt: ts,
      },
    }),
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
  ])
  qc.setQueryData(
    trpc.coldBrewBrew.getById.queryKey(BREW),
    makeColdBrewBrew({
      id: BREW,
      coffeeId: COFFEE,
      grinderId: GRINDER,
      brewingDeviceId: CB_DEVICE,
      dose: '50',
      water: '500',
      steepTime: 1080,
      brewEnvironment: 'Fridge',
      grindSetting: 'coarse',
    }),
  )
  return providers
}

const EditColdBrewBrew = Route.options.component!

describe('EditColdBrewBrew form', () => {
  it('offers only Cold Brew-type brewing devices', () => {
    const { Wrapper } = seeded()
    render(<EditColdBrewBrew />, { wrapper: Wrapper })

    const deviceSelect = screen.getByRole('combobox', {
      name: 'Brewing Device',
    })
    expect(
      within(deviceSelect).getByRole('option', { name: 'Toddy' }),
    ).toBeTruthy()
    expect(
      within(deviceSelect).queryByRole('option', { name: 'Linea Mini' }),
    ).toBeNull()
  })

  it('loads the brew’s existing values into the form', () => {
    const { Wrapper } = seeded()
    render(<EditColdBrewBrew />, { wrapper: Wrapper })

    expect(screen.getByDisplayValue('50')).toBeTruthy() // dose
    expect(screen.getByDisplayValue('500')).toBeTruthy() // water
    // 1080 minutes -> 18 hours in the hours input.
    expect(screen.getByDisplayValue('18')).toBeTruthy()
    // Brew environment select prefilled.
    expect(screen.getByDisplayValue('Fridge')).toBeTruthy()
  })

  it('submits an update carrying the brew id', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { Wrapper } = seeded()
      render(<EditColdBrewBrew />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '55' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('coldBrewBrew.update')
      const body = String(init?.body ?? '')
      expect(body).toContain(BREW)
      expect(body).toContain('55')
      await waitFor(() =>
        expect(mocks.navigate).toHaveBeenCalledWith({
          to: '/brews',
          search: { method: 'coldbrew' },
        }),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('starts a new form for another brew id', () => {
    // TanStack Form keeps its first defaultValues, so reusing this form for
    // another brew would show the old brew's values and save them over it.
    const deps = (brewId: string) =>
      JSON.stringify(
        // @ts-expect-error -- remountDeps reads only params
        Route.options.remountDeps?.({ params: { brewId } }),
      )
    expect(deps('a')).not.toBe(deps('b'))
  })

  it('does not go to Brews when the update lands after the form closed', async () => {
    mocks.navigate.mockClear()
    let answer: (response: Response) => void = () => {}
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    )
    try {
      const { queryClient, Wrapper } = seeded()
      const { unmount } = render(<EditColdBrewBrew />, { wrapper: Wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('coldBrewBrew.update'),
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

  it('invalidates dialed-in lookups after save', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = seeded()
      const setKey = {
        coffeeId: COFFEE,
        brewingMethod: 'coldBrew' as const,
        brewingDeviceId: CB_DEVICE,
      }
      queryClient.setQueryData(trpc.dialedInBrew.get.queryKey(setKey), [])

      render(<EditColdBrewBrew />, { wrapper: Wrapper })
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
