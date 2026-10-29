import type { CrmModule } from '@/lib/crm-module'
import { ago, dayOffset } from '@/mocks/communication/build'
import type {
  CallLog,
  Campaign,
  Contact,
  FollowUp,
  Playbook,
  Sequence,
  StepChannel,
  Template,
} from '@/mocks/communication/types'

type When = readonly [days: number, hours?: number, minutes?: number]

export const zeroMetrics = {
  recipients: 0,
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  replied: 0,
  bounced: 0,
  unsubscribed: 0,
  suppressed: 0,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Small constructors for the hand-written seeds of one CRM. Every id starts with the CRM's `prefix`. */
export function seedHelpers(crm: CrmModule, prefix: string) {
  const ct = (n: number) => `${prefix}_ct_${pad(n)}`
  const tid = (n: number) => `${prefix}_tpl_${pad(n)}`

  const contact = (
    n: number,
    tenantId: string,
    fullName: string,
    email: string,
    phone: string,
    timezone: string,
    role: string,
    record: Contact['record'],
    ownerUserId: string,
  ): Contact => ({
    id: ct(n),
    crm,
    tenantId,
    fullName,
    firstName: fullName.split(' ')[0],
    email,
    phone,
    timezone,
    role,
    record,
    ownerUserId,
  })

  const call = (
    n: number,
    contactN: number,
    direction: CallLog['direction'],
    assigneeUserId: string,
    disposition: CallLog['disposition'],
    at: When,
    durationSeconds: number,
    extra: Partial<Pick<CallLog, 'recording' | 'summary' | 'blockReason'>> = {},
  ): CallLog => ({
    id: `${prefix}_call_${pad(n)}`,
    crm,
    contactId: ct(contactN),
    direction,
    assigneeUserId,
    disposition,
    startedAt: ago(at[0], at[1] ?? 0, at[2] ?? 0),
    durationSeconds,
    recording: extra.recording ?? null,
    summary: extra.summary ?? null,
    blockReason: extra.blockReason ?? null,
    simulated: false,
  })

  const recording = (durationSeconds: number, consentEventId: string | null, retentionDays: number) => ({
    durationSeconds,
    consentEventId,
    disclosurePlayed: true,
    retentionUntil: ago(-retentionDays),
  })

  const template = (
    n: number,
    channel: Template['channel'],
    category: string,
    name: string,
    subject: string | null,
    body: string,
    opts: Partial<Pick<Template, 'isSnippet' | 'approvedForAiUse' | 'status'>> & {
      updated: number
      by: string
    },
  ): Template => ({
    id: tid(n),
    crm,
    channel,
    category,
    name,
    subject,
    body,
    isSnippet: opts.isSnippet ?? false,
    approvedForAiUse: opts.approvedForAiUse ?? false,
    status: opts.status ?? 'ACTIVE',
    updatedAt: ago(opts.updated),
    updatedByUserId: opts.by,
  })

  const step = (
    seq: string,
    order: number,
    channel: StepChannel,
    delayHours: number,
    templateId: string | null,
  ) => ({
    id: `${seq}_s${order}`,
    order,
    channel,
    delayHours,
    templateId,
    createsTask: channel === 'CALL',
  })

  const sequence = (
    n: number,
    name: string,
    description: string,
    status: Sequence['status'],
    exitOnReply: boolean,
    steps: Sequence['steps'],
    enrollments: Sequence['enrollments'],
    created: number,
    updated: number,
    by: string,
  ): Sequence => ({
    id: `${prefix}_seq_${pad(n)}`,
    crm,
    name,
    description,
    status,
    exitOnReply,
    respectsCallWindow: true,
    steps,
    enrollments,
    createdByUserId: by,
    createdAt: ago(created),
    updatedAt: ago(updated),
  })

  const campaignStep = (
    cmp: string,
    order: number,
    delayHours: number,
    templateId: string | null,
    condition: string | null = null,
  ) => ({
    id: `${cmp}_s${order}`,
    order,
    triggerType: condition ? ('EVENT' as const) : ('TIME_DELAY' as const),
    delayHours,
    condition,
    templateId,
  })

  const campaign = (
    n: number,
    name: string,
    campaignType: Campaign['campaignType'],
    channel: Campaign['channel'],
    audience: string,
    audienceSize: number,
    status: Campaign['status'],
    steps: Campaign['steps'],
    startDays: number | null,
    endDays: number | null,
    metrics: Campaign['metrics'],
    by: string,
  ): Campaign => ({
    id: `${prefix}_cmp_${pad(n)}`,
    crm,
    name,
    campaignType,
    channel,
    audience,
    audienceSize,
    status,
    steps,
    startAt: startDays === null ? null : ago(startDays),
    endAt: endDays === null ? null : ago(endDays),
    metrics,
    createdByUserId: by,
    createdAt: ago(Math.max(startDays ?? 0, 0) + 12),
  })

  /**
   * The follow-ups a playbook gives to closed files. A step already past is completed, except where `skip` or
   * `leaveOpen` say otherwise; a step in the future is scheduled.
   */
  const followUpsFor = (
    playbook: Playbook,
    contacts: readonly Contact[],
    files: readonly { contact: number; closedDaysAgo: number; by: string }[],
    options: {
      done: Record<string, string>
      skip?: { contact: number; step: string; why: string }[]
      leaveOpen?: { contact: number; step: string }[]
    },
  ): FollowUp[] => {
    const out: FollowUp[] = []
    for (const file of files) {
      const owner = contacts.find((c) => c.id === ct(file.contact))
      if (!owner) continue
      for (const s of playbook.steps) {
        const dueDaysAgo = file.closedDaysAgo - s.offsetDays
        const skip = options.skip?.find((k) => k.contact === file.contact && k.step === s.key)
        const open = options.leaveOpen?.some((k) => k.contact === file.contact && k.step === s.key)
        const completed = dueDaysAgo > 0 && !skip && !open
        const history: FollowUp['history'] = [
          {
            at: ago(file.closedDaysAgo),
            byUserId: null,
            text: `Scheduled by the ${playbook.name.toLowerCase()}.`,
          },
        ]
        if (skip) history.push({ at: ago(dueDaysAgo), byUserId: file.by, text: `Skipped: ${skip.why}` })
        else if (completed)
          history.push({
            at: ago(Math.max(dueDaysAgo - 1, 0)),
            byUserId: file.by,
            text: options.done[s.key] ?? 'Completed.',
          })
        out.push({
          id: `${prefix}_fu_${file.contact}_${s.key.toLowerCase()}`,
          crm,
          playbookId: playbook.id,
          contactId: ct(file.contact),
          recordLabel: owner.record?.label ?? 'Closed file',
          closedOn: dayOffset(-file.closedDaysAgo),
          stepKey: s.key,
          label: s.label,
          channel: s.channel,
          templateId: s.templateId,
          dueOn: dayOffset(-dueDaysAgo),
          status: skip ? 'SKIPPED' : completed ? 'COMPLETED' : 'SCHEDULED',
          assigneeUserId: file.by,
          note: skip ? skip.why : '',
          history,
        })
      }
    }
    return out
  }

  return { ct, tid, contact, call, recording, template, step, sequence, campaignStep, campaign, followUpsFor }
}
