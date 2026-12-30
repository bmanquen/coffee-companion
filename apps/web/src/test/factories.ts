import type { inferRouterOutputs } from '@trpc/server'
import type { TRPCRouter } from '@coffee-companion/api/trpc/router'

// Fixtures typed against the real tRPC output, so they always match what the
// widgets actually receive. Defaults are sensible; pass overrides per test.
type RouterOutputs = inferRouterOutputs<TRPCRouter>
type RecentShot = RouterOutputs['espressoShot']['getRecent']['items'][number]
type RecentCoffee = RouterOutputs['coffee']['getRecent']['items'][number]
type AeropressBrew = RouterOutputs['aeropressBrew']['getDialedIn'][number]
type PouroverBrew = RouterOutputs['pouroverBrew']['getDialedIn'][number]
type FrenchpressBrew = RouterOutputs['frenchpressBrew']['getDialedIn'][number]
type ColdBrewBrew = RouterOutputs['coldBrewBrew']['getAll'][number]
type CoffeeOption = RouterOutputs['coffee']['getAll'][number]
type MethodOption = RouterOutputs['aeropressMethod']['list'][number]
type PouroverMethodOption = RouterOutputs['pouroverMethod']['list'][number]
type FrenchpressMethodOption = RouterOutputs['frenchpressMethod']['list'][number]
type GrinderOption = RouterOutputs['grinder']['list'][number]
type DeviceOption = RouterOutputs['brewingDevice']['list'][number]

const createdAt = new Date('2026-06-01T08:00:00.000Z')
const updatedAt = new Date('2026-06-15T10:30:00.000Z')

function namedLookup(
  id: string,
  name: string,
): {
  id: string
  userId: string | null
  name: string
  nameKey: string
  createdAt: Date
  updatedAt: Date
} {
  return {
    id,
    userId: null,
    name,
    nameKey: name.toLowerCase(),
    createdAt,
    updatedAt,
  }
}

export function makeRecentShot(
  overrides: Omit<Partial<RecentShot>, 'coffee'> & {
    coffee?: Partial<RecentShot['coffee']>
  } = {},
): RecentShot {
  const { coffee, ...rest } = overrides
  // One id for both, whichever of the two the test set.
  const coffeeId = coffee?.id ?? rest.coffeeId ?? 'c1'
  return {
    id: 's1',
    sealed: false,
    sealedAt: null,
    userId: 'u1',
    grinderId: 'g1',
    brewingDeviceId: 'd1',
    roastDate: null,
    brewedOn: '2026-06-01',
    isDialedIn: false,
    dose: '18',
    yield: '36',
    time: 28,
    grindSetting: '4.5',
    notes: 'tasty',
    createdAt,
    updatedAt,
    coffee: {
      ...makeRecentCoffee(),
      ...coffee,
      id: coffeeId,
      roaster: coffee?.roaster ?? null,
    },
    grinder: {
      id: 'g1',
      userId: 'u1',
      name: 'Niche Zero',
      brand: 'Niche',
      createdAt,
      updatedAt,
    },
    brewingDevice: {
      id: 'd1',
      userId: 'u1',
      name: 'Linea Mini',
      brand: 'La Marzocco',
      typeId: 't1',
      createdAt,
      updatedAt,
      type: namedLookup('t1', 'Espresso'),
    },
    ...rest,
    coffeeId,
  }
}

export function makeRecentCoffee(
  overrides: Partial<RecentCoffee> = {},
): RecentCoffee {
  return {
    id: 'c1',
    userId: 'u1',
    name: 'Ethiopia Guji',
    roasterId: null,
    roastLevelId: null,
    notes: null,
    isActive: false,
    createdAt,
    updatedAt,
    ...overrides,
  }
}

