import { afterEach, describe, expect, it, vi } from 'vitest'
import { roastDateNotAfter } from './roast-date'

describe('roastDateNotAfter', () => {
  afterEach(() => vi.useRealTimers())

  it('accepts the new day on a create form left open past midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 4, 2, 23, 59) })
    const { onChange } = roastDateNotAfter()
    vi.setSystemTime(new Date(2026, 4, 3, 0, 1))

    expect(onChange({ value: '2026-05-03' })).toBeUndefined()
    expect(onChange({ value: '2026-05-04' })).toBe(
      "Roast date can't be after the brew date",
    )
  })

  it('keeps a fixed brew day on edit', () => {
    const { onChange } = roastDateNotAfter(new Date(2026, 4, 2, 18))

    expect(onChange({ value: '2026-05-02' })).toBeUndefined()
    expect(onChange({ value: '2026-05-03' })).toBe(
      "Roast date can't be after the brew date",
    )
  })
})
