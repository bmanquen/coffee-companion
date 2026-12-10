import { formatBrewRatio } from './format-brew-ratio'

// Free-text search: does any value contain the query, ignoring case? Search is
// the same on every Plan. Sealed Brews arrive with their settings already
// blanked, so a search can only match what the reader is allowed to see.
export function matchesSearch(
  query: string,
  values: ReadonlyArray<string | number | null | undefined>,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return values.some((v) => v != null && String(v).toLowerCase().includes(q))
}

export type SearchableCoffee = {
  name: string
  notes: string | null
  roaster: { name: string } | null
  roastLevel: { name: string } | null
  origins: ReadonlyArray<{
    country: { name: string } | null
    region: { name: string } | null
    process: { name: string } | null
  }>
  // Nullable only in type: coffee.getAll's variety relation is not marked
  // required, though its foreign key never leaves it empty.
  varieties: ReadonlyArray<{ name: string } | null>
}

// The Coffees list, on web and mobile. Only the Coffee's own fields: a
// Coffee is never Sealed, and its Brews are not searched here.
export function coffeeMatchesSearch(
  query: string,
  coffee: SearchableCoffee,
): boolean {
  return matchesSearch(query, [
    coffee.name,
    coffee.roaster?.name,
    coffee.roastLevel?.name,
    coffee.notes,
    ...coffee.varieties.map((v) => v?.name),
    ...coffee.origins.flatMap((o) => [
      o.country?.name,
      o.region?.name,
      o.process?.name,
    ]),
  ])
}

export type SearchableBrew = {
  coffee: { name: string }
  method?: { name: string } | null
  grindSetting: string | null
  dose: string | null
  water: string | null
  notes: string | null
  grinder: { name: string } | null
  brewingDevice: { name: string } | null
}

export function brewMatchesSearch(
  query: string,
  brew: SearchableBrew,
  time: number | null,
  formatTime: (time: number) => string,
): boolean {
  return matchesSearch(query, [
    brew.coffee.name,
    brew.method?.name,
    brew.grindSetting,
    brew.dose,
    brew.water,
    formatBrewRatio(brew.dose, brew.water),
    time,
    time == null ? null : formatTime(time),
    brew.notes,
    brew.grinder?.name,
    brew.brewingDevice?.name,
  ])
}
