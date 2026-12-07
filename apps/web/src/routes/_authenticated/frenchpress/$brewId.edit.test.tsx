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
  makeFrenchpressBrew,
  makeFrenchpressMethod,
  makeGrinder,
} from '@/test/factories'
import { Route } from './$brewId.edit'

const BREW = '00000000-0000-4000-8000-0000000000aa'
const COFFEE = '00000000-0000-4000-8000-000000000001'
const METHOD = '00000000-0000-4000-8000-000000000002'
const GRINDER = '00000000-0000-4000-8000-000000000003'
const FP_DEVICE = '00000000-0000-4000-8000-000000000004'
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
  qc.setQueryData(trpc.frenchpressMethod.list.queryKey(), [
    makeFrenchpressMethod({ id: METHOD, name: 'Standard' }),
  ])
  qc.setQueryData(trpc.grinder.list.queryKey(), [
    makeGrinder({ id: GRINDER, name: 'Ode' }),
  ])
  qc.setQueryData(trpc.brewingDevice.list.queryKey(), [
    makeBrewingDevice({
      id: FP_DEVICE,
      name: 'Chambord',
      brand: 'Bodum',
      type: {
        id: 't4',
        userId: null,
        name: 'French Press',
        nameKey: 'french press',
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
    trpc.frenchpressBrew.getById.queryKey(BREW),
    makeFrenchpressBrew({
      id: BREW,
      coffeeId: COFFEE,
      methodId: METHOD,
      grinderId: GRINDER,
      brewingDeviceId: FP_DEVICE,
      dose: '30',
      water: '500',
      steepTime: 210,
      waterTemp: 95,
      // Distinct from dose so getByDisplayValue('30') is unambiguous.
      grindSetting: '28',
    }),
  )
  return providers
}

const EditFrenchpressBrew = Route.options.component!

describe('EditFrenchpressBrew form', () => {
  it('offers only French Press-type brewing devices', () => {
    const { Wrapper } = seeded()
    render(<EditFrenchpressBrew />, { wrapper: Wrapper })

    const deviceSelect = screen.getByRole('combobox', {
      name: 'Brewing Device',
    })
    expect(
      within(deviceSelect).getByRole('option', { name: 'Chambord' }),
    ).toBeTruthy()
    expect(
      within(deviceSelect).queryByRole('option', { name: 'Linea Mini' }),
    ).toBeNull()
  })

  it('loads the brew’s existing values into the form', () => {
    const { Wrapper } = seeded()
    render(<EditFrenchpressBrew />, { wrapper: Wrapper })

    // The dose/water/temp inputs and Method select are prefilled from the brew.
    // Dose is 30; do not use getByDisplayValue('30') — seconds is also 30.
    expect(screen.getByLabelText<HTMLInputElement>(/^Dose/).value).toBe('30')
    expect(screen.getByLabelText<HTMLInputElement>(/^Water \(g\)/).value).toBe(
      '500',
    )
    expect(screen.getByLabelText<HTMLInputElement>(/^Water Temp/).value).toBe(
      '95',
    )
    expect(screen.getByDisplayValue('Standard')).toBeTruthy()
    // 210 seconds is entered as minutes + seconds, not a raw seconds box.
    expect(
      screen.getByLabelText<HTMLInputElement>('Steep Time (minutes)').value,
    ).toBe('3')
    expect(
      screen.getByLabelText<HTMLInputElement>('Steep Time (seconds)').value,
    ).toBe('30')
  })

  it('submits an update carrying the brew id', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { Wrapper } = seeded()
      render(<EditFrenchpressBrew />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Dose/), {
        target: { value: '31' },
      })
      fireEvent.change(screen.getByLabelText('Steep Time (minutes)'), {
        target: { value: '4' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('frenchpressBrew.update')
      const body = String(init?.body ?? '')
      expect(body).toContain(BREW)
      expect(body).toContain('31')
      // 4 minutes + the loaded 30 seconds → 270 whole seconds.
      expect(body).toMatch(/"steepTime":270/)
      await waitFor(() =>
        expect(mocks.navigate).toHaveBeenCalledWith({
          to: '/brews',
          search: { method: 'frenchpress' },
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
      const { unmount } = render(<EditFrenchpressBrew />, { wrapper: Wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('frenchpressBrew.update'),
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
        brewingMethod: 'frenchpress' as const,
        brewingDeviceId: FP_DEVICE,
      }
      queryClient.setQueryData(trpc.dialedInBrew.get.queryKey(setKey), [])

      render(<EditFrenchpressBrew />, { wrapper: Wrapper })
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
