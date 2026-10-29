import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import theme from '@/configs/theme.json'

const light = theme.colors.root as Record<string, string>
const dark = theme.colors.dark as Record<string, string>
const MODES = [
  ['light', light],
  ['dark', dark],
] as const

/** `#rrggbb` (or `#rrggbbaa`, alpha ignored) as 0 to 255 sRGB. */
function rgb(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex)
  if (!match) throw new Error(`Not a hex colour: ${hex}`)
  const n = Number.parseInt(match[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG relative luminance. */
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two colours, 1 to 21. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The pairs of (text colour, surface it is drawn on) that must be readable. */
const READABLE: ReadonlyArray<[string, string]> = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['success-foreground', 'success'],
  ['warning-foreground', 'warning'],
  ['info-foreground', 'info'],
  ['sidebar-foreground', 'sidebar'],
  ['sidebar-primary-foreground', 'sidebar-primary'],
  ['sidebar-accent-foreground', 'sidebar-accent'],
  ['brand-surface-foreground', 'brand-surface'],
]

describe('theme parity', () => {
  it('defines every colour in both light and dark', () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
  })

  it('has a status colour (success, warning, info, destructive) and an action colour in both modes', () => {
    for (const [mode, colours] of MODES)
      for (const name of ['success', 'warning', 'info', 'destructive', 'action'])
        expect(colours[name], `${mode} ${name}`).toBeTruthy()
  })

  it('differs between the two modes for the page, the cards and the sidebar', () => {
    for (const name of ['background', 'card', 'foreground', 'sidebar'])
      expect(dark[name], name).not.toBe(light[name])
  })

  it('uses a lighter primary in dark mode so it stands out on a dark page', () => {
    expect(luminance(dark.primary)).toBeGreaterThan(luminance(light.primary))
  })

  it('keeps the logo tile light in both modes, because the logo has dark parts', () => {
    for (const [, colours] of MODES) expect(luminance(colours['logo-surface'])).toBeGreaterThan(0.85)
  })
})

describe('light mode', () => {
  it('has a white page background and white cards', () => {
    expect(light.background.toLowerCase()).toBe('#ffffff')
    expect(light.card.toLowerCase()).toBe('#ffffff')
  })

  it('has a dark page in dark mode, with cards one step lighter', () => {
    expect(luminance(dark.background)).toBeLessThan(0.02)
    expect(luminance(dark.card)).toBeGreaterThan(luminance(dark.background))
  })
})

describe('readable text', () => {
  it.each(MODES)('has enough contrast for body text in %s mode', (_mode, colours) => {
    for (const [text, surface] of READABLE)
      expect(contrast(colours[text], colours[surface]), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5)
  })

  it.each(MODES)('keeps muted text readable on the page and on cards in %s mode', (_mode, colours) => {
    expect(contrast(colours['muted-foreground'], colours.background)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colours['muted-foreground'], colours.card)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(MODES)('keeps the primary colour visible against the page in %s mode', (_mode, colours) => {
    expect(contrast(colours.primary, colours.background)).toBeGreaterThanOrEqual(3)
  })

  it.each(MODES)('keeps the action colour visible against cards in %s mode', (_mode, colours) => {
    expect(contrast(colours.action, colours.card)).toBeGreaterThanOrEqual(3)
  })

  it.each(MODES)('keeps the status colours visible against cards in %s mode', (_mode, colours) => {
    for (const name of ['success', 'warning', 'info', 'destructive'])
      expect(contrast(colours[name], colours.card), name).toBeGreaterThanOrEqual(3)
  })
})

describe('brand surface (login side panel, landing call-to-action)', () => {
  it('is a deep shade in light mode and a near-black in dark mode', () => {
    expect(luminance(light['brand-surface'])).toBeLessThan(0.08)
    expect(luminance(dark['brand-surface'])).toBeLessThan(0.02)
  })
})

describe('typography', () => {
  it('uses Inter first and the Bengali font as a fallback, for every stack', () => {
    for (const stack of Object.values(theme.typography.fontFamilies)) {
      expect(stack.startsWith('var(--font-inter), var(--font-noto-sans-bengali)')).toBe(true)
    }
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

  it('has no merge conflict left in it', () => {
    expect(css).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m)
  })

  it('exposes the status, action and logo colours as Tailwind colours', () => {
    const themes = readFileSync('src/styles/themes.css', 'utf8')
    for (const name of ['success', 'warning', 'info', 'action', 'logo-surface', 'brand-surface'])
      expect(themes).toContain(`--color-${name}: var(--${name});`)
  })
})
