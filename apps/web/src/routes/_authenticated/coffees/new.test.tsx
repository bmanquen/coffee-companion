import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useFieldContext } from '@/hooks/form-context'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import { Route } from './new'

const ROASTER = '00000000-0000-4000-8000-000000000001'
const ROAST_LEVEL = '00000000-0000-4000-8000-000000000002'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  back: vi.fn(),
  canGoBack: true,
  search: {},
  track: vi.fn(),
}))

vi.mock('@/lib/analytics', () => ({ track: mocks.track }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: () => mocks.search,
  }),
  useNavigate: () => mocks.navigate,
  useRouter: () => ({
    history: { back: mocks.back, canGoBack: () => mocks.canGoBack },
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
  const { queryClient: qc, trpc } = providers
  const stamps = { createdAt: new Date(), updatedAt: new Date(), userId: null }
  qc.setQueryData(trpc.roaster.list.queryKey(), [
    { id: ROASTER, name: 'Onyx', nameKey: 'onyx', ...stamps },
  ])
  qc.setQueryData(trpc.roastLevel.list.queryKey(), [
    { id: ROAST_LEVEL, name: 'Light', nameKey: 'light', ...stamps },
  ])
  qc.setQueryData(trpc.country.list.queryKey(), [])
  qc.setQueryData(trpc.coffeeProcess.getAll.queryKey(), [])
  return providers
}

const NewCoffee = Route.options.component!

describe('NewCoffee', () => {
  it('submits a create and reports the Coffee once it exists', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(trpcSuccess([])))
    try {
      const { Wrapper } = seeded()
      render(<NewCoffee />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Name/), {
        target: { value: 'Ethiopia Guji' },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roaster' }), {
        target: { value: ROASTER },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roast Level' }), {
        target: { value: ROAST_LEVEL },
      })
      expect(screen.getByRole('group', { name: 'Origin 1' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Remove origin' })).toBeNull()

      expect(mocks.track).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))

      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('coffee.create'),
          ),
        ).toBe(true),
      )
      const [, init] = fetchSpy.mock.calls.find(([url]) =>
        String(url).includes('coffee.create'),
      )!
      const body = String(init?.body ?? '')
      expect(body).toContain('Ethiopia Guji')
      expect(body).toContain(ROASTER)
      await waitFor(() =>
        expect(mocks.track).toHaveBeenCalledWith('coffee_created'),
      )
      expect(mocks.navigate).toHaveBeenCalledWith({ to: '/coffees' })
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it.each([
    { canGoBack: true, returns: 'goes back', expectBack: 1, expectTo: null },
    {
      canGoBack: false,
      returns: 'opens Coffees, with no page behind it,',
      expectBack: 0,
      expectTo: '/coffees',
    },
  ])(
    'after a save opened from the first-brew checklist, $returns',
    async ({ canGoBack, expectBack, expectTo }) => {
      mocks.search = { from: 'setup' }
      mocks.canGoBack = canGoBack
      mocks.navigate.mockClear()
      mocks.back.mockClear()
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(() => Promise.resolve(trpcSuccess([])))
      try {
        const { Wrapper } = seeded()
        render(<NewCoffee />, { wrapper: Wrapper })
        fireEvent.change(screen.getByLabelText(/^Name/), {
          target: { value: 'Ethiopia Guji' },
        })
        fireEvent.change(screen.getByRole('combobox', { name: 'Roaster' }), {
          target: { value: ROASTER },
        })
        fireEvent.change(
          screen.getByRole('combobox', { name: 'Roast Level' }),
          { target: { value: ROAST_LEVEL } },
        )
        fireEvent.click(screen.getByRole('button', { name: 'Add' }))

        await waitFor(() =>
          expect(
            mocks.back.mock.calls.length + mocks.navigate.mock.calls.length,
          ).toBe(1),
        )
        expect(mocks.back).toHaveBeenCalledTimes(expectBack)
        if (expectTo) {
          expect(mocks.navigate).toHaveBeenCalledWith({ to: expectTo })
        }
      } finally {
        mocks.search = {}
        mocks.canGoBack = true
        fetchSpy.mockRestore()
      }
    },
  )

  it('stays put when a save from the checklist settles after the form closed', async () => {
    mocks.search = { from: 'setup' }
    mocks.navigate.mockClear()
    mocks.back.mockClear()
    let finishCreate: (value: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (String(input).includes('coffee.create')) {
          return new Promise((resolve) => {
            finishCreate = resolve
          })
        }
        return Promise.resolve(trpcSuccess([]))
      })
    try {
      const { Wrapper, queryClient } = seeded()
      const view = render(<NewCoffee />, { wrapper: Wrapper })
      fireEvent.change(screen.getByLabelText(/^Name/), {
        target: { value: 'Ethiopia Guji' },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roaster' }), {
        target: { value: ROASTER },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roast Level' }), {
        target: { value: ROAST_LEVEL },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('coffee.create'),
          ),
        ).toBe(true),
      )

      view.unmount()
      finishCreate(trpcSuccess({}))
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(mocks.track).toHaveBeenCalledWith('coffee_created')
      expect(mocks.back).not.toHaveBeenCalled()
      expect(mocks.navigate).not.toHaveBeenCalled()
    } finally {
      mocks.search = {}
      fetchSpy.mockRestore()
    }
  })

  it('disables Add while create is pending', async () => {
    let finishCreate: (value: Response) => void = () => {}
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (String(input).includes('coffee.create')) {
          return new Promise((resolve) => {
            finishCreate = resolve
          })
        }
        return Promise.resolve(trpcSuccess([]))
      })
    try {
      const { Wrapper } = seeded()
      render(<NewCoffee />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Name/), {
        target: { value: 'Ethiopia Guji' },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roaster' }), {
        target: { value: ROASTER },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roast Level' }), {
        target: { value: ROAST_LEVEL },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Add' })).toHaveProperty(
          'disabled',
          true,
        ),
      )
      finishCreate(trpcSuccess([]))
      await waitFor(() =>
        expect(mocks.navigate).toHaveBeenCalledWith({ to: '/coffees' }),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('shows field errors when required fields are empty', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(trpcSuccess([])))
    try {
      const { Wrapper } = seeded()
      render(<NewCoffee />, { wrapper: Wrapper })

      fireEvent.click(screen.getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('Enter a name')).toBeTruthy()
      expect(
        fetchSpy.mock.calls.some(([url]) =>
          String(url).includes('coffee.create'),
        ),
      ).toBe(false)
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('submits a blend with origin countries', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(trpcSuccess([])))
    try {
      const { Wrapper } = seeded()
      render(<NewCoffee />, { wrapper: Wrapper })

      fireEvent.change(screen.getByLabelText(/^Name/), {
        target: { value: 'House Blend' },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roaster' }), {
        target: { value: ROASTER },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Roast Level' }), {
        target: { value: ROAST_LEVEL },
      })
      expect(screen.getByRole('group', { name: 'Origin 1' })).toBeTruthy()
      expect(screen.getByRole('combobox', { name: 'Country' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Add origin' }))
      expect(screen.getByRole('group', { name: 'Origin 2' })).toBeTruthy()
      expect(screen.getAllByRole('combobox', { name: 'Country' })).toHaveLength(
        2,
      )

      fireEvent.click(screen.getByRole('button', { name: (n) => n === 'Add' }))

      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some(([url]) =>
            String(url).includes('coffee.create'),
          ),
        ).toBe(true),
      )
      const [, init] = fetchSpy.mock.calls.find(([url]) =>
        String(url).includes('coffee.create'),
      )!
      const body = String(init?.body ?? '')
      expect(body).toContain('House Blend')
      expect(body).not.toContain('isBlend')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