export function makeAeropressBrew(
  overrides: Omit<Partial<AeropressBrew>, 'coffee'> & {
    coffee?: Partial<AeropressBrew['coffee']>
  } = {},
): AeropressBrew {
  const { coffee, ...rest } = overrides
  return {
    id: 'a1',
    sealed: false,
    sealedAt: null,
    userId: 'u1',
    coffeeId: 'c1',
    grinderId: 'g1',
    brewingDeviceId: 'd1',
    methodId: 'm1',
    roastDate: null,
    brewedOn: '2026-06-01',
    isDialedIn: true,
    dose: '15',
    water: '220',
    steepTime: 90,
    grindSetting: '18',
    notes: 'bright and clean',
    createdAt,
    updatedAt,
    coffee: {
      ...makeRecentCoffee({ id: 'c1' }),
      ...coffee,
      roaster: coffee?.roaster ?? null,
    },
    grinder: {
      id: 'g1',
      userId: 'u1',
      name: 'Ode',
      brand: 'Fellow',
      createdAt,
      updatedAt,
    },
    brewingDevice: {
      id: 'd1',
      userId: 'u1',
      name: 'AeroPress Go',
      brand: 'AeroPress',
      typeId: 't1',
      createdAt,
      updatedAt,
      type: namedLookup('t1', 'AeroPress'),
    },
    method: namedLookup('m1', 'Standard'),
    ...rest,
  }
}

export function makePouroverBrew(
  overrides: Omit<Partial<PouroverBrew>, 'coffee'> & {
    coffee?: Partial<PouroverBrew['coffee']>
  } = {},
): PouroverBrew {
  const { coffee, ...rest } = overrides
  return {
    id: 'p1',
    sealed: false,
    sealedAt: null,
    userId: 'u1',
    coffeeId: 'c1',
    grinderId: 'g1',
    brewingDeviceId: 'd1',
    methodId: 'm1',
    roastDate: null,
    brewedOn: '2026-06-01',
    isDialedIn: true,
    dose: '18',
    water: '300',
    brewTime: 165,
    waterTemp: 94,
    grindSetting: '22',
    notes: 'sweet and floral',
    createdAt,
    updatedAt,
    coffee: {
      ...makeRecentCoffee({ id: 'c1' }),
      ...coffee,
      roaster: coffee?.roaster ?? null,
    },
    grinder: {
      id: 'g1',
      userId: 'u1',
      name: 'Ode',
      brand: 'Fellow',
      createdAt,
      updatedAt,
    },
    brewingDevice: {
      id: 'd1',
      userId: 'u1',
      name: 'V60',
      brand: 'Hario',
      typeId: 't3',
      createdAt,
      updatedAt,
      type: namedLookup('t3', 'Pour Over'),
    },
    method: namedLookup('m1', 'Standard'),
    ...rest,
  }
}

export function makeFrenchpressBrew(
  overrides: Omit<Partial<FrenchpressBrew>, 'coffee'> & {
    coffee?: Partial<FrenchpressBrew['coffee']>
  } = {},
): FrenchpressBrew {
  const { coffee, ...rest } = overrides
  return {
    id: 'f1',
    sealed: false,
    sealedAt: null,
    userId: 'u1',
    coffeeId: 'c1',
    grinderId: 'g1',
    brewingDeviceId: 'd1',
    methodId: 'm1',
    roastDate: null,
    brewedOn: '2026-06-01',
    isDialedIn: true,
    dose: '30',
    water: '500',
    steepTime: 240,
    waterTemp: 95,
    grindSetting: '30',
    notes: 'coarse and full-bodied',
    createdAt,
    updatedAt,
    coffee: {
      ...makeRecentCoffee({ id: 'c1' }),
      ...coffee,
      roaster: coffee?.roaster ?? null,
    },
    grinder: {
      id: 'g1',
      userId: 'u1',
      name: 'Ode',
      brand: 'Fellow',
      createdAt,
      updatedAt,
    },
    brewingDevice: {
      id: 'd1',
      userId: 'u1',
      name: 'Chambord',
      brand: 'Bodum',
      typeId: 't4',
      createdAt,
      updatedAt,
      type: namedLookup('t4', 'French Press'),
    },
    method: namedLookup('m1', 'Standard'),
    ...rest,
  }
}

