import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import {
  APP_ICON_EXPORTS,
  APP_ICON_SOURCE,
  MOBILE_APP_ICON_DIR,
  MOBILE_APP_ICON_EXPORTS,
} from './app-icon-exports'
import { exportAppIcon, exportMobileAppIcon } from './export-app-icon'

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function pngSize(bytes: Buffer) {
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  }
}

function paethPredictor(left: number, up: number, upLeft: number) {
  const p = left + up - upLeft
  const pa = Math.abs(p - left)
  const pb = Math.abs(p - up)
  const pc = Math.abs(p - upLeft)
  if (pa <= pb && pa <= pc) return left
  if (pb <= pc) return up
  return upLeft
}

function decodePngRgba(bytes: Buffer) {
  expect(bytes[24]).toBe(8)
  expect(bytes[25]).toBe(6)

  const { width, height } = pngSize(bytes)
  const idats: Array<Buffer> = []
  let offset = 8
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.subarray(offset + 4, offset + 8).toString('ascii')
    if (type === 'IDAT') {
      idats.push(bytes.subarray(offset + 8, offset + 8 + length))
    }
    offset += 12 + length
  }

  const raw = inflateSync(Buffer.concat(idats))
  const stride = width * 4
  const pixels = Buffer.alloc(height * stride)
  let src = 0
  for (let row = 0; row < height; row++) {
    const filter = raw[src++]
    const dest = row * stride
    for (let i = 0; i < stride; i++) {
      const byte = raw[src++]
      const left = i >= 4 ? pixels[dest + i - 4] : 0
      const up = row > 0 ? pixels[dest - stride + i] : 0
      const upLeft = row > 0 && i >= 4 ? pixels[dest - stride + i - 4] : 0
      let recon = byte
      if (filter === 1) recon = (byte + left) & 255
      else if (filter === 2) recon = (byte + up) & 255
      else if (filter === 3) recon = (byte + Math.floor((left + up) / 2)) & 255
      else if (filter === 4)
        recon = (byte + paethPredictor(left, up, upLeft)) & 255
      else if (filter !== 0) throw new Error(`unsupported PNG filter ${filter}`)
      pixels[dest + i] = recon
    }
  }

  return { width, height, pixels }
}

function pngRgbaAt(
  png: { width: number; pixels: Buffer },
  x: number,
  y: number,
) {
  const i = (y * png.width + x) * 4
  return {
    r: png.pixels[i],
    g: png.pixels[i + 1],
    b: png.pixels[i + 2],
    a: png.pixels[i + 3],
  }
}

function icoPngs(bytes: Buffer) {
  expect(bytes.readUInt16LE(0)).toBe(0)
  expect(bytes.readUInt16LE(2)).toBe(1)
  const count = bytes.readUInt16LE(4)
  const images: Array<{ size: number; png: Buffer }> = []
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16
    const size = bytes.readUInt8(entry)
    const byteCount = bytes.readUInt32LE(entry + 8)
    const offset = bytes.readUInt32LE(entry + 12)
    images.push({
      size,
      png: bytes.subarray(offset, offset + byteCount),
    })
  }
  return images
}

function icoImageSizes(bytes: Buffer) {
  return icoPngs(bytes).map(({ size, png }) => {
    expect(pngSize(png), `${size}x${size}`).toEqual({
      width: size,
      height: size,
    })
    return size
  })
}

function expectRoundedCornersStay(bytes: Buffer, label: string) {
  // Five samples used to inflate the 1024² scanlines five times and blow
  // Vitest's 5s default on a loaded CI runner. Decode once, then sample.
  const png = decodePngRgba(bytes)
  expect(pngRgbaAt(png, 0, 0).a, `${label} top-left`).toBe(0)
  expect(pngRgbaAt(png, png.width - 1, 0).a, `${label} top-right`).toBe(0)
  expect(pngRgbaAt(png, 0, png.height - 1).a, `${label} bottom-left`).toBe(0)
  expect(
    pngRgbaAt(png, png.width - 1, png.height - 1).a,
    `${label} bottom-right`,
  ).toBe(0)
  expect(
    pngRgbaAt(png, Math.floor(png.width / 2), Math.floor(png.height / 2)).a,
    `${label} center`,
  ).toBe(255)
}

function mobileExport(file: string) {
  const target = MOBILE_APP_ICON_EXPORTS.find((exp) => exp.file === file)
  expect(target, file).toBeDefined()
  const png = decodePngRgba(
    readFileSync(join(webRoot, MOBILE_APP_ICON_DIR, file)),
  )
  expect({ width: png.width, height: png.height }, file).toEqual({
    width: target?.size,
    height: target?.size,
  })
  return png
}

function everyPixel(
  png: { width: number; height: number; pixels: Buffer },
  check: (x: number, y: number, alpha: number) => boolean,
) {
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      if (!check(x, y, png.pixels[(y * png.width + x) * 4 + 3])) {
        return { x, y }
      }
    }
  }
  return null
}

function markReach(png: { width: number; height: number; pixels: Buffer }) {
  const center = png.width / 2
  let reach = 0
  everyPixel(png, (x, y, alpha) => {
    if (alpha > 0) {
      reach = Math.max(reach, Math.hypot(x + 0.5 - center, y + 0.5 - center))
    }
    return true
  })
  return reach / center
}

function beanBody(png: { width: number; pixels: Buffer }) {
  const unit = png.width / 1024
  return pngRgbaAt(
    png,
    Math.round(png.width / 2 + 25 * unit),
    Math.round(png.width / 2 + 55 * unit),
  )
}

