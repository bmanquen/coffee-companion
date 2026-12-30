import { insertEspressoShotSchema } from '@coffee-companion/api/db/zod'
import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { useAppForm } from '@/hooks/form'
import type { ReactNode } from 'react'

// Mock the cmdk command primitives with plain elements so we can unit-test
// SearchSelect's own logic (open/select/add) without cmdk's browser-only
// internals (ResizeObserver etc.). The real cmdk integration is covered by e2e.
vi.mock('@/components/ui/command', () => ({
  Command: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CommandList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CommandGroup: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  CommandEmpty: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  CommandSeparator: () => <hr />,
  CommandInput: ({
    value,
    onValueChange,
    placeholder,
    maxLength,
  }: {
    value: string
    onValueChange: (value: string) => void
    placeholder?: string
    maxLength?: number
  }) => (
    <input
      placeholder={placeholder}
      maxLength={maxLength}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    />
  ),
  CommandItem: ({
    children,
    onSelect,
  }: {
    children: ReactNode
    onSelect?: () => void
  }) => (
    <div role="option" onClick={() => onSelect?.()}>
      {children}
    </div>
  ),
}))

const options = [
  { value: 'onyx', label: 'Onyx Coffee Lab' },
  { value: 'sey', label: 'Sey' },
]

function Harness({
  value,
  onAddItem,
  triggerClassName,
}: {
  value?: string
  onAddItem?: (
    value: string,
  ) =>
    | { value: string; label: string }
    | null
    | Promise<{ value: string; label: string } | null>
  triggerClassName?: string
}) {
  const form = useAppForm({ defaultValues: { roasterId: value ?? '' } })
  return (
    <form.AppField name="roasterId">
      {(field) => (
        <field.SearchSelect
          label="Roaster"
          options={options}
          onAddItem={onAddItem}
          triggerClassName={triggerClassName}
        />
      )}
    </form.AppField>
  )
}

const noProcess: { processId: string | null } = { processId: null }

