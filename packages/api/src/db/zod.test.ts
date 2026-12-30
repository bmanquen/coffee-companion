import { describe, expect, it } from 'vitest'
import {
  insertBrewingDeviceSchema,
  insertCoffeeSchema,
  insertColdBrewBrewSchema,
  insertEspressoShotSchema,
  insertGrinderSchema,
  insertPouroverBrewSchema,
} from './zod'

const uuid = '00000000-0000-4000-8000-000000000000'

describe('insertEspressoShotSchema', () => {
  const valid = {
    coffeeId: uuid,
    grinderId: uuid,
    brewingDeviceId: uuid,
    dose: '18',
    yield: '36.5',
    time: 30,
    grindSetting: '1.5',
  }

  it('accepts integer and decimal dose/yield strings', () => {
    expect(insertEspressoShotSchema.safeParse(valid).success).toBe(true)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, dose: '2.5', yield: '5' })
        .success,
    ).toBe(true)
  })

  it('accepts a numeric string for time', () => {
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, time: '28' }).success,
    ).toBe(true)
  })

  it('rejects a negative time and accepts zero', () => {
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, time: -10 }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, time: '-10' }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, time: 0 }).success,
    ).toBe(true)
  })

  it('refuses a time too large for its 32-bit column', () => {
    const parse = (time: number | string) =>
      insertEspressoShotSchema.safeParse({ ...valid, time })
    expect(parse(2147483647).success).toBe(true)
    expect(parse('2147483647').success).toBe(true)
    for (const time of [2147483648, '2147483648']) {
      const result = parse(time)
      expect(result.success).toBe(false)
      expect(result.error?.issues[0]?.message).toBe('Enter a smaller number')
    }
  })

  it('keeps roast date as a YYYY-MM-DD string', () => {
    const parsed = insertEspressoShotSchema.parse({
      ...valid,
      roastDate: '2026-05-01',
    })
    expect(parsed.roastDate).toBe('2026-05-01')
    expect(typeof parsed.roastDate).toBe('string')
  })

  it('does not coerce a Date or timestamp into roast date', () => {
    expect(
      insertEspressoShotSchema.safeParse({
        ...valid,
        roastDate: new Date('2026-05-01T00:00:00.000Z'),
      }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({
        ...valid,
        roastDate: '2026-05-01T00:00:00.000Z',
      }).success,
    ).toBe(false)
  })

  it('rejects null/omitted recipe fields, but not roast date or notes', () => {
    expect(
      insertEspressoShotSchema.safeParse({
        ...valid,
        dose: null,
        yield: undefined,
      }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, time: null }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, grindSetting: '' })
        .success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({
        ...valid,
        roastDate: null,
        notes: null,
      }).success,
    ).toBe(true)
  })

  it('names empty recipe fields', () => {
    const parsed = insertEspressoShotSchema.safeParse({
      ...valid,
      coffeeId: '',
      dose: '',
      grindSetting: '',
      time: '',
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    const messages = parsed.error.issues.map((issue) => issue.message)
    expect(messages).toContain('Select a coffee')
    expect(messages).toContain('Enter a grind setting')
    expect(messages.filter((message) => message === 'Enter a number')).toEqual([
      'Enter a number',
      'Enter a number',
    ])
    expect(messages).not.toContain('Must be a number')
  })

  it('names a null integer field', () => {
    const parsed = insertEspressoShotSchema.safeParse({ ...valid, time: null })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues.map((issue) => issue.message)).toEqual([
      'Enter a number',
    ])
  })

  it('uses one message for an invalid dose', () => {
    const parsed = insertEspressoShotSchema.safeParse({ ...valid, dose: 'abc' })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues.map((issue) => issue.message)).toEqual([
      'Must be a number',
    ])
  })

  it('rejects non-numeric dose strings', () => {
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, dose: 'abc' }).success,
    ).toBe(false)
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, dose: '' }).success,
    ).toBe(false)
  })

  it('rejects non-uuid relation ids', () => {
    expect(
      insertEspressoShotSchema.safeParse({ ...valid, coffeeId: 'not-a-uuid' })
        .success,
    ).toBe(false)
  })

  it('lowercases relation ids', () => {
    const mixed = 'ABCDEFAB-CDEF-4000-8000-0000000000AA'
    const parsed = insertEspressoShotSchema.parse({
      ...valid,
      coffeeId: mixed,
      grinderId: mixed,
      brewingDeviceId: mixed,
    })
    expect(parsed.coffeeId).toBe(mixed.toLowerCase())
    expect(parsed.grinderId).toBe(mixed.toLowerCase())
    expect(parsed.brewingDeviceId).toBe(mixed.toLowerCase())
  })
})

