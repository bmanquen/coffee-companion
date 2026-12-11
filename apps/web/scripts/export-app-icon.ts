import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Resvg } from '@resvg/resvg-js'

import {
  APP_ICON_EXPORTS,
  APP_ICON_SOURCE,
  MOBILE_APP_ICON_DIR,
  MOBILE_APP_ICON_EXPORTS,
} from './app-icon-exports'
import type { MobileIconVariant } from './app-icon-exports'

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

// resvg ships its native binary with the npm package, so `pnpm install` is
// enough. Playwright's Chromium download is a separate step and is not.

function rasterPng(svg: Buffer, size: number) {
  return Buffer.from(
    new Resvg(svg, {
      background: 'transparent',
      fitTo: { mode: 'width', value: size },
      // The icon has no text. Scanning every system font is nearly all of a
      // render's time and took over 5s on a cold disk cache.
      font: { loadSystemFonts: false },
    })
      .render()
      .asPng(),
  )
}

// ICO is a directory of images. PNG-in-ICO is what the committed scaffold
// already used (16/24/32/64), so the tab file stays the same container.
function pngsToIco(images: Array<{ size: number; png: Buffer }>) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)

  const directories: Array<Buffer> = []
  let offset = 6 + 16 * images.length
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size, 0)
    entry.writeUInt8(size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    directories.push(entry)
    offset += png.length
  }

  return Buffer.concat([
    header,
    ...directories,
    ...images.map((image) => image.png),
  ])
}

export function exportAppIcon(
  destDir = join(webRoot, 'public'),
  targets: Array<(typeof APP_ICON_EXPORTS)[number]> = APP_ICON_EXPORTS,
) {
  const svg = readFileSync(join(webRoot, APP_ICON_SOURCE))
  mkdirSync(destDir, { recursive: true })

  for (const exp of targets) {
    if (exp.format === 'png') {
      writeFileSync(join(destDir, exp.file), rasterPng(svg, exp.size))
      continue
    }

    writeFileSync(
      join(destDir, exp.file),
      pngsToIco(exp.sizes.map((size) => ({ size, png: rasterPng(svg, size) }))),
    )
  }
}

const ADAPTIVE_MARK_SCALE = 0.75
const SPLASH_MARK_SCALE = 0.8

function svgPart(svg: string, pattern: RegExp, part: string) {
  const match = svg.match(pattern)
  if (!match) throw new Error(`${APP_ICON_SOURCE} has no ${part}`)
  return match[0]
}

function scaled(scale: number, content: string) {
  return `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${content}</g>`
}

export function mobileIconSvg(svg: string, variant: MobileIconVariant) {
  const gradient = svgPart(svg, /<defs>[\s\S]*?<\/defs>/, 'gradient')
  const square = svgPart(svg, /<rect [^>]*\/>/, 'tile').replace(
    / rx="[^"]*"/,
    '',
  )
  const mark = svgPart(svg, /<g [\s\S]*<\/g>/, 'mark')

  const body = (() => {
    switch (variant) {
      case 'ios-icon':
        return gradient + square + mark
      case 'adaptive-background':
        return gradient + square
      case 'adaptive-foreground':
        return scaled(ADAPTIVE_MARK_SCALE, mark)
      case 'adaptive-monochrome': {
        const alphaOnly = mark
          .replaceAll('#2D4A3E', '#FFFFFF')
          .replaceAll('#C4703F', '#FFFFFF')
          .replaceAll('#FAF6F1', '#000000')
        return `<mask id="monochrome">${scaled(ADAPTIVE_MARK_SCALE, alphaOnly)}</mask><rect width="1024" height="1024" fill="#000000" mask="url(#monochrome)"/>`
      }
      case 'splash':
        return scaled(SPLASH_MARK_SCALE, mark)
      default: {
        const unknown: never = variant
        throw new Error(`unknown mobile icon variant ${unknown}`)
      }
    }
  })()

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${body}</svg>`
}

export function exportMobileAppIcon(
  destDir = join(webRoot, MOBILE_APP_ICON_DIR),
) {
  const svg = readFileSync(join(webRoot, APP_ICON_SOURCE), 'utf8')
  mkdirSync(destDir, { recursive: true })

  for (const exp of MOBILE_APP_ICON_EXPORTS) {
    writeFileSync(
      join(destDir, exp.file),
      rasterPng(Buffer.from(mobileIconSvg(svg, exp.variant)), exp.size),
    )
  }
}

const invokedDirectly = process.argv[1]?.includes('export-app-icon')
if (invokedDirectly) {
  exportAppIcon()
  exportMobileAppIcon()
}
