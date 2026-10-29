import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import theme from '@/configs/theme.json'

const light = theme.colors.root as Record<string, string>
const dark = theme.colors.dark as Record<string, string>

/** Reads `oklch(L C H)`; alpha (`/ 10%`) is ignored. */
function oklch(value: string) {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(value)
  if (!match) throw new Error(`Not an oklch colour: ${value}`)
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) }
}

/** `oklch(...)` as 0 to 255 sRGB, so a colour can be compared with a hex value. */
function toRgb(value: string): number[] {
  const { l, c, h } = oklch(value)
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const lCubed = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const mCubed = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const sCubed = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const linear = [
    4.0767416621 * lCubed - 3.3077115913 * mCubed + 0.2309699292 * sCubed,
    -1.2684380046 * lCubed + 2.6097574011 * mCubed - 0.3413193965 * sCubed,
    -0.0041960863 * lCubed - 0.7034186147 * mCubed + 1.707614701 * sCubed,
  ]
  return linear.map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))
}

describe('sidebar colours (light warm white, dark teal-navy, with an orange accent)', () => {
  it('is exactly #FEFEFA in light mode and exactly #11222C in dark mode', () => {
    expect(toRgb(light.sidebar)).toEqual([0xfe, 0xfe, 0xfa])
    expect(toRgb(dark.sidebar)).toEqual([0x11, 0x22, 0x2c])
  })

  it('has a light-mode current-page row of exactly #F3F4EE', () => {
    expect(toRgb(light['sidebar-accent'])).toEqual([0xf3, 0xf4, 0xee])
  })

  it('is fully opaque, so the colour on screen is exactly the chosen one', () => {
    expect(light.sidebar).not.toContain('/')
    expect(dark.sidebar).not.toContain('/')
  })

  it('uses a vivid orange accent in both modes', () => {
    for (const colours of [light, dark]) {
      const accent = oklch(colours['sidebar-primary'])
      expect(accent.c).toBeGreaterThan(0.12)
      expect(accent.h).toBeGreaterThanOrEqual(45)
      expect(accent.h).toBeLessThanOrEqual(65)
      expect(colours['sidebar-ring']).toBe(colours['sidebar-primary'])
    }
  })

  it('draws the panel edge as a translucent line, so it works on any page colour', () => {
    expect(light['sidebar-border']).toMatch(/\/\s*\d+%\)$/)
    expect(dark['sidebar-border']).toMatch(/\/\s*\d+%\)$/)
  })

  it('differs between the two modes', () => {
    expect(dark.sidebar).not.toBe(light.sidebar)
  })

  it.each([
    ['light', light],
    ['dark', dark],
  ])('keeps sidebar text readable in %s mode', (_mode, colours) => {
    const background = oklch(colours.sidebar).l
    // Dark text on the light sidebar, light text on the dark one.
    expect(Math.abs(oklch(colours['sidebar-foreground']).l - background)).toBeGreaterThan(0.5)
  })

  it.each([
    ['light', light],
    ['dark', dark],
  ])('keeps the accent’s own text readable on the accent in %s mode', (_mode, colours) => {
    const gap = oklch(colours['sidebar-primary']).l - oklch(colours['sidebar-primary-foreground']).l
    expect(gap).toBeGreaterThan(0.4)
  })

  it.each([
    ['light', light],
    ['dark', dark],
  ])('makes the current page row stand out from the sidebar in %s mode', (_mode, colours) => {
    const difference = Math.abs(oklch(colours['sidebar-accent']).l - oklch(colours.sidebar).l)
    // #F3F4EE on #FEFEFA is a soft step by design (the light colours were chosen by the user), so the bar is lower than for dark.
    expect(difference).toBeGreaterThanOrEqual(0.03)
  })

  it('has a dark-mode active row that is lighter than the sidebar, since darker would not show', () => {
    expect(oklch(dark['sidebar-accent']).l).toBeGreaterThan(oklch(dark.sidebar).l)
  })

  it('keeps the active row in the sidebar’s own hue', () => {
    for (const colours of [light, dark]) {
      expect(Math.abs(oklch(colours['sidebar-accent']).h - oklch(colours.sidebar).h)).toBeLessThanOrEqual(8)
    }
  })
})