describe('SearchSelect', () => {
  it('shows the placeholder when nothing is selected', () => {
    render(<Harness />)
    expect(screen.getByText('Select Roaster')).toBeTruthy()
  })

  it('shows the selected option label', () => {
    render(<Harness value="onyx" />)
    expect(screen.getByText('Onyx Coffee Lab')).toBeTruthy()
  })

  it('opens the dropdown and selects an option', async () => {
    render(<Harness />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.click(screen.getByText('Sey'))
    })
    expect(screen.getByText('Sey')).toBeTruthy()
    expect(screen.queryByText('Select Roaster')).toBeNull()
  })

  it('adds a new option via onAddItem', async () => {
    const onAddItem = vi.fn((value: string) => ({ value: 'new', label: value }))
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(onAddItem).toHaveBeenCalledWith('Heart')
  })

  it('stops a typed name at the saved length', async () => {
    render(<Harness onAddItem={vi.fn()} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })

    expect(screen.getByPlaceholderText('Search...')).toHaveProperty(
      'maxLength',
      NAME_MAX_LENGTH,
    )
  })

  it('keeps the popover open and names a CONFLICT inside it', async () => {
    const onAddItem = vi.fn(async () => {
      throw Object.assign(
        new Error(
          'You already have one called Kaffa Lab. Pick it there, or give this one a different name.',
        ),
        { data: { code: 'CONFLICT' } },
      )
    })
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'kaffa lab' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(
      screen.getByRole('alert').textContent,
    ).toBe(
      'You already have one called Kaffa Lab. Pick it there, or give this one a different name.',
    )
    expect(screen.getByPlaceholderText('Search...')).toHaveProperty(
      'value',
      'kaffa lab',
    )
    expect(screen.getByText('Select Roaster')).toBeTruthy()
  })

  it('hides a raw failure from the picker', async () => {
    const onAddItem = vi.fn(async () => {
      throw Object.assign(new Error('Failed query: INSERT INTO roasters'), {
        data: { code: 'INTERNAL_SERVER_ERROR' },
      })
    })
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(screen.getByRole('alert').textContent).toBe(
      'Something went wrong. Try again.',
    )
  })

  it('clears the add alert when the typed text changes', async () => {
    const onAddItem = vi.fn(async () => {
      throw Object.assign(new Error('You already have one called Heart.'), {
        data: { code: 'CONFLICT' },
      })
    })
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(screen.getByRole('alert')).toBeTruthy()
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Hearts' },
      })
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ignores a late add failure after the search changes', async () => {
    let rejectAdd!: (error: unknown) => void
    const onAddItem = vi.fn(
      () =>
        new Promise<{ value: string; label: string }>((_, reject) => {
          rejectAdd = reject
        }),
    )
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Hearts' },
      })
    })
    await act(async () => {
      rejectAdd(
        Object.assign(new Error('You already have one called Heart.'), {
          data: { code: 'CONFLICT' },
        }),
      )
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ignores a late add success after the search changes', async () => {
    let resolveAdd!: (option: { value: string; label: string }) => void
    const onAddItem = vi.fn(
      () =>
        new Promise<{ value: string; label: string }>((resolve) => {
          resolveAdd = resolve
        }),
    )
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Hearts' },
      })
    })
    await act(async () => {
      resolveAdd({ value: 'heart', label: 'Heart' })
    })
    expect(screen.getByText('Select Roaster')).toBeTruthy()
  })

  it('clears the add alert when an option is picked', async () => {
    const onAddItem = vi.fn(async () => {
      throw Object.assign(new Error('You already have one called Heart.'), {
        data: { code: 'CONFLICT' },
      })
    })
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(screen.getByRole('alert')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: 'Sey' }))
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('clears the add alert when the popover closes', async () => {
    const onAddItem = vi.fn(async () => {
      throw Object.assign(new Error('You already have one called Heart.'), {
        data: { code: 'CONFLICT' },
      })
    })
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(screen.getByRole('alert')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not select when onAddItem returns null', async () => {
    const onAddItem = vi.fn(async () => null)
    render(<Harness onAddItem={onAddItem} />)
    await act(async () => {
      fireEvent.click(screen.getByText('Select Roaster'))
    })
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Heart' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    })
    expect(onAddItem).toHaveBeenCalledWith('Heart')
    expect(screen.getByText('Select Roaster')).toBeTruthy()
  })

  it('shows a validation error on submit without the field being touched', async () => {
    function SubmitHarness() {
      const form = useAppForm({
        defaultValues: { roasterId: '' },
        validators: {
          onChange: z.object({
            roasterId: z.string().uuid('Select a roaster'),
          }),
        },
      })
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            form.handleSubmit()
          }}
        >
          <form.AppField name="roasterId">
            {(field) => (
              <field.SearchSelect label="Roaster" options={options} />
            )}
          </form.AppField>
          <button type="submit">Add</button>
        </form>
      )
    }

    render(<SubmitHarness />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    })
    const trigger = screen.getByRole('button', { name: 'Roaster' })
    expect(screen.getByText('Select a roaster')).toBeTruthy()
    expect(trigger.getAttribute('aria-invalid')).toBe('true')
    expect(trigger.getAttribute('aria-describedby')).toBe('roasterId-error')
  })

  it('marks a required select from the form schema', () => {
    function SchemaHarness() {
      const form = useAppForm({
        defaultValues: {
          coffeeId: '',
          grinderId: '',
          brewingDeviceId: '',
        },
        validators: { onChange: insertEspressoShotSchema },
      })
      return (
        <form.AppField name="coffeeId">
          {(field) => <field.SearchSelect label="Coffee" options={options} />}
        </form.AppField>
      )
    }

    render(<SchemaHarness />)
    expect(
      screen
        .getByRole('button', { name: 'Coffee' })
        .getAttribute('aria-required'),
    ).toBe('true')
    expect(screen.getByText('*').getAttribute('aria-hidden')).toBe('true')
  })

  it('paints the trigger with triggerClassName over the transparent default', () => {
    render(<Harness triggerClassName="bg-card" />)
    expect(screen.getByRole('button', { name: 'Roaster' }).className).toContain(
      'bg-card',
    )
    expect(
      screen.getByRole('button', { name: 'Roaster' }).className,
    ).not.toContain('bg-transparent')
  })

  it('leaves an optional select unmarked', () => {
    function OptionalHarness() {
      const schema = z.object({ processId: z.string().nullable() })
      const form = useAppForm({
        defaultValues: noProcess,
        validators: { onChange: schema },
      })
      return (
        <form.AppField name="processId">
          {(field) => <field.SearchSelect label="Process" options={options} />}
        </form.AppField>
      )
    }

    render(<OptionalHarness />)
    expect(
      screen
        .getByRole('button', { name: 'Process' })
        .getAttribute('aria-required'),
    ).toBeNull()
    expect(screen.queryByText('*')).toBeNull()
  })
})
