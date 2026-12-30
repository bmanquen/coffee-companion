import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { z } from 'zod'
import { calendarDateSchema } from '../lib/calendar-date'
import {
  NAME_MAX_LENGTH,
  NAME_TOO_LONG,
  NOTES_MAX_LENGTH,
  NOTES_TOO_LONG,
} from '../lib/text-limits'
import {
  aeropressBrews,
  aeropressMethods,
  brewingDeviceTypes,
  brewingDevices,
  coffeeProcesses,
  coffees,
  coldBrewBrews,
  countries,
  espressoShots,
  farms,
  frenchpressBrews,
  frenchpressMethods,
  greenCoffees,
  grinders,
  pouroverBrews,
  pouroverMethods,
  regions,
  roastLevels,
  roasters,
  varieties,
} from './schema'

const optionalNotes = () =>
  z.string().max(NOTES_MAX_LENGTH, NOTES_TOO_LONG).nullable().optional()

// Countries
export const insertCountrySchema = createInsertSchema(countries, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectCountrySchema = createSelectSchema(countries)
export type InsertCountry = z.infer<typeof insertCountrySchema>
export type Country = z.infer<typeof selectCountrySchema>

// Regions
export const insertRegionSchema = createInsertSchema(regions, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectRegionSchema = createSelectSchema(regions)
export type InsertRegion = z.infer<typeof insertRegionSchema>
export type Region = z.infer<typeof selectRegionSchema>

// Roasters
export const insertRoasterSchema = createInsertSchema(roasters, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectRoasterSchema = createSelectSchema(roasters)
export type InsertRoaster = z.infer<typeof insertRoasterSchema>
export type Roaster = z.infer<typeof selectRoasterSchema>

// Roast Levels
export const insertRoastLevelSchema = createInsertSchema(roastLevels, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectRoastLevelSchema = createSelectSchema(roastLevels)
export type InsertRoastLevel = z.infer<typeof insertRoastLevelSchema>
export type RoastLevel = z.infer<typeof selectRoastLevelSchema>

// Farms
export const insertFarmSchema = createInsertSchema(farms, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectFarmSchema = createSelectSchema(farms)
export type InsertFarm = z.infer<typeof insertFarmSchema>
export type Farm = z.infer<typeof selectFarmSchema>

// Coffee Processes
export const insertCoffeeProcessSchema = createInsertSchema(coffeeProcesses, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectCoffeeProcessSchema = createSelectSchema(coffeeProcesses)
export type InsertCoffeeProcess = z.infer<typeof insertCoffeeProcessSchema>
export type CoffeeProcess = z.infer<typeof selectCoffeeProcessSchema>

// Varieties
export const insertVarietySchema = createInsertSchema(varieties, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectVarietySchema = createSelectSchema(varieties)
export type InsertVariety = z.infer<typeof insertVarietySchema>
export type Variety = z.infer<typeof selectVarietySchema>

// Green Coffees
export const insertGreenCoffeeSchema = createInsertSchema(greenCoffees)
export const selectGreenCoffeeSchema = createSelectSchema(greenCoffees)
export type InsertGreenCoffee = z.infer<typeof insertGreenCoffeeSchema>
export type GreenCoffee = z.infer<typeof selectGreenCoffeeSchema>

// Coffees. Roaster and roast level are nullable columns; drizzle-zod keeps
// those optional unless we replace them after the insert schema is built.
export const coffeeOriginInputSchema = z.object({
  countryId: z.uuid(),
  regionId: z.uuid().nullable().optional(),
  processId: z.uuid().nullable().optional(),
})
export const insertCoffeeSchema = createInsertSchema(coffees, {
  name: (schema) =>
    schema.min(1, 'Enter a name').max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
  // Timestamps are server-owned: createdAt ranks an unbrewed Coffee on the
  // Shelf (ADR-0004), so a forged one could hand a fallen Coffee its slot back.
  .omit({ id: true, userId: true, createdAt: true, updatedAt: true })
  .extend({
    roasterId: z.uuid('Select a roaster'),
    roastLevelId: z.uuid('Select a roast level'),
    origins: z.array(coffeeOriginInputSchema).optional(),
    notes: optionalNotes(),
  })
export const selectCoffeeSchema = createSelectSchema(coffees)
export type InsertCoffee = z.infer<typeof insertCoffeeSchema>
export type Coffee = z.infer<typeof selectCoffeeSchema>
export type CoffeeOriginInput = z.infer<typeof coffeeOriginInputSchema>

// Grinders
export const insertGrinderSchema = createInsertSchema(grinders, {
  name: (schema) =>
    schema.min(1, 'Enter a name').max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  brand: (schema) =>
    schema.min(1, 'Enter a brand').max(NAME_MAX_LENGTH, NAME_TOO_LONG),
}).omit({ id: true, userId: true, createdAt: true, updatedAt: true })
export const selectGrinderSchema = createSelectSchema(grinders)
export type InsertGrinder = z.infer<typeof insertGrinderSchema>
export type Grinder = z.infer<typeof selectGrinderSchema>

// Brewing Device Types
export const insertBrewingDeviceTypeSchema = createInsertSchema(
  brewingDeviceTypes,
  {
    name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  },
)
export const selectBrewingDeviceTypeSchema =
  createSelectSchema(brewingDeviceTypes)
export type InsertBrewingDeviceType = z.infer<
  typeof insertBrewingDeviceTypeSchema
>
export type BrewingDeviceType = z.infer<typeof selectBrewingDeviceTypeSchema>

// Brewing Devices
export const insertBrewingDeviceSchema = createInsertSchema(brewingDevices, {
  name: (schema) =>
    schema.min(1, 'Enter a name').max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  brand: (schema) =>
    schema.min(1, 'Enter a brand').max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  typeId: () => z.uuid('Select a type'),
}).omit({ id: true, userId: true, createdAt: true, updatedAt: true })
export const selectBrewingDeviceSchema = createSelectSchema(brewingDevices)
export type InsertBrewingDevice = z.infer<typeof insertBrewingDeviceSchema>
export type BrewingDevice = z.infer<typeof selectBrewingDeviceSchema>

// Accepts an integer or decimal string, e.g. "16", "36.5", "2.5"
const decimalString = () =>
  z.string().superRefine((value, ctx) => {
    if (value.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'Enter a number' })
      return
    }
    if (!/^\d+(\.\d+)?$/.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'Must be a number' })
    }
  })

// Recipe integers (seconds, minutes, °C). Text fields send numeric strings;
// duration inputs and tRPC callers send numbers. Null/blank still fail.
// Durations cannot be negative. Water temperatures stay as permissive as
// before, so a brew already stored with one can still have its notes edited.
// Every one is a 32-bit integer column, so larger values are refused here
// rather than failing the insert.
const RECIPE_INT_MAX = 2_147_483_647
const RECIPE_INT_TOO_LARGE = 'Enter a smaller number'

const requiredInt = ({ allowNegative = false } = {}) =>
  z
    .union([z.number(), z.string(), z.null()])
    .superRefine((value, ctx) => {
      if (value === '' || value == null) {
        ctx.addIssue({ code: 'custom', message: 'Enter a number' })
        return
      }
      if (
        typeof value === 'number' &&
        (!Number.isInteger(value) || (!allowNegative && value < 0))
      ) {
        ctx.addIssue({ code: 'custom', message: 'Must be a whole number' })
        return
      }
      const pattern = allowNegative ? /^-?\d+$/ : /^\d+$/
      if (typeof value === 'string' && !pattern.test(value)) {
        ctx.addIssue({ code: 'custom', message: 'Must be a whole number' })
        return
      }
      const n = Number(value)
      if (n > RECIPE_INT_MAX || n < -RECIPE_INT_MAX - 1) {
        ctx.addIssue({ code: 'custom', message: RECIPE_INT_TOO_LARGE })
      }
    })
    .transform((value) => (typeof value === 'string' ? Number(value) : value))

const requiredGrindSetting = () =>
  z.string().min(1, 'Enter a grind setting').max(NAME_MAX_LENGTH, NAME_TOO_LONG)

const roastDate = () => calendarDateSchema.nullable().optional()

export const brewDayInput = { brewedOn: calendarDateSchema.optional() }

export function uuidInput(message?: string) {
  return (message === undefined ? z.uuid() : z.uuid(message)).transform((id) =>
    id.toLowerCase(),
  )
}

export const recentBrewsInput = z.object({
  limit: z.number().min(1).max(50),
  offset: z.number().min(0),
  coffeeId: uuidInput().optional(),
  dialedIn: z.boolean().optional(),
})

// Espresso Shots
export const insertEspressoShotSchema = createInsertSchema(espressoShots, {
  coffeeId: () => uuidInput('Select a coffee'),
  grinderId: () => uuidInput('Select a grinder'),
  brewingDeviceId: () => uuidInput('Select a brewing device'),
})
  // Timestamps are server-owned: createdAt is the shot list's sort key, and
  // sealedAt decides whether a shot's settings are readable.
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    sealedAt: true,
    brewedOn: true,
  })
  .extend({
    dose: decimalString(),
    yield: decimalString(),
    time: requiredInt(),
    grindSetting: requiredGrindSetting(),
    notes: optionalNotes(),
    roastDate: roastDate(),
  })
export const selectEspressoShotSchema = createSelectSchema(espressoShots, {
  roastDate: calendarDateSchema.nullable(),
})
export type InsertEspressoShot = z.infer<typeof insertEspressoShotSchema>
export type EspressoShot = z.infer<typeof selectEspressoShotSchema>

// AeroPress Methods (system-defaults + user lookup, like brewing device types)
export const insertAeropressMethodSchema = createInsertSchema(
  aeropressMethods,
  {
    name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  },
)
export const selectAeropressMethodSchema = createSelectSchema(aeropressMethods)
export type InsertAeropressMethod = z.infer<typeof insertAeropressMethodSchema>
export type AeropressMethod = z.infer<typeof selectAeropressMethodSchema>

// AeroPress Brews. Weights (dose/water) are decimal strings like espresso
// dose/yield; steep time is whole seconds.
export const insertAeropressBrewSchema = createInsertSchema(aeropressBrews, {
  coffeeId: () => z.uuid('Select a coffee'),
  grinderId: () => z.uuid('Select a grinder'),
  brewingDeviceId: () => z.uuid('Select a brewing device'),
  methodId: () => z.uuid('Select a method'),
})
  // Timestamps are server-owned, as for espresso shots.
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    sealedAt: true,
    brewedOn: true,
  })
  .extend({
    dose: decimalString(),
    water: decimalString(),
    steepTime: requiredInt(),
    grindSetting: requiredGrindSetting(),
    notes: optionalNotes(),
    roastDate: roastDate(),
  })
export const selectAeropressBrewSchema = createSelectSchema(aeropressBrews, {
  roastDate: calendarDateSchema.nullable(),
})
export type InsertAeropressBrew = z.infer<typeof insertAeropressBrewSchema>
export type AeropressBrew = z.infer<typeof selectAeropressBrewSchema>

// Pour Over Methods (system-defaults + user lookup, like aeropress methods)
export const insertPouroverMethodSchema = createInsertSchema(pouroverMethods, {
  name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
})
export const selectPouroverMethodSchema = createSelectSchema(pouroverMethods)
export type InsertPouroverMethod = z.infer<typeof insertPouroverMethodSchema>
export type PouroverMethod = z.infer<typeof selectPouroverMethodSchema>

// Pour Over Brews. Weights (dose/water) are decimal strings like aeropress;
// brew time is whole seconds and water temp is whole degrees Celsius.
export const insertPouroverBrewSchema = createInsertSchema(pouroverBrews, {
  coffeeId: () => z.uuid('Select a coffee'),
  grinderId: () => z.uuid('Select a grinder'),
  brewingDeviceId: () => z.uuid('Select a brewing device'),
  methodId: () => z.uuid('Select a method'),
})
  // Timestamps are server-owned, as for espresso shots.
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    sealedAt: true,
    brewedOn: true,
  })
  .extend({
    dose: decimalString(),
    water: decimalString(),
    brewTime: requiredInt(),
    waterTemp: requiredInt({ allowNegative: true }),
    grindSetting: requiredGrindSetting(),
    notes: optionalNotes(),
    roastDate: roastDate(),
  })
