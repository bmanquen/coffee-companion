import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { oklchToHex } from './oklch'
import { colors, radius } from './index'

const css = readFileSync(
  new URL('../../../apps/web/src/styles.css', import.meta.url),
  'utf8',
)

function block(selector: string) {
  const start = css.indexOf(`${selector} {`)
  expect(start, `${selector} block in styles.css`).toBeGreaterThanOrEqual(0)
  return css.slice(start, css.indexOf('}', start))
}

function cssVar(selector: string, name: string) {
  const match = block(selector).match(new RegExp(`--${name}:\\s*([^;]+);`))
  expect(match, `--${name} in ${selector}`).not.toBeNull()
  return match![1].trim()
}

function kebab(name: string) {
  return name.replace(/[A-Z0-9]/g, (ch) => `-${ch.toLowerCase()}`)
}

describe('oklchToHex', () => {
  it('converts reference colors', () => {
    expect(oklchToHex(1, 0, 0)).toBe('#ffffff')
    expect(oklchToHex(0, 0, 0)).toBe('#000000')
    // CSS Color 4's OKLCH for sRGB red.
    expect(oklchToHex(0.62796, 0.25768, 29.2339)).toBe('#ff0000')
  })
})

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
] as const)('%s colors match web styles.css', (scheme, selector) => {
  it.each(Object.entries(colors[scheme]))('%s', (name, hex) => {
    const value = cssVar(selector, kebab(name))
    const parts = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)
    expect(parts, `--${kebab(name)}: ${value}`).not.toBeNull()
    const [, l, c, h] = parts!.map(Number)
    expect(hex).toBe(oklchToHex(l, c, h))
  })
})

describe('radius matches web styles.css', () => {
  it('lg is --radius', () => {
    expect(cssVar(':root', 'radius')).toBe('0.625rem')
    expect(radius.lg).toBe(0.625 * 16)
  })

  it.each(['sm', 'md', 'xl'] as const)(
    '%s is its calc offset from --radius',
    (size) => {
      const value = cssVar('@theme inline', `radius-${size}`)
      const parts = value.match(/^calc\(var\(--radius\) ([+-]) (\d+)px\)$/)
      expect(parts, `--radius-${size}: ${value}`).not.toBeNull()
      const offset = Number(parts![2]) * (parts![1] === '-' ? -1 : 1)
      expect(radius[size]).toBe(radius.lg + offset)
    },
  )
})
