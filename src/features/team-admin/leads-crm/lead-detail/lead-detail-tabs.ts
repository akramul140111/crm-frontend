import {
  ClipboardListIcon,
  FileCheck2Icon,
  HandshakeIcon,
  HistoryIcon,
  HomeIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  Link2Icon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react'

/** One tab of a lead's page: the sections it holds are decided by the page, by this value. */
export interface LeadTab {
  value: string
  label: string
  icon: LucideIcon
}

const OVERVIEW: LeadTab = { value: 'overview', label: 'Overview', icon: LayoutDashboardIcon }
const TIMELINE: LeadTab = { value: 'timeline', label: 'Timeline', icon: HistoryIcon }
/** The loan file (Mortgage), or the listing, offers and deal (Realtor), that were made for the lead, with a link to each. */
const RECORDS: LeadTab = { value: 'records', label: 'Related records', icon: Link2Icon }

/**
 * The tabs of a Mortgage lead. Overview is the workflow phase, the lead's own details and the referral partner; Loan is what
 * the borrower asks for, the property, the people on it and the scenarios; Lenders & underwriting is the lender matches,
 * the conditions and the underwriting result; Documents & compliance is the vault, the verifications and the checks;
 * Tasks & milestones is the work to do and the loan's milestones; Timeline is every interaction.
 */
export const MORTGAGE_TABS: readonly LeadTab[] = [
  OVERVIEW,
  RECORDS,
  { value: 'loan', label: 'Loan', icon: HomeIcon },
  { value: 'lenders', label: 'Lenders & underwriting', icon: LandmarkIcon },
  { value: 'documents', label: 'Documents & compliance', icon: FileCheck2Icon },
  { value: 'tasks', label: 'Tasks & milestones', icon: ClipboardListIcon },
  TIMELINE,
]

/**
 * The tabs of a Realtor lead. Client & property is who the buyer or seller is, what they want and the properties; Offers &
 * deal is the offers, the transaction with its milestones, and the co-clients and vendors.
 */
export const REALTOR_TABS: readonly LeadTab[] = [
  OVERVIEW,
  RECORDS,
  { value: 'client', label: 'Client & property', icon: UserRoundIcon },
  { value: 'deal', label: 'Offers & deal', icon: HandshakeIcon },
  { value: 'tasks', label: 'Tasks', icon: ClipboardListIcon },
  TIMELINE,
]

export const leadTabsFor = (vertical: string): readonly LeadTab[] =>
  vertical === 'MORTGAGE' ? MORTGAGE_TABS : REALTOR_TABS

/** The tab a link or a person asked for, when this lead has it; else the first. */
export const startTab = (tabs: readonly LeadTab[], asked: string | null): string =>
  tabs.find((t) => t.value === asked)?.value ?? tabs[0].value