export const selectPouroverBrewSchema = createSelectSchema(pouroverBrews, {
  roastDate: calendarDateSchema.nullable(),
})
export type InsertPouroverBrew = z.infer<typeof insertPouroverBrewSchema>
export type PouroverBrew = z.infer<typeof selectPouroverBrewSchema>

// French Press Methods (system-defaults + user lookup, like pourover methods)
export const insertFrenchpressMethodSchema = createInsertSchema(
  frenchpressMethods,
  {
    name: (schema) => schema.min(1).max(NAME_MAX_LENGTH, NAME_TOO_LONG),
  },
)
export const selectFrenchpressMethodSchema =
  createSelectSchema(frenchpressMethods)
export type InsertFrenchpressMethod = z.infer<
  typeof insertFrenchpressMethodSchema
>
export type FrenchpressMethod = z.infer<typeof selectFrenchpressMethodSchema>

// French Press Brews. Weights (dose/water) are decimal strings like pourover;
// steep time is whole seconds and water temp is whole degrees Celsius.
export const insertFrenchpressBrewSchema = createInsertSchema(
  frenchpressBrews,
  {
    coffeeId: () => z.uuid('Select a coffee'),
    grinderId: () => z.uuid('Select a grinder'),
    brewingDeviceId: () => z.uuid('Select a brewing device'),
    methodId: () => z.uuid('Select a method'),
  },
)
  // Timestamps are server-owned, as for espresso shots.
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    sealedAt: true,
    brewedOn: true,
  })
  .extend({
    dose: decimalString(),
    water: decimalString(),
    steepTime: requiredInt(),
    waterTemp: requiredInt({ allowNegative: true }),
    grindSetting: requiredGrindSetting(),
    notes: optionalNotes(),
    roastDate: roastDate(),
  })