// Cold brew is methodless (ADR-0001), so no method relation. steepTime is
// whole minutes (1080 = 18h) and brewEnvironment is the Counter/Fridge enum.
export function makeColdBrewBrew(
  overrides: Omit<Partial<ColdBrewBrew>, 'coffee'> & {
    coffee?: Partial<ColdBrewBrew['coffee']>
  } = {},
): ColdBrewBrew {
  const { coffee, ...rest } = overrides
  return {
    id: 'cb1',
    sealed: false,
    sealedAt: null,
    userId: 'u1',
    coffeeId: 'c1',
    grinderId: 'g1',
    brewingDeviceId: 'd1',
    roastDate: null,
    brewedOn: '2026-06-01',
    isDialedIn: false,
    dose: '50',
    water: '500',
    steepTime: 1080,
    brewEnvironment: 'Fridge',
    grindSetting: 'coarse',
    notes: 'smooth and sweet',
    createdAt,
    updatedAt,
    coffee: {
      ...makeRecentCoffee({ id: 'c1' }),
      ...coffee,
      roaster: coffee?.roaster ?? null,
    },
    grinder: {
      id: 'g1',
      userId: 'u1',
      name: 'Ode',
      brand: 'Fellow',
      createdAt,
      updatedAt,
    },
    brewingDevice: {
      id: 'd1',
      userId: 'u1',
      name: 'Toddy',
      brand: 'Toddy',
      typeId: 't5',
      createdAt,
      updatedAt,
      type: namedLookup('t5', 'Cold Brew'),
    },
    ...rest,
  }
}

// The following back the SearchSelect option lists that the brew forms load.
export function makeCoffee(overrides: Partial<CoffeeOption> = {}): CoffeeOption {
  return {
    ...makeRecentCoffee(),
    origins: [],
    roaster: null,
    roastLevel: null,
    varieties: [],
    isDialedIn: false,
    ...overrides,
  }
}

export function makeAeropressMethod(
  overrides: Partial<MethodOption> = {},
): MethodOption {
  const name = overrides.name ?? 'Standard'
  return {
    id: 'm1',
    userId: null,
    createdAt,
    updatedAt,
    ...overrides,
    name,
    nameKey: overrides.nameKey ?? name.toLowerCase(),
  }
}

export function makePouroverMethod(
  overrides: Partial<PouroverMethodOption> = {},
): PouroverMethodOption {
  const name = overrides.name ?? 'Standard'
  return {
    id: 'm1',
    userId: null,
    createdAt,
    updatedAt,
    ...overrides,
    name,
    nameKey: overrides.nameKey ?? name.toLowerCase(),
  }
}

export function makeFrenchpressMethod(
  overrides: Partial<FrenchpressMethodOption> = {},
): FrenchpressMethodOption {
  const name = overrides.name ?? 'Standard'
  return {
    id: 'm1',
    userId: null,
    createdAt,
    updatedAt,
    ...overrides,
    name,
    nameKey: overrides.nameKey ?? name.toLowerCase(),
  }
}

export function makeGrinder(
  overrides: Partial<GrinderOption> = {},
): GrinderOption {
  return {
    id: 'g1',
    userId: 'u1',
    name: 'Ode',
    brand: 'Fellow',
    createdAt,
    updatedAt,
    ...overrides,
  }
}

export function makeBrewingDevice(
  overrides: Partial<DeviceOption> = {},
): DeviceOption {
  return {
    id: 'd1',
    userId: 'u1',
    name: 'AeroPress Go',
    brand: 'AeroPress',
    typeId: 't1',
    createdAt,
    updatedAt,
    type: namedLookup('t1', 'AeroPress'),
    ...overrides,
  }
}
