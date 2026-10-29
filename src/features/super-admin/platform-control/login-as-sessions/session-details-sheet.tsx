'use client'

import { TriangleAlertIcon } from 'lucide-react'
import { DetailList } from '@/components/admin/detail-list'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { SessionStatusBadge } from '@/features/super-admin/platform-control/login-as-sessions/session-status-badge'
import {
  attentionReasons,
  formatSessionDuration,
  sessionTimeline,
  targetName,
} from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  roleName,
  tenantName,
  userName,
  userRecord,
} from '@/features/super-admin/platform-control/shared/lookups'
import type { LoginAsSession } from '@/mocks/platform-control/types'

/** Everything known about one Login As session. Read-only, apart from ending a session that is still active. */
export function SessionDetailsSheet({
  session,
  open,
  onOpenChange,
  onEnd,
}: {
  session: LoginAsSession | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEnd: (session: LoginAsSession) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {session && <Content session={session} onEnd={onEnd} />}
      </SheetContent>
    </Sheet>
  )
}

function Content({ session, onEnd }: { session: LoginAsSession; onEnd: (session: LoginAsSession) => void }) {
  const reasons = attentionReasons(session)
  const target = userRecord(session.targetUserId)
  const timeline = sessionTimeline(session)

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm">{session.id}</span>
          <SessionStatusBadge status={session.status} />
        </SheetTitle>
        <SheetDescription>
          {userName(session.adminUserId)} used Login As for {targetName(session)}. This is a record only: it
          cannot be used to sign in as anyone.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-6 px-4 pb-4">
        {reasons.length > 0 && (
          <Alert>
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>Needs attention</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <section className="flex flex-col gap-3" aria-labelledby="session-info">
          <h2 id="session-info" className="text-base">
            Session
          </h2>
          <DetailList
            items={[
              { label: 'CRM product', value: <CrmBadge crm={session.crm} /> },
              { label: 'Acting administrator', value: userName(session.adminUserId) },
              {
                label: 'Target user',
                value: `${targetName(session)}${target ? `, ${roleName(target.roleId)}` : ''}`,
              },
              { label: 'Target tenant', value: tenantName(session.targetTenantId) },
              { label: 'Started', value: formatDateTime(session.startedAt) },
              { label: 'Ended', value: session.endedAt ? formatDateTime(session.endedAt) : 'Still active' },
              { label: 'Duration', value: formatSessionDuration(session) },
              { label: 'Actions performed', value: String(session.actionsPerformed) },
              { label: 'IP address', value: <span className="font-mono text-xs">{session.ipAddress}</span> },
              { label: 'Support ticket', value: session.supportTicketId ?? 'None linked' },
              ...(session.endedByUserId
                ? [{ label: 'Ended by', value: userName(session.endedByUserId) }]
                : []),
            ]}
          />
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="text-muted-foreground text-xs">Reason</span>
            <span>{session.reason}</span>
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="session-activity">
          <h2 id="session-activity" className="text-base">
            Activity
          </h2>
          <ol className="border-border relative flex flex-col gap-4 border-l pl-5">
            {timeline.map((entry) => (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden
                  className="bg-primary ring-background absolute top-1.5 -left-[1.6rem] size-2 rounded-full ring-4"
                />
                <p className="text-sm font-medium">{entry.title}</p>
                <p className="text-muted-foreground text-xs">{formatDateTime(entry.at)}</p>
                {entry.detail && <p className="text-muted-foreground mt-0.5 text-sm">{entry.detail}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      {session.status === 'ACTIVE' && (
        <SheetFooter>
          <Button variant="destructive" onClick={() => onEnd(session)}>
            End session
          </Button>
        </SheetFooter>
      )}
    </>
  )
}