export const selectFrenchpressBrewSchema = createSelectSchema(
  frenchpressBrews,
  {
    roastDate: calendarDateSchema.nullable(),
  },
)
export type InsertFrenchpressBrew = z.infer<typeof insertFrenchpressBrewSchema>
export type FrenchpressBrew = z.infer<typeof selectFrenchpressBrewSchema>

// Cold Brew Brews. Methodless (no methodId) per ADR-0001. Weights (dose/water)
// are decimal strings like the other immersion methods; steepTime is whole
// MINUTES (not seconds); brewEnvironment is the Counter/Fridge enum (mapped
// automatically from the pgEnum column).
export const insertColdBrewBrewSchema = createInsertSchema(coldBrewBrews, {
  coffeeId: () => z.uuid('Select a coffee'),
  grinderId: () => z.uuid('Select a grinder'),
  brewingDeviceId: () => z.uuid('Select a brewing device'),
})
  // Timestamps are server-owned, as for espresso shots.
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    sealedAt: true,
    brewedOn: true,
  })
  .extend({
    dose: decimalString(),
    water: decimalString(),
    steepTime: requiredInt(),
    brewEnvironment: z.enum(['Counter', 'Fridge'], {
      error: 'Select Counter or Fridge',
    }),
    grindSetting: requiredGrindSetting(),
    notes: optionalNotes(),
    roastDate: roastDate(),
  })
export const selectColdBrewBrewSchema = createSelectSchema(coldBrewBrews, {
  roastDate: calendarDateSchema.nullable(),
})
export type InsertColdBrewBrew = z.infer<typeof insertColdBrewBrewSchema>
export type ColdBrewBrew = z.infer<typeof selectColdBrewBrewSchema>
