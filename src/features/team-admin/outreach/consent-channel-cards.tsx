'use client'

import { MailIcon, MessageSquareTextIcon, VoicemailIcon, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { buildConsentRows } from '@/features/super-admin/communication/consent/consent-model'
import { formatNumber } from '@/features/super-admin/communication/shared/format'
import { CONSENT_STATE_LABEL } from '@/features/super-admin/communication/shared/labels'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import {
  CHANNEL_PAGES,
  CONSENT_STATES,
  channelBreakdown,
} from '@/features/team-admin/outreach/consent-channel-model'
import { StackedBar } from '@/features/team-admin/outreach/detail-ui'
import {
  CONSENT_CHANNEL_SLUGS,
  consentChannelHref,
  type ConsentChannelSlug,
} from '@/features/team-admin/outreach/outreach-hrefs'
import type { CrmModule } from '@/lib/crm-module'
import { communicationNow } from '@/redux/communication/clock'
import type { ConsentState } from '@/redux/communication/rules'

export const CHANNEL_ICON: Record<ConsentChannelSlug, LucideIcon> = {
  sms: MessageSquareTextIcon,
  email: MailIcon,
  voicemail: VoicemailIcon,
}

/** The background of each state in a bar, and the dot in front of it in the legend. */
export const STATE_TONE: Record<ConsentState, string> = {
  GRANTED: 'bg-success',
  REVOKED: 'bg-destructive',
  EXPIRED: 'bg-warning',
  PENDING: 'bg-info',
  UNKNOWN: 'bg-muted-foreground/40',
}

/**
 * Three cards above the consent tables: how many contacts have granted consent for SMS, email and voicemail, out of all
 * the contacts of the organization in this CRM, with the other states beside it and a link to the full list.
 */
export function ChannelConsentCards({ crm }: { crm: CrmModule }) {
  const { data } = useCommunication(crm)
  const rows = useMemo(() => buildConsentRows(data, communicationNow()), [data])

  return (
    <section aria-label="Consent by channel" className="grid gap-4 md:grid-cols-3">
      {CONSENT_CHANNEL_SLUGS.map((slug) => {
        const info = CHANNEL_PAGES[slug]
        const b = channelBreakdown(rows, info.channel)
        const Icon = CHANNEL_ICON[slug]
        return (
          <Card key={slug} className="gap-4 p-5" data-slot="consent-channel-card" data-channel={slug}>
            <div className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                <Icon aria-hidden className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col">
                <h2 className="font-heading text-base">{info.title}</h2>
                <p className="text-muted-foreground text-xs">
                  {slug === 'voicemail' ? 'Calls and voicemail' : 'Granted'}
                </p>
              </div>
            </div>
            <p className="flex items-baseline gap-2">
              <span className="text-4xl leading-none font-semibold tabular-nums">
                {formatNumber(b.counts.GRANTED)}
              </span>
              <span className="text-muted-foreground text-sm">
                of {formatNumber(b.total)} contacts
                {b.grantedPct !== null && ` · ${b.grantedPct}%`}
              </span>
            </p>
            <StackedBar
              label={`${info.title}`}
              segments={CONSENT_STATES.map((state) => ({
                key: state,
                label: CONSENT_STATE_LABEL[state],
                count: b.counts[state],
                tone: STATE_TONE[state],
              }))}
            />
            <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {CONSENT_STATES.map((state) => (
                <li key={state} className="flex items-center gap-1.5">
                  <span aria-hidden className={`size-2 rounded-full ${STATE_TONE[state]}`} />
                  {CONSENT_STATE_LABEL[state]}{' '}
                  <span className="text-foreground tabular-nums">{b.counts[state]}</span>
                </li>
              ))}
            </ul>
            <Link
              href={consentChannelHref(crm, slug)}
              aria-label={`View ${info.title} list`}
              className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-fit' })}
            >
              View list
            </Link>
          </Card>
        )
      })}
    </section>
  )
}
