type CoffeeWithRoaster = {
  name: string
  roaster?: { name: string | null } | null
}

export function coffeeRoaster(coffee: CoffeeWithRoaster): string | undefined {
  return coffee.roaster?.name?.trim() || undefined
}

export function coffeeOptionLabel(coffee: CoffeeWithRoaster): string {
  const roaster = coffeeRoaster(coffee)
  return roaster ? `${coffee.name} · ${roaster}` : coffee.name
}
