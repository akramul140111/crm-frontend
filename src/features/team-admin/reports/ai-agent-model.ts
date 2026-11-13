import type { DraftRecord } from '@/redux/team-admin/ai-drafts-slice'

/** The part of an AI run the figures are worked out from. */
export interface RunLike {
  feature: string
  status: string
  tokensUsed: number
  latencyMs: number
  hitlReviewRequired: boolean
}

const round1 = (n: number) => Math.round(n * 10) / 10

export interface RunStats {
  runs: number
  succeeded: number
  blocked: number
  /** Percent of runs that succeeded, or null with no runs. */
  successRate: number | null
  avgLatencyMs: number | null
  tokens: number
  /** Runs whose result a person has to review. */
  needReview: number
}

/** How the AI features have run: how many, how many succeeded or were blocked, how fast and how many tokens they used. */
export function runStats(runs: readonly RunLike[]): RunStats {
  const succeeded = runs.filter((r) => r.status === 'SUCCESS').length
  return {
    runs: runs.length,
    succeeded,
    blocked: runs.filter((r) => r.status === 'BLOCKED').length,
    successRate: runs.length === 0 ? null : round1((succeeded / runs.length) * 100),
    avgLatencyMs:
      runs.length === 0 ? null : Math.round(runs.reduce((n, r) => n + r.latencyMs, 0) / runs.length),
    tokens: runs.reduce((n, r) => n + r.tokensUsed, 0),
    needReview: runs.filter((r) => r.hitlReviewRequired).length,
  }
}

/** The runs and their figures for each feature, the busiest first. */
export function byFeature(runs: readonly RunLike[]): Array<{ feature: string } & RunStats> {
  const features = [...new Set(runs.map((r) => r.feature))]
  return features
    .map((feature) => ({ feature, ...runStats(runs.filter((r) => r.feature === feature)) }))
    .sort((a, b) => b.runs - a.runs || a.feature.localeCompare(b.feature))
}

/** "DOCUMENT_INTAKE_OCR_NLP" as "Document intake OCR NLP"; the AI_ prefix is left off. */
export function featureLabel(feature: string): string {
  const words = feature.replace(/^AI_/, '').toLowerCase().split('_').join(' ')
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(/\b(ocr|nlp)\b/g, (w) => w.toUpperCase())
}

export interface DraftStats {
  total: number
  approved: number
  /** Approved after a person rewrote them. */
  edited: number
  rejected: number
  blocked: number
  pending: number
  /** Percent of the decided drafts (approved or rejected) that were approved, or null when none is decided. */
  approvalRate: number | null
  /** Percent of the approved drafts a person rewrote first, or null when none is approved. */
  editRate: number | null
}

export function draftStats(drafts: readonly Pick<DraftRecord, 'reviewStatus'>[]): DraftStats {
  const count = (s: string) => drafts.filter((d) => d.reviewStatus === s).length
  const edited = count('EDITED_AND_APPROVED')
  const approved = count('APPROVED') + edited
  const rejected = count('REJECTED')
  const decided = approved + rejected
  return {
    total: drafts.length,
    approved,
    edited,
    rejected,
    blocked: count('BLOCKED_GUARDRAIL'),
    pending: count('PENDING_REVIEW'),
    approvalRate: decided === 0 ? null : round1((approved / decided) * 100),
    editRate: approved === 0 ? null : round1((edited / approved) * 100),
  }
}

/** The share of AI suggestions that people accepted, of those they answered. */
export function suggestionStats(suggestions: ReadonlyArray<{ status: string }>) {
  const count = (s: string) => suggestions.filter((x) => x.status === s).length
  const accepted = count('ACCEPTED')
  const answered = accepted + count('REJECTED') + count('OVERRIDDEN')
  return {
    total: suggestions.length,
    pending: count('PENDING'),
    accepted,
    rejected: count('REJECTED'),
    overridden: count('OVERRIDDEN'),
    expired: count('EXPIRED'),
    acceptanceRate: answered === 0 ? null : round1((accepted / answered) * 100),
  }
}
