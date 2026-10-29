'use client'

import {
  BanIcon,
  CheckCircle2Icon,
  EyeIcon,
  HourglassIcon,
  PhoneOffIcon,
  PlusIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  UnlockIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormDialog } from '@/features/super-admin/admin-ops/form-dialog'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName, userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { dncRows, overrideRows, type DncRow, type OverrideRow } from '@/mocks/admin-ops/compliance'

const ENTRY_STATUS = { ACTIVE: 'Restricted', RELEASED: 'Released' } as const
const EntryBadge = makeBadge(ENTRY_STATUS, { ACTIVE: 'danger', RELEASED: 'neutral' })
const REQUEST_STATUS = { PENDING: 'Pending review', APPROVED: 'Approved', REJECTED: 'Rejected' } as const
const RequestBadge = makeBadge(REQUEST_STATUS, {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
})
const LIST_LABEL = { FEDERAL: 'Federal list', STATE: 'State list', INTERNAL: 'Internal list' } as const
/** The channels an entry restricts. The internal list stops all outreach; the federal and state lists cover calls and texts. */
const channelsOf = (l: DncRow['listType']) =>
  l === 'INTERNAL' ? 'Calls, texts and email' : 'Calls and texts'

/**
 * Do-not-contact restrictions and the requests to override them. A restriction stops outreach; a request to override
 * needs a reviewer's decision. Only the tenant's own internal list can be released: federal and state entries are kept
 * by their owners. Nothing here sends a message, places a call or bypasses a restriction.
 */
