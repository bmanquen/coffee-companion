export function formatOriginNames(
  origins: Array<{
    country?: { name: string } | null
    region?: { name: string } | null
    process?: { name: string } | null
  }>,
  key: 'country' | 'region' | 'process',
) {
  return origins
    .map((origin) => origin[key]?.name)
    .filter(Boolean)
    .join(', ')
}
