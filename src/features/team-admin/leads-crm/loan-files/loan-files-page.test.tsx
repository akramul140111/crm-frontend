import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  conditionsOf,
  loanFileRows,
  loanPipelines,
  stageList,
  milestonesOf,
  statusLabel,
  summarizeLoans,
} from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import { LoanFilesPage } from '@/features/team-admin/leads-crm/loan-files/loan-files-page'
import {
  pushMock,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  const { pushMock: push } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useRouter: () => ({ push }) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('loan file figures', () => {
  const rows = loanFileRows('tenant_001')

  it('lists only the organization’s files, with the borrower and open conditions', () => {
    expect(rows).toHaveLength(7)
    expect(rows.find((r) => r.id === 'loan_001')).toMatchObject({
      borrower: 'Michael Turner',
      openConditions: 1,
      active: true,
    })
    expect(rows.find((r) => r.id === 'loan_002')?.openConditions).toBe(3)
    expect(loanFileRows('tenant_does_not_exist')).toEqual([])
    expect(loanFileRows(null)).toEqual([])
  })

  it('counts a file as active until it closes, is withdrawn, denied or suspended', () => {
    expect(
      rows
        .filter((r) => r.active)
        .map((r) => r.id)
        .sort(),
    ).toEqual(['loan_001', 'loan_002', 'loan_003', 'loan_004', 'loan_007'])
    expect(rows.find((r) => r.id === 'loan_005')?.active).toBe(false)
    expect(rows.find((r) => r.id === 'loan_006')?.active).toBe(false)
  })

  it('adds up the pipeline, what closes in 30 days and the open conditions', () => {
    expect(summarizeLoans(rows)).toEqual({
      active: 5,
      pipelineAmount: 1_933_500,
      closingSoon: 3,
      openConditions: 5,
    })
    expect(summarizeLoans([])).toEqual({ active: 0, pipelineAmount: 0, closingSoon: 0, openConditions: 0 })
  })

  it('does not count a closing date that has long passed', () => {
    const later = summarizeLoans(rows, Date.parse('2027-06-01T00:00:00Z'))
    expect(later.closingSoon).toBe(0)
  })

  it('lists the stages: all, the seven workflow phases in order, and the files that stopped', () => {
    const stages = stageList(rows)
    expect(stages.map((x) => [x.number, x.label])).toEqual([
      [null, 'All stages'],
      ['1', 'Lead Intake'],
      ['2', 'Pre-Qualification'],
      ['3', 'Loan Type & Scenario Analysis'],
      ['4', 'Application & Processing'],
      ['5', 'Underwriting & Clear to Close'],
      ['6', 'Closing & Funding'],
      ['7', 'Post-Closing & Retention'],
      [null, 'Not moving forward'],
    ])
    const of = (id: string) => stages.find((x) => x.id === id)
    expect(of('ALL')).toMatchObject({ files: 7 })
    expect(of('PRE_QUALIFICATION_PRE_APPROVAL')).toMatchObject({ files: 1, amount: 80_000 })
    expect(of('UNDERWRITING_CLEAR_TO_CLOSE')?.files).toBe(2)
    expect(of('LOAN_SELECTION_SCENARIO_ANALYSIS')?.amount).toBe(840_000)
    expect(of('LEAD_INTAKE')?.files).toBe(0)
    expect(of('STOPPED')).toMatchObject({ files: 1 })
    // every file is in exactly one stage besides "all"
    expect(stages.slice(1).reduce((n, x) => n + x.files, 0)).toBe(7)
    expect(stageList([]).every((x) => x.files === 0 && x.amount === 0)).toBe(true)
  })

  it('puts each file in a pipeline, and lists the pipelines of the organization', () => {
    expect(rows.find((r) => r.id === 'loan_004')).toMatchObject({
      pipelineId: 'pipeline_007',
      pipelineName: 'HELOC Pipeline',
    })
    expect(rows.find((r) => r.id === 'loan_007')?.pipelineType).toBe('COMMERCIAL')
    expect(loanPipelines('tenant_001').map((p) => p.name)).toEqual([
      'Purchase Pipeline',
      'Refinance Pipeline',
      'HELOC Pipeline',
      'Commercial Pipeline',
    ])
    expect(loanPipelines('tenant_does_not_exist')).toEqual([])
    expect(loanPipelines(null)).toEqual([])
  })

  it('gives a file that stopped no phase', () => {
    expect(rows.find((r) => r.id === 'loan_006')).toMatchObject({ status: 'WITHDRAWN', phaseId: null })
    expect(rows.find((r) => r.id === 'loan_002')?.phaseId).toBe('UNDERWRITING_CLEAR_TO_CLOSE')
  })

  it('has the milestones in order and the conditions of a file', () => {
    expect(milestonesOf('loan_001').map((m) => m.number)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(conditionsOf('loan_002')).toHaveLength(4)
    expect(conditionsOf('loan_004')).toEqual([])
    expect(statusLabel('CLEAR_TO_CLOSE')).toBe('Clear to close')
    expect(statusLabel('SOMETHING_ELSE')).toBe('Something else')
  })
})

describe('LoanFilesPage', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the headline numbers', () => {
    renderWithStore(<LoanFilesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Loan Files' })).toBeInTheDocument()
    expect(card('Active files')).toHaveTextContent('5')
    expect(card('In the pipeline')).toHaveTextContent('$1.9M')
    expect(card('Closing in 30 days')).toHaveTextContent('3')
    expect(card('Open conditions')).toHaveTextContent('5')
  })

  const stageListEl = () => screen.getByRole('list', { name: 'Stages' })
  const stageButton = (name: RegExp | string) => within(stageListEl()).getByRole('button', { name })
  const rowsOf = () =>
    within(screen.getByRole('table', { name: 'Loan files' }))
      .getAllByRole('row')
      .slice(1)

  it('puts the search and filters under the numbers, above the stages and files', () => {
    renderWithStore(<LoanFilesPage />)
    const grid = document.querySelector('[data-slot="stat-grid"]') as HTMLElement
    const bar = screen.getByRole('search')
    const stages = screen.getByRole('list', { name: 'Stages' })
    expect(grid.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(bar.compareDocumentPosition(stages) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(bar).getByRole('combobox', { name: 'Pipeline' })).toBeInTheDocument()
  })

  it('lists the stages on the left with how many files each holds', () => {
    renderWithStore(<LoanFilesPage />)
    const buttons = within(stageListEl()).getAllByRole('button')
    expect(buttons).toHaveLength(9)
    expect(buttons[0]).toHaveTextContent('All stages')
    expect(buttons[0]).toHaveTextContent('7')
    expect(stageButton(/Application & Processing/)).toHaveTextContent('1')
    expect(stageButton(/Underwriting & Clear to Close/)).toHaveTextContent('2')
    expect(stageButton(/Lead Intake/)).toHaveTextContent('0')
    expect(buttons.at(-1)).toHaveTextContent('Not moving forward')
  })

  it('starts on all stages, with every file on the right', () => {
    renderWithStore(<LoanFilesPage />)
    expect(stageButton(/All stages/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { level: 2, name: 'All stages' })).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(7)
  })

  it('shows the files of the stage that is chosen, and names it above them', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(stageButton(/Underwriting & Clear to Close/))
    expect(stageButton(/Underwriting & Clear to Close/)).toHaveAttribute('aria-pressed', 'true')
    expect(stageButton(/All stages/)).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Underwriting & Clear to Close' }),
    ).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(2)
    expect(screen.getAllByText('Tasha Reed')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Kevin Alvarez')[0]).toBeInTheDocument()
    expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
    expect(screen.getByText(/2 files ·/)).toBeInTheDocument()
  })

  it('shows the files that stopped under Not moving forward', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(stageButton(/Not moving forward/))
    expect(rowsOf()).toHaveLength(1)
    expect(screen.getAllByText('Brian Kowalski')[0]).toBeInTheDocument()
    expect(screen.getByText(/1 file ·/)).toBeInTheDocument()
  })

  it('says so when the stage has no files, and goes back with Reset filters', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(stageButton(/Lead Intake/))
    expect(screen.getByText('No files here')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(stageButton(/All stages/)).toHaveAttribute('aria-pressed', 'true')
    expect(rowsOf()).toHaveLength(7)
  })

  it('filters by pipeline: the files, the numbers on top and the counts of the stages', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Commercial')
    expect(rowsOf()).toHaveLength(1)
    expect(screen.getAllByText('Harlan Pierce')[0]).toBeInTheDocument()
    expect(card('Active files')).toHaveTextContent('1')
    expect(card('In the pipeline')).toHaveTextContent('$840K')
    expect(stageButton(/All stages/)).toHaveTextContent('1')
    expect(stageButton(/Loan Type & Scenario Analysis/)).toHaveTextContent('1')
    expect(stageButton(/Application & Processing/)).toHaveTextContent('0')
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'HELOC')
    expect(screen.getAllByText('Robert Chen')[0]).toBeInTheDocument()
    expect(screen.queryByText('Harlan Pierce')).not.toBeInTheDocument()
    expect(card('In the pipeline')).toHaveTextContent('$80K')
  })

  it('offers every pipeline of the organization, whether or not it holds a file', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(screen.getByRole('combobox', { name: 'Pipeline' }))
    const names = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(names).toEqual(['All pipelines', 'Purchase', 'Refinance', 'HELOC', 'Commercial'])
  })

  it('combines a pipeline with a stage', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(stageButton(/Underwriting & Clear to Close/))
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Refinance')
    expect(rowsOf()).toHaveLength(1)
    expect(screen.getAllByText('Kevin Alvarez')[0]).toBeInTheDocument()
    expect(stageButton(/Underwriting & Clear to Close/)).toHaveTextContent('1')
  })

  it('counts the stages for the search too', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search loan files' }), 'tasha')
    expect(stageButton(/All stages/)).toHaveTextContent('1')
    expect(stageButton(/Underwriting & Clear to Close/)).toHaveTextContent('1')
    expect(stageButton(/Application & Processing/)).toHaveTextContent('0')
  })

  it('filters by status and by loan officer', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Closed')
    expect(rowsOf()).toHaveLength(1)
    expect(screen.getAllByText('Angela Foster')[0]).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Loan officer' }), 'Liam Okafor')
    expect(rowsOf()).toHaveLength(3)
  })

  it('opens a file on a page of its own, not a panel', () => {
    renderWithStore(<LoanFilesPage />)
    expect(screen.getByRole('link', { name: /BP-2026-0003/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files/loan_003',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('goes to the file from "View file" in the row menu', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoanFilesPage />)
    await user.click(screen.getByRole('button', { name: /BP-2026-0003/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'View file' }))
    expect(pushMock).toHaveBeenCalledWith('/team-admin/mortgage/loan-files/loan_003')
  })

  it('shows another organization only its own files', () => {
    signIn('user_040')
    renderWithStore(<LoanFilesPage />)
    expect(card('Active files')).toHaveTextContent('2')
    expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<LoanFilesPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Loan Files' })).not.toBeInTheDocument()
  })
})

describe('the Lead column', () => {
  beforeEach(() => signIn('user_010'))
  const fileRow = (loanNumber: string) =>
    within(screen.getByRole('table', { name: 'Loan files' }))
      .getByText(loanNumber)
      .closest('tr') as HTMLElement

  it('names the lead each loan file was made from, and links to it', () => {
    renderWithStore(<LoanFilesPage />)
    expect(screen.getByRole('columnheader', { name: 'Lead' })).toBeInTheDocument()
    expect(within(fileRow('BP-2026-0001')).getByRole('link', { name: 'Michael Turner' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001',
    )
    expect(within(fileRow('BP-2026-0002')).getByRole('link', { name: 'Kevin Alvarez' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_002',
    )
  })

  it('has the lead of every sample loan file, so none says No Lead', () => {
    renderWithStore(<LoanFilesPage />)
    expect(screen.queryByText('No Lead')).not.toBeInTheDocument()
  })
})