export function DncOverridesPage({ crm }: { crm: CrmModule }) {
  const entries = useCollection<DncRow>('dnc-entries', dncRows)
  const requests = useCollection<OverrideRow>('dnc-overrides', overrideRows)
  const [newOpen, setNewOpen] = useState(false)
  const [toApprove, setToApprove] = useState<OverrideRow | null>(null)
  const [toReject, setToReject] = useState<OverrideRow | null>(null)
  const entryOf = (id: string) => entries.rows.find((e) => e.id === id)
  const pending = requests.rows.filter((r) => r.status === 'PENDING')
  const requestable = entries.rows.filter(
    (e) => e.status === 'ACTIVE' && !pending.some((r) => r.dncEntryId === e.id),
  )

  const approve = (r: OverrideRow) => {
    const entry = entryOf(r.dncEntryId)
    if (!entry || entry.listType !== 'INTERNAL') return
    requests.patch(r.id, {
      status: 'APPROVED',
      reviewedBy: userName(requests.actingUserId),
      reviewedAt: requests.now(),
      decisionNote: 'Approved after review (simulated).',
    })
    entries.patch(entry.id, { status: 'RELEASED', releasedAt: entries.now() })
    notify.success(
      'Override approved (simulated)',
      `${entry.phone} was released from the internal list in this session only.`,
    )
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="DNC & Outreach Overrides"
        description="Do-not-contact restrictions across tenants, and the requests to override them. Common to both CRMs. A restriction is a compliance control: nothing here sends a message or bypasses one."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'DNC & Outreach Overrides')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setNewOpen(true)} disabled={requestable.length === 0}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Request an override
          </Button>
        }
      />
      <Alert variant="destructive">
        <PhoneOffIcon aria-hidden />
        <AlertTitle>Restricted numbers must not be contacted</AlertTitle>
        <AlertDescription>
          An override needs a reviewer&apos;s approval. Federal and state entries cannot be overridden here,
          and a user cannot override a restriction alone.
        </AlertDescription>
      </Alert>
      <StatGrid>
        <StatCard
          label="Active restrictions"
          value={entries.rows.filter((e) => e.status === 'ACTIVE').length}
          hint="Outreach stopped"
          icon={BanIcon}
          valueClassName="text-destructive"
        />
        <StatCard
          label="Released"
          value={entries.rows.filter((e) => e.status === 'RELEASED').length}
          hint="No longer restricted"
          icon={UnlockIcon}
        />
        <StatCard
          label="Pending requests"
          value={pending.length}
          hint="Waiting for a reviewer"
          icon={HourglassIcon}
        />
        <StatCard
          label="Decided"
          value={requests.rows.filter((r) => r.status !== 'PENDING').length}
          hint="Approved or rejected"
          icon={CheckCircle2Icon}
        />
      </StatGrid>
      <Tabs defaultValue="restrictions" className="gap-4">
        <TabsList>
          <TabsTrigger value="restrictions">Restrictions</TabsTrigger>
          <TabsTrigger value="requests">Override requests ({requests.rows.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="restrictions">
          <ResourceView<DncRow>
            data={entries}
            noun="restrictions"
            caption="Do-not-contact restrictions"
            searchLabel="Search restrictions"
            searchPlaceholder="Search by number, tenant or source"
            searchText={(e) => `${e.phone} ${tenantName(e.tenantId)} ${e.source} ${e.id}`}
            rowLabel={(e) => e.phone}
            emptyIcon={BanIcon}
            dateFilter={{ label: 'Effective', value: (e) => e.addedAt }}
            sortValues={{
              added: (e) => Date.parse(e.addedAt),
              phone: (e) => e.phone,
              status: (e) => e.status,
              list: (e) => e.listType,
            }}
            initialSort={{ columnId: 'added', direction: 'desc' }}
            filters={[
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: optionsOf(ENTRY_STATUS),
                predicate: (e, v) => e.status === v,
              },
              {
                id: 'list',
                label: 'List',
                allLabel: 'All lists',
                options: optionsOf(LIST_LABEL),
                predicate: (e, v) => e.listType === v,
              },
            ]}
            columns={(view) => [
              {
                id: 'phone',
                header: 'Number',
                sortable: true,
                cell: (e) => (
                  <button
                    type="button"
                    className="text-primary text-left underline-offset-4 hover:underline"
                    onClick={() => view.open(e)}
                  >
                    {e.phone}
                  </button>
                ),
              },
              { id: 'list', header: 'List', sortable: true, cell: (e) => LIST_LABEL[e.listType] },
              {
                id: 'channel',
                header: 'Channels',
                hideBelow: 'lg',
                className: 'whitespace-normal',
                cell: (e) => channelsOf(e.listType),
              },
              { id: 'source', header: 'Source', hideBelow: 'md', cell: (e) => humanize(e.source) },
              {
                id: 'added',
                header: 'Effective',
                sortable: true,
                hideBelow: 'sm',
                cell: (e) => formatDate(e.addedAt),
              },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (e) => <EntryBadge value={e.status} />,
              },
            ]}
            actions={(e, view) => [
              { label: 'View restriction', icon: EyeIcon, onSelect: () => view.open(e) },
            ]}
            details={{
              title: (e) => (
                <>
                  <span>{e.phone}</span>
                  <EntryBadge value={e.status} />
                </>
              ),
              description: (e) => `${LIST_LABEL[e.listType]} · ${tenantName(e.tenantId)}`,
              body: (e) => {
                const history = requests.rows.filter((r) => r.dncEntryId === e.id)
                return (
                  <>
                    <DetailList
                      items={[
                        { label: 'Entry ID', value: <span className="font-mono text-xs">{e.id}</span> },
                        { label: 'Applies to', value: channelsOf(e.listType) },
                        { label: 'Source', value: humanize(e.source) },
                        {
                          label: 'Reason',
                          value:
                            e.source === 'SMS_STOP_KEYWORD'
                              ? 'The contact replied STOP'
                              : e.source === 'BULK_SCRUB'
                                ? 'Matched in a bulk scrub'
                                : 'Added by hand',
                        },
                        { label: 'Effective', value: formatDateTime(e.addedAt) },
                        { label: 'Added by', value: e.addedBy },
                        {
                          label: 'Released',
                          value: e.releasedAt ? formatDateTime(e.releasedAt) : 'Not released',
                        },
                      ]}
                    />
                    <p className="text-sm font-medium">Override requests ({history.length})</p>
                    {history.length === 0 ? (
                      <p className="text-muted-foreground text-sm">None.</p>
                    ) : (
                      <ul className="flex flex-col gap-1 text-sm">
                        {history.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              {formatDate(r.requestedAt)} by {r.requestedBy}
                            </span>
                            <RequestBadge value={r.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )
              },
            }}
          />
        </TabsContent>
        <TabsContent value="requests">
          <ResourceView<OverrideRow>
            data={requests}
            noun="requests"
            caption="Outreach override requests"
            searchLabel="Search requests"
            searchPlaceholder="Search by requester, reason or number"
            searchText={(r) =>
              `${r.requestedBy} ${r.reason} ${entryOf(r.dncEntryId)?.phone ?? ''} ${r.id} ${r.decisionNote}`
            }
            rowLabel={(r) => r.id}
            emptyIcon={HourglassIcon}
            dateFilter={{ label: 'Requested', value: (r) => r.requestedAt }}
            sortValues={{
              at: (r) => Date.parse(r.requestedAt),
              status: (r) => r.status,
              by: (r) => r.requestedBy,
            }}
            initialSort={{ columnId: 'at', direction: 'desc' }}
            filters={[
              {
                id: 'status',
                label: 'Decision',
                allLabel: 'Any decision',
                options: optionsOf(REQUEST_STATUS),
                predicate: (r, v) => r.status === v,
              },
            ]}
            columns={(view) => [
              { id: 'at', header: 'Requested', sortable: true, cell: (r) => formatDate(r.requestedAt) },
              {
                id: 'number',
                header: 'Number',
                cell: (r) => (
                  <button
                    type="button"
                    className="text-primary text-left underline-offset-4 hover:underline"
                    onClick={() => view.open(r)}
                  >
                    {entryOf(r.dncEntryId)?.phone ?? r.dncEntryId}
                  </button>
                ),
              },
              {
                id: 'by',
                header: 'Requested by',
                sortable: true,
                hideBelow: 'md',
                cell: (r) => r.requestedBy,
              },
              {
                id: 'reason',
                header: 'Reason',
                hideBelow: 'lg',
                className: 'max-w-64 whitespace-normal',
                cell: (r) => <span className="line-clamp-2">{r.reason}</span>,
              },
              {
                id: 'status',
                header: 'Decision',
                sortable: true,
                cell: (r) => <RequestBadge value={r.status} />,
              },
            ]}
            actions={(r, view) => {
              const entry = entryOf(r.dncEntryId)
              const list = [{ label: 'View request', icon: EyeIcon, onSelect: () => view.open(r) }]
              if (r.status !== 'PENDING') return list
              const external = entry !== undefined && entry.listType !== 'INTERNAL'
              return [
                ...list,
                {
                  label: external ? 'Cannot approve: federal or state entry' : 'Approve',
                  icon: ThumbsUpIcon,
                  separated: true,
                  disabled: external,
                  onSelect: () => setToApprove(r),
                },
                { label: 'Reject', icon: ThumbsDownIcon, destructive: true, onSelect: () => setToReject(r) },
              ]
            }}
            details={{
              title: (r) => (
                <>
                  <span>{entryOf(r.dncEntryId)?.phone ?? r.id}</span>
                  <RequestBadge value={r.status} />
                </>
              ),
              description: (r) => `${r.id} · ${tenantName(r.tenantId)}`,
              body: (r) => (
                <DetailList
                  items={[
                    { label: 'Requested by', value: r.requestedBy },
                    { label: 'Requested', value: formatDateTime(r.requestedAt) },
                    { label: 'Reason', value: r.reason },
                    {
                      label: 'List',
                      value: entryOf(r.dncEntryId) ? LIST_LABEL[entryOf(r.dncEntryId)!.listType] : 'Unknown',
                    },
                    { label: 'Reviewed by', value: r.reviewedBy ?? 'Not reviewed' },
                    {
                      label: 'Reviewed',
                      value: r.reviewedAt ? formatDateTime(r.reviewedAt) : 'Not reviewed',
                    },
                    { label: 'Decision note', value: r.decisionNote || 'None' },
                  ]}
                />
              ),
            }}
          />
        </TabsContent>
      </Tabs>
      <FormDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        title="Request an override"
        description="A reviewer has to approve it. The request alone does not release the number."
        fields={[
          {
            name: 'entry',
            label: 'Restricted number',
            type: 'select',
            required: true,
            options: requestable.map((e) => ({
              value: e.id,
              label: `${e.phone} (${LIST_LABEL[e.listType]})`,
            })),
          },
          {
            name: 'reason',
            label: 'Reason',
            type: 'textarea',
            required: true,
            validate: (v) =>
              String(v).trim().length < 10 ? 'Give a reason of at least 10 characters' : null,
          },
        ]}
        initial={{ entry: '', reason: '' }}
        submitLabel="Submit request"
        onSubmit={(values) => {
          const entry = entryOf(String(values.entry))
          if (!entry) return
          requests.add({
            id: requests.nextId('dnc_release'),
            tenantId: entry.tenantId,
            dncEntryId: entry.id,
            requestedBy: userName(requests.actingUserId),
            reviewedBy: null,
            status: 'PENDING',
            reason: String(values.reason).trim(),
            decisionNote: '',
            requestedAt: requests.now(),
            reviewedAt: null,
          })
          notify.success(
            'Request submitted',
            'It is pending review. The number stays restricted until a reviewer approves it.',
          )
        }}
      />
      <FormDialog
        open={toReject !== null}
        onOpenChange={(open) => !open && setToReject(null)}
        title="Reject this request"
        description="The requester sees the decision note."
        fields={[{ name: 'note', label: 'Decision note', type: 'textarea', required: true }]}
        initial={{ note: '' }}
        submitLabel="Reject request"
        onSubmit={(values) => {
          if (!toReject) return
          requests.patch(toReject.id, {
            status: 'REJECTED',
            reviewedBy: userName(requests.actingUserId),
            reviewedAt: requests.now(),
            decisionNote: String(values.note).trim(),
          })
          notify.success('Request rejected', 'The number stays restricted.')
        }}
      />
      <ConfirmDialog
        open={toApprove !== null}
        onOpenChange={(open) => !open && setToApprove(null)}
        title="Approve this override?"
        description="This simulates releasing the number from the internal list in this tab. No message is sent and no federal or state list is touched. A real release would also need fresh consent."
        confirmLabel="Approve override"
        onConfirm={() => toApprove && approve(toApprove)}
      />
    </div>
  )
}