describe('brand surface (login side panel, landing call-to-action)', () => {
  it('is royal blue in light mode', () => {
    const { l, c, h } = oklch(light['brand-surface'])
    expect(c).toBeGreaterThan(0.1)
    expect(h).toBeGreaterThanOrEqual(250)
    expect(h).toBeLessThanOrEqual(275)
    expect(l).toBeLessThan(0.4)
  })

  it('is a neutral near-black in dark mode, never bright blue', () => {
    const { l, c } = oklch(dark['brand-surface'])
    expect(c).toBeLessThan(0.02)
    expect(l).toBeLessThan(0.2)
  })

  it.each([
    ['light', light],
    ['dark', dark],
  ])('keeps its text readable in %s mode', (_mode, colours) => {
    expect(oklch(colours['brand-surface-foreground']).l - oklch(colours['brand-surface']).l).toBeGreaterThan(
      0.55,
    )
  })
})

describe('theme parity', () => {
  it('defines every colour in both light and dark', () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
  })

  it('keeps the logo tile light in both modes, because the logo has dark parts', () => {
    expect(oklch(light['logo-surface']).l).toBeGreaterThanOrEqual(0.95)
    expect(oklch(dark['logo-surface']).l).toBeGreaterThanOrEqual(0.95)
  })

  it('uses a lighter primary in dark mode so it stands out on a dark page', () => {
    expect(oklch(dark.primary).l).toBeGreaterThan(oklch(light.primary).l)
  })
})

describe('dark mode surfaces', () => {
  // The dark page, cards and menus are navy; the sidebar is its own darker teal-navy, #11222C.
  const NAVY_SURFACES = ['background', 'card', 'popover', 'secondary', 'muted']

  it('makes the page, cards and menus a navy family', () => {
    for (const name of NAVY_SURFACES) {
      const { c, h } = oklch(dark[name])
      expect(h, name).toBeGreaterThanOrEqual(255)
      expect(h, name).toBeLessThanOrEqual(262)
      expect(c, name).toBeGreaterThanOrEqual(0.025)
      expect(c, name).toBeLessThanOrEqual(0.045)
    }
  })

  it('steps up from the page to the cards, then to the secondary surfaces', () => {
    const l = (name: string) => oklch(dark[name]).l
    expect(l('background')).toBeLessThan(l('card'))
    expect(l('card')).toBeLessThan(l('secondary'))
  })

  it('keeps text readable on the page and on cards', () => {
    const l = (name: string) => oklch(dark[name]).l
    expect(l('foreground') - l('background')).toBeGreaterThan(0.7)
    expect(l('muted-foreground') - l('background')).toBeGreaterThan(0.45)
    expect(l('muted-foreground') - l('card')).toBeGreaterThan(0.4)
  })

  it('keeps a light blue accent that stands out on the dark page', () => {
    const primary = oklch(dark.primary)
    expect(primary.c).toBeGreaterThan(0.1)
    expect(primary.h).toBeGreaterThanOrEqual(250)
    expect(primary.h).toBeLessThanOrEqual(275)
    expect(oklch(dark.primary).l - oklch(dark.background).l).toBeGreaterThan(0.45)
  })
})

describe('generated CSS', () => {
  // Never edited by hand: scripts/themes-generator.ts writes it from theme.json (run `npm run themes`).
  const css = readFileSync('src/styles/tokens.css', 'utf8')
  const [lightCss, darkCss] = css.split(/^\.dark\b/m)

  it('has the light sidebar colour in :root and the dark one in .dark', () => {
    expect(lightCss).toContain(`--sidebar: ${light.sidebar};`)
    expect(darkCss).toContain(`--sidebar: ${dark.sidebar};`)
  })

  it('matches theme.json for every colour in both modes', () => {
    for (const [name, value] of Object.entries(light)) expect(lightCss).toContain(`--${name}: ${value};`)
    for (const [name, value] of Object.entries(dark)) expect(darkCss).toContain(`--${name}: ${value};`)
  })

  it('exposes the logo tile as a Tailwind colour', () => {
    expect(readFileSync('src/styles/themes.css', 'utf8')).toContain(
      '--color-logo-surface: var(--logo-surface);',
    )
  })
})
