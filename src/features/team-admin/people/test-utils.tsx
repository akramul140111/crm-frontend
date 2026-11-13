import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { vi } from 'vitest'
import { Provider } from 'react-redux'
import { getSessionUser, type SessionUser } from '@/lib/auth/mock-users'
import { makeStore } from '@/redux/store'

/**
 * What the mocked session query returns. A test file points `useGetSessionQuery` at `sessionHolder.current` so each test can
 * sign in as a different user, and `usePathname` at `pathHolder.current`. Only the session is replaced: the users, roles,
 * permissions and sample data are the real ones.
 */
export const sessionHolder: { current: { data?: { user: SessionUser }; isError?: boolean } } = { current: {} }
/** What `useRouter().push` was called with. A test file points `useRouter` at `pushMock`. */
export const pushMock = vi.fn()
export const pathHolder = { current: '/team-admin/mortgage/users' }

export function signIn(userId: string, patch: Partial<SessionUser> = {}) {
  const user = getSessionUser(userId)
  if (!user) throw new Error(`no session user ${userId}`)
  sessionHolder.current = { data: { user: { ...user, ...patch } } }
}

export function resetSession() {
  sessionHolder.current = {}
  pushMock.mockReset()
  pathHolder.current = '/team-admin/mortgage/users'
}

/** Renders a page inside a fresh Redux store, as the app does. Pass a store to share it between renders. */
export function renderWithStore(ui: ReactElement, store = makeStore()) {
  const view = render(<Provider store={store}>{ui}</Provider>)
  return { store, ...view }
}
