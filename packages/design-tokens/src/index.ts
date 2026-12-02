// Web's design tokens (apps/web/src/styles.css) as values React Native takes.
// Colors are the hex of each OKLCH token; tokens.test.ts fails on drift.

export const colors = {
  light: {
    background: '#faf6f1', // warm cream
    foreground: '#3d3d3d', // warm charcoal
    card: '#ffffff',
    cardForeground: '#3d3d3d',
    popover: '#ffffff',
    popoverForeground: '#3d3d3d',
    primary: '#c4703f', // terracotta
    primaryForeground: '#ffffff',
    secondary: '#2d4a3e', // deep forest
    secondaryForeground: '#ffffff',
    muted: '#e8e0d5', // light sand
    mutedForeground: '#6b6560',
    accent: '#e8e0d5',
    accentForeground: '#3d3d3d',
    destructive: '#b7553d', // rust
    destructiveForeground: '#ffffff',
    border: '#e8e0d5',
    input: '#e8e0d5',
    ring: '#c4703f',
    chart1: '#c4703f',
    chart2: '#2d4a3e',
    chart3: '#7d5a44',
    chart4: '#6b7f6b',
    chart5: '#a67b5b',
  },
  // Defined on web but not applied there yet; see #292.
  dark: {
    background: '#1a1816',
    foreground: '#faf6f1',
    card: '#252220',
    cardForeground: '#faf6f1',
    popover: '#252220',
    popoverForeground: '#faf6f1',
    primary: '#d4834f',
    primaryForeground: '#1a1816',
    secondary: '#4a7a68',
    secondaryForeground: '#faf6f1',
    muted: '#302c28',
    mutedForeground: '#a8a29e',
    accent: '#302c28',
    accentForeground: '#faf6f1',
    destructive: '#8c352a',
    destructiveForeground: '#e69783',
    border: '#3d3835',
    input: '#3d3835',
    ring: '#d4834f',
    chart1: '#d4834f',
    chart2: '#4a7a68',
    chart3: '#8b6a4a',
    chart4: '#6b9b7a',
    chart5: '#e89460',
  },
} as const

export type ColorName = keyof typeof colors.light

// --radius is 0.625rem; sm/md/xl are web's calc() offsets from it.
export const radius = { sm: 6, md: 8, lg: 10, xl: 14, full: 9999 } as const

// Tailwind's spacing scale: space(4) is p-4, 16.
export const space = (n: number) => n * 4

// Tailwind's text-* sizes with their default line heights.
export const fontSize = {
  xs: { fontSize: 12, lineHeight: 16 },
  sm: { fontSize: 14, lineHeight: 20 },
  base: { fontSize: 16, lineHeight: 24 },
  lg: { fontSize: 18, lineHeight: 28 },
  xl: { fontSize: 20, lineHeight: 28 },
  '2xl': { fontSize: 24, lineHeight: 32 },
  '3xl': { fontSize: 30, lineHeight: 36 },
} as const
