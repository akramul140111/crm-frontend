import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/features/auth/demo-accounts'
import { LoginForm, loginErrorMessage, loginSchema } from '@/features/auth/login-form'

const replace = vi.fn()
const refresh = vi.fn()
let search = ''

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
  useSearchParams: () => new URLSearchParams(search),
}))

const login = vi.fn()
const mutation = { isLoading: false }
vi.mock('@/redux/auth/auth-api', () => ({
  useLoginMutation: () => [login, mutation],
}))

const succeeds = (redirectTo: string) =>
  login.mockReturnValue({ unwrap: () => Promise.resolve({ redirectTo }) })
const fails = (error: unknown) => login.mockReturnValue({ unwrap: () => Promise.reject(error) })

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup()
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  return user
}

beforeEach(() => {
  vi.clearAllMocks()
  search = ''
  mutation.isLoading = false
})

describe('LoginForm validation', () => {
  it('asks for both fields when submitted empty, and does not call the server', async () => {
    render(<LoginForm />)
    await fillAndSubmit('', '')
    expect(await screen.findByText('Enter your email')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
  })

  it('rejects a malformed email', async () => {
    render(<LoginForm />)
    await fillAndSubmit('not-an-email', 'secret')
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(login).not.toHaveBeenCalled()
  })

  it('requires a password even when the email is fine', async () => {
    render(<LoginForm />)
    await fillAndSubmit('avery@example.com', '')
    expect(await screen.findByText('Enter your password')).toBeInTheDocument()
    expect(screen.queryByText('Enter your email')).not.toBeInTheDocument()
  })
})

describe('LoginForm sign in', () => {
  it('sends the trimmed email and password, then goes where the server says', async () => {
    succeeds('/super-admin/mortgage/dashboard')
    render(<LoginForm />)
    await fillAndSubmit('  avery@example.com  ', DEMO_PASSWORD)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/super-admin/mortgage/dashboard'))
    expect(login).toHaveBeenCalledWith({
      email: 'avery@example.com',
      password: DEMO_PASSWORD,
      next: null,
      remember: false,
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('passes the ?next= page to the server', async () => {
    search = 'next=%2Fsuper-admin%2Finvoices'
    succeeds('/super-admin/invoices')
    render(<LoginForm />)
    await fillAndSubmit('avery@example.com', 'pw')
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/super-admin/invoices'))
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ next: '/super-admin/invoices' }))
  })

  it('shows the server’s message and stays on the page when sign-in fails', async () => {
    fails({ status: 401, data: { detail: 'Invalid email or password.' } })
    render(<LoginForm />)
    await fillAndSubmit('avery@example.com', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
    expect(replace).not.toHaveBeenCalled()
  })

  it('shows a generic message when the server cannot be reached', async () => {
    fails({ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' })
    render(<LoginForm />)
    await fillAndSubmit('avery@example.com', 'pw')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign in')
  })

  it('clears the old error when you try again', async () => {
    fails({ status: 401, data: { detail: 'Invalid email or password.' } })
    render(<LoginForm />)
    const user = await fillAndSubmit('avery@example.com', 'wrong')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    succeeds('/super-admin/mortgage/dashboard')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('disables the button and says so while signing in', () => {
    mutation.isLoading = true
    render(<LoginForm />)
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
  })
})

describe('LoginForm demo accounts', () => {
  it('offers one button per supported role', () => {
    render(<LoginForm />)
    for (const account of DEMO_ACCOUNTS) {
      expect(screen.getByRole('button', { name: account.label })).toBeInTheDocument()
    }
    expect(DEMO_ACCOUNTS.map((a) => a.label)).toEqual([
      'Super Admin',
      'White Label Admin',
      'Team Admin Mortgage',
      'Team Admin Realtor',
    ])
  })

  it.each(DEMO_ACCOUNTS)('fills the form for $label', async ({ label, email }) => {
    render(<LoginForm />)
    await userEvent.setup().click(screen.getByRole('button', { name: label }))
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveValue(email))
    expect(screen.getByLabelText('Password')).toHaveValue(DEMO_PASSWORD)
  })
})

describe('LoginForm password field', () => {
  it('hides the password by default and shows it on request, then hides it again', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)
    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('keeps what was typed when the password is shown or hidden', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)
    await user.type(screen.getByLabelText('Password'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveValue('secret-123')
  })

  it('does not submit the form when the eye button is clicked', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(login).not.toHaveBeenCalled()
    expect(screen.queryByText('Enter your email')).not.toBeInTheDocument()
  })
})

describe('LoginForm remember me', () => {
  it('is off by default', () => {
    render(<LoginForm />)
    expect(screen.getByRole('checkbox', { name: 'Remember me' })).not.toBeChecked()
  })

  it('can be switched on and off, from the box or from its label', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)
    const box = screen.getByRole('checkbox', { name: 'Remember me' })
    await user.click(box)
    expect(box).toBeChecked()
    await user.click(screen.getByText('Remember me'))
    expect(box).not.toBeChecked()
  })

  it('is sent with the login request when ticked', async () => {
    succeeds('/super-admin/mortgage/dashboard')
    const user = userEvent.setup()
    render(<LoginForm />)
    await user.click(screen.getByRole('checkbox', { name: 'Remember me' }))
    await fillAndSubmit('avery@example.com', DEMO_PASSWORD)
    await waitFor(() => expect(login).toHaveBeenCalled())
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ remember: true }))
  })
})

describe('LoginForm links', () => {
  it('links to the forgot-password page', () => {
    render(<LoginForm />)
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })

  it('links to accept an invitation, for people who do not have an account yet', () => {
    render(<LoginForm />)
    expect(screen.getByRole('link', { name: 'Accept invitation' })).toHaveAttribute(
      'href',
      '/accept-invitation',
    )
  })

  it('has a Log in button, not Sign in', () => {
    render(<LoginForm />)
    expect(screen.getByRole('button', { name: 'Log in' })).toHaveAttribute('type', 'submit')
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
  })
})

describe('loginErrorMessage', () => {
  it('uses the problem detail when present', () => {
    expect(loginErrorMessage({ data: { detail: 'Locked' } })).toBe('Locked')
  })

  it('falls back for missing, empty or odd errors', () => {
    expect(loginErrorMessage(null)).toMatch(/Could not sign in/)
    expect(loginErrorMessage(undefined)).toMatch(/Could not sign in/)
    expect(loginErrorMessage({})).toMatch(/Could not sign in/)
    expect(loginErrorMessage({ data: { detail: 42 } })).toMatch(/Could not sign in/)
    expect(loginErrorMessage('boom')).toMatch(/Could not sign in/)
  })
})

describe('loginSchema', () => {
  it('trims the email and keeps the password as typed', () => {
    const parsed = loginSchema.parse({ email: '  a@b.co ', password: ' pw ' })
    expect(parsed).toEqual({ email: 'a@b.co', password: ' pw ' })
  })

  it('rejects a whitespace-only email', () => {
    expect(loginSchema.safeParse({ email: '   ', password: 'x' }).success).toBe(false)
  })
})
