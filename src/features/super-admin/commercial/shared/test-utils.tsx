import { screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { makeStore } from '@/redux/store'

export { renderWithStore }
export { makeStore }

/** The stat card with this label: the element that holds its label, number and hint. */
export const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

/** The big number of a stat card. */
export const cardValue = (label: string) =>
  (card(label).querySelector('[data-slot="stat-value"]') as HTMLElement).textContent?.trim() ?? ''

export const table = (name: string | RegExp) => screen.getByRole('table', { name })

/** The body rows of a table, without the header row. */
export const rows = (name: string | RegExp) => within(table(name)).getAllByRole('row').slice(1)

export type Render = (ui: ReactElement) => ReturnType<typeof renderWithStore>
