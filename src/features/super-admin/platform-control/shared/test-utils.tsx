import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'

/** Renders a page inside a fresh Redux store, as the app does. Pass a store to share it between renders. */
export function renderWithStore(ui: ReactElement, store = makeStore()) {
  const view = render(<Provider store={store}>{ui}</Provider>)
  return { store, ...view }
}