describe('insertCoffeeSchema', () => {
  it('names empty required fields', () => {
    const parsed = insertCoffeeSchema.safeParse({
      name: '',
      roasterId: '',
      roastLevelId: '',
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    const messages = parsed.error.issues.map((issue) => issue.message)
    expect(messages).toContain('Enter a name')
    expect(messages).toContain('Select a roaster')
    expect(messages).toContain('Select a roast level')
  })

  it('requires name, roaster, and roast level', () => {
    expect(
      insertCoffeeSchema.safeParse({
        name: 'Ethiopia Guji',
        roasterId: uuid,
        roastLevelId: uuid,
      }).success,
    ).toBe(true)
    expect(
      insertCoffeeSchema.safeParse({ name: 'Ethiopia Guji' }).success,
    ).toBe(false)
    expect(
      insertCoffeeSchema.safeParse({
        name: 'Ethiopia Guji',
        roasterId: uuid,
      }).success,
    ).toBe(false)
    expect(
      insertCoffeeSchema.safeParse({
        name: '',
        roasterId: uuid,
        roastLevelId: uuid,
      }).success,
    ).toBe(false)
  })

  it('accepts multiple origin countries', () => {
    expect(
      insertCoffeeSchema.safeParse({
        name: 'House Blend',
        roasterId: uuid,
        roastLevelId: uuid,
        origins: [
          { countryId: uuid, regionId: uuid },
          { countryId: '00000000-0000-4000-8000-000000000001' },
        ],
      }).success,
    ).toBe(true)
  })

  it('accepts a process on each origin and ignores a bag-level process', () => {
    const parsed = insertCoffeeSchema.safeParse({
      name: 'House Blend',
      roasterId: uuid,
      roastLevelId: uuid,
      processId: uuid,
      origins: [
        { countryId: uuid, processId: uuid },
        {
          countryId: '00000000-0000-4000-8000-000000000001',
          processId: '00000000-0000-4000-8000-000000000002',
        },
      ],
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data).not.toHaveProperty('processId')
    expect(parsed.data.origins).toEqual([
      expect.objectContaining({ countryId: uuid, processId: uuid }),
      expect.objectContaining({
        countryId: '00000000-0000-4000-8000-000000000001',
        processId: '00000000-0000-4000-8000-000000000002',
      }),
    ])
  })
})

describe('insertPouroverBrewSchema', () => {
  const valid = {
    coffeeId: uuid,
    grinderId: uuid,
    brewingDeviceId: uuid,
    methodId: uuid,
    dose: '18',
    water: '300',
    brewTime: 165,
    waterTemp: 94,
    grindSetting: '22',
  }

  it('requires the recipe and leaves roast date and notes optional', () => {
    expect(insertPouroverBrewSchema.safeParse(valid).success).toBe(true)
    expect(
      insertPouroverBrewSchema.safeParse({
        ...valid,
        roastDate: null,
        notes: undefined,
      }).success,
    ).toBe(true)
    expect(
      insertPouroverBrewSchema.parse({ ...valid, roastDate: '2026-05-01' })
        .roastDate,
    ).toBe('2026-05-01')
    expect(
      insertPouroverBrewSchema.safeParse({ ...valid, brewTime: null }).success,
    ).toBe(false)
  })

  it('keeps accepting a stored negative water temperature but not a negative brew time', () => {
    for (const waterTemp of [-4, '-4']) {
      expect(
        insertPouroverBrewSchema.parse({ ...valid, waterTemp }).waterTemp,
      ).toBe(-4)
    }
    for (const brewTime of [-1, '-1']) {
      expect(
        insertPouroverBrewSchema.safeParse({ ...valid, brewTime }).success,
      ).toBe(false)
    }
    // Still within the 32-bit column.
    expect(
      insertPouroverBrewSchema.safeParse({ ...valid, waterTemp: -2147483648 })
        .success,
    ).toBe(true)
    expect(
      insertPouroverBrewSchema.safeParse({ ...valid, waterTemp: '-2147483649' })
        .success,
    ).toBe(false)
  })
})

describe('insertColdBrewBrewSchema', () => {
  const valid = {
    coffeeId: uuid,
    grinderId: uuid,
    brewingDeviceId: uuid,
    dose: '50',
    water: '500',
    steepTime: 1080,
    brewEnvironment: 'Fridge',
    grindSetting: 'coarse',
  }

  it('requires brew environment', () => {
    expect(insertColdBrewBrewSchema.safeParse(valid).success).toBe(true)
    expect(
      insertColdBrewBrewSchema.safeParse({
        ...valid,
        brewEnvironment: null,
      }).success,
    ).toBe(false)
  })

  it('names an empty brew environment', () => {
    const parsed = insertColdBrewBrewSchema.safeParse({
      ...valid,
      brewEnvironment: null,
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues.map((issue) => issue.message)).toContain(
      'Select Counter or Fridge',
    )
  })
})

describe('insertGrinderSchema', () => {
  it('requires non-empty name and brand', () => {
    expect(
      insertGrinderSchema.safeParse({ name: 'Niche Zero', brand: 'Niche' })
        .success,
    ).toBe(true)
    expect(
      insertGrinderSchema.safeParse({ name: '', brand: 'Niche' }).success,
    ).toBe(false)
    expect(
      insertGrinderSchema.safeParse({ name: 'Niche Zero', brand: '' }).success,
    ).toBe(false)
  })
})

describe('insertBrewingDeviceSchema', () => {
  it('requires a uuid typeId and non-empty name/brand', () => {
    expect(
      insertBrewingDeviceSchema.safeParse({
        name: 'Linea Mini',
        brand: 'La Marzocco',
        typeId: uuid,
      }).success,
    ).toBe(true)
    expect(
      insertBrewingDeviceSchema.safeParse({
        name: 'Linea Mini',
        brand: 'La Marzocco',
        typeId: 'not-a-uuid',
      }).success,
    ).toBe(false)
  })
})

describe('roast dates and text limits', () => {
  const brew = {
    coffeeId: uuid,
    grinderId: uuid,
    brewingDeviceId: uuid,
    methodId: uuid,
    dose: '18',
    water: '300',
    brewTime: 165,
    waterTemp: 94,
    grindSetting: '22',
  }
  const shot = {
    coffeeId: uuid,
    grinderId: uuid,
    brewingDeviceId: uuid,
    dose: '18',
    yield: '36',
    time: 30,
    grindSetting: '12',
  }
  const daysFromNow = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  const messages = (result: {
    error?: { issues: Array<{ message: string }> }
  }) => result.error?.issues.map((issue) => issue.message) ?? []

  it('refuses a roast date after the day the brew is logged', () => {
    const later = daysFromNow(2)
    expect(
      messages(
        insertPouroverBrewSchema.safeParse({ ...brew, roastDate: later }),
      ),
    ).toEqual(["Roast date can't be after the brew date"])
    expect(
      messages(
        insertEspressoShotSchema.safeParse({ ...shot, roastDate: later }),
      ),
    ).toEqual(["Roast date can't be after the brew date"])
    expect(
      insertPouroverBrewSchema.safeParse({
        ...brew,
        roastDate: daysFromNow(-1),
      }).success,
    ).toBe(true)
  })

  it('caps grind settings at 120 characters and notes at 2,000', () => {
    expect(
      insertPouroverBrewSchema.safeParse({
        ...brew,
        grindSetting: 'g'.repeat(120),
        notes: 'n'.repeat(2000),
      }).success,
    ).toBe(true)
    expect(
      messages(
        insertPouroverBrewSchema.safeParse({
          ...brew,
          grindSetting: 'g'.repeat(121),
        }),
      ),
    ).toEqual(['Use 120 characters or fewer'])
    expect(
      messages(
        insertEspressoShotSchema.safeParse({
          ...shot,
          notes: 'n'.repeat(2001),
        }),
      ),
    ).toEqual(['Use 2,000 characters or fewer'])
  })

  it('caps coffee, grinder and device names and brands at 120 characters', () => {
    const long = 'x'.repeat(121)
    expect(
      messages(
        insertCoffeeSchema.safeParse({
          name: long,
          roasterId: uuid,
          roastLevelId: uuid,
        }),
      ),
    ).toEqual(['Use 120 characters or fewer'])
    expect(
      messages(insertGrinderSchema.safeParse({ name: long, brand: long })),
    ).toEqual(['Use 120 characters or fewer', 'Use 120 characters or fewer'])
    expect(
      messages(
        insertBrewingDeviceSchema.safeParse({
          name: 'x'.repeat(120),
          brand: long,
          typeId: uuid,
        }),
      ),
    ).toEqual(['Use 120 characters or fewer'])
  })
})