const terracotta = { r: 0xc4, g: 0x70, b: 0x3f, a: 255 }

describe('mobile app icon exports', () => {
  it('fills the whole iOS icon, since the App Store rejects transparency', () => {
    const png = mobileExport('icon.png')
    expect(everyPixel(png, (_x, _y, alpha) => alpha === 255)).toBeNull()
    expect(pngRgbaAt(png, 0, 0).r).toBeGreaterThan(240)
    expect(beanBody(png)).toEqual(terracotta)
  })

  it('keeps the Android foreground mark inside the 66dp safe zone', () => {
    const png = mobileExport('android-icon-foreground.png')
    const reach = markReach(png)
    expect(reach).toBeLessThanOrEqual(66 / 108)
    expect(reach).toBeGreaterThan(0.85 * (66 / 108))
    expect(pngRgbaAt(png, 0, 0).a).toBe(0)
    expect(beanBody(png)).toEqual(terracotta)
  })

  it('puts the cream gradient alone behind the Android foreground', () => {
    const png = mobileExport('android-icon-background.png')
    expect(everyPixel(png, (_x, _y, alpha) => alpha === 255)).toBeNull()
    const middle = pngRgbaAt(png, png.width / 2, png.width / 2)
    expect(middle.r).toBeGreaterThan(220)
    expect(middle.g).toBeGreaterThan(220)
  })

  it('cuts the bean crease out of the Android themed icon', () => {
    const png = mobileExport('android-icon-monochrome.png')
    expect(markReach(png)).toBeLessThanOrEqual(66 / 108)
    expect(beanBody(png).a).toBe(255)
    expect(pngRgbaAt(png, png.width / 2, png.width / 2).a).toBe(0)
  })

  it('keeps the splash mark inside the circle Android 12 shows', () => {
    const png = mobileExport('splash-icon.png')
    const reach = markReach(png)
    expect(reach).toBeLessThanOrEqual(192 / 288)
    expect(reach).toBeGreaterThan(0.85 * (192 / 288))
    expect(pngRgbaAt(png, 0, 0).a).toBe(0)
    expect(beanBody(png)).toEqual(terracotta)
  })

  it('matches a fresh export from the locked web icon', () => {
    const dest = mkdtempSync(join(tmpdir(), 'mobile-icon-'))
    try {
      exportMobileAppIcon(dest)
      for (const exp of MOBILE_APP_ICON_EXPORTS) {
        expect(
          readFileSync(join(dest, exp.file)).equals(
            readFileSync(join(webRoot, MOBILE_APP_ICON_DIR, exp.file)),
          ),
          exp.file,
        ).toBe(true)
      }
    } finally {
      rmSync(dest, { recursive: true, force: true })
    }
  })
})

describe('app icon exports', () => {
  it('uses the locked cream tile and rust bean as the source', () => {
    const svg = readFileSync(join(webRoot, APP_ICON_SOURCE), 'utf8')

    expect(svg).toContain('viewBox="0 0 1024 1024"')
    expect(svg).toContain('rx="227"')
    expect(svg).toContain('#FDFAF7')
    expect(svg).toContain('#E6DCCF')
    expect(svg).toContain('#C4703F')
    expect(svg).toContain('#2D4A3E')
    expect(svg).not.toContain('c2pa')
    // The export loads no fonts, so text would vanish from the icons.
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(
      doc.getElementsByTagNameNS('http://www.w3.org/2000/svg', 'text'),
    ).toHaveLength(0)
  })

  it('emits a PNG at each store and listing size', () => {
    for (const exp of APP_ICON_EXPORTS) {
      if (exp.format !== 'png') continue
      const bytes = readFileSync(join(webRoot, 'public', exp.file))
      expect(pngSize(bytes), exp.file).toEqual({
        width: exp.size,
        height: exp.size,
      })
      expectRoundedCornersStay(bytes, exp.file)
    }
  })

  it('emits favicon.ico at the small sizes the manifest already lists', () => {
    const ico = APP_ICON_EXPORTS.find((exp) => exp.format === 'ico')
    expect(ico?.file).toBe('favicon.ico')
    expect(ico?.sizes).toEqual([16, 24, 32, 64])

    const bytes = readFileSync(join(webRoot, 'public', 'favicon.ico'))
    expect(icoImageSizes(bytes)).toEqual([16, 24, 32, 64])
    for (const image of icoPngs(bytes)) {
      expectRoundedCornersStay(
        image.png,
        `favicon.ico ${image.size}x${image.size}`,
      )
    }
  })

  it('rasterizes those files after a normal install, without a browser', () => {
    // 1024 and the ico set are a `pnpm export:app-icon` job. Rasterizing
    // them here, then inflating the 1024² scanlines for corner samples,
    // blew Vitest's 5s default on CI. One PWA size still proves resvg
    // works after a normal install, without Chromium.
    const sample = {
      file: 'logo192.png',
      size: 192,
      format: 'png' as const,
    }
    expect(APP_ICON_EXPORTS).toContainEqual(sample)

    const dest = mkdtempSync(join(tmpdir(), 'app-icon-'))
    try {
      exportAppIcon(dest, [sample])
      const bytes = readFileSync(join(dest, sample.file))
      expect(pngSize(bytes), sample.file).toEqual({
        width: sample.size,
        height: sample.size,
      })
      expectRoundedCornersStay(bytes, sample.file)
      expect(bytes).toEqual(readFileSync(join(webRoot, 'public', sample.file)))
    } finally {
      rmSync(dest, { recursive: true, force: true })
    }
  })
})
