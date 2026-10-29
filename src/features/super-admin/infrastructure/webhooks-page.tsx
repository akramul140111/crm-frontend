'use client'

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  WebhookIcon,
} from 'lucide-react'
import { useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { FormDialog, type FormValues } from '@/features/super-admin/admin-ops/form-dialog'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import {
  WEBHOOK_EVENTS,
  deliveryRows,
  samplePayload,
  webhookRows,
  type DeliveryRow,
  type WebhookRow,
  type WebhookStatus,
} from '@/mocks/admin-ops/infra'

const STATUS: Record<WebhookStatus, string> = { ACTIVE: 'Active', FAILING: 'Failing', DISABLED: 'Disabled' }
const StatusBadge = makeBadge(STATUS, { ACTIVE: 'success', FAILING: 'danger', DISABLED: 'neutral' })
const DELIVERY: Record<DeliveryRow['status'], string> = {
  SUCCESS: 'Succeeded',
  FAILED: 'Failed',
  RETRYING: 'Retrying',
}
const DeliveryBadge = makeBadge(DELIVERY, { SUCCESS: 'success', FAILED: 'danger', RETRYING: 'warning' })

/**
 * Webhook endpoints, common to both CRMs. Endpoints are fictional and nothing is ever sent: "Send test delivery" adds a
 * simulated record with a synthetic payload. Signing secrets are held as vault references and never shown.
 */
export function WebhooksPage({ crm }: { crm: CrmModule }) {
  const hooks = useCollection<WebhookRow>('webhooks', webhookRows)
  const deliveries = useCollection<DeliveryRow>('webhook-deliveries', deliveryRows)
  const [form, setForm] = useState<{ row: WebhookRow | null } | null>(null)
  const rows = hooks.rows

  const test = (w: WebhookRow) => {
    const ok = w.status === 'ACTIVE'
    deliveries.add({
      id: deliveries.nextId(`${w.id}_test`),
      webhookId: w.id,
      event: w.events[0] ?? 'test.ping',
      status: ok ? 'SUCCESS' : 'FAILED',
      responseCode: ok ? 200 : w.status === 'DISABLED' ? 0 : 503,
      attempt: 1,
      at: deliveries.now(),
      durationMs: ok ? 140 : 0,
      test: true,
    })
    if (ok) hooks.patch(w.id, { lastDeliveryAt: hooks.now() })
    if (ok)
      notify.success(
        'Test delivery recorded (simulated)',
        'A synthetic payload was added to the history. Nothing was sent.',
      )
    else
      notify.error(
        w.status === 'DISABLED' ? 'Webhook is disabled' : 'Test delivery failed (simulated)',
        w.status === 'DISABLED' ? 'Enable it before testing.' : 'The endpoint is failing in the sample data.',
      )
  }
  const submit = (values: FormValues) => {
    const editing = form?.row ?? null
    const common = {
      name: String(values.name).trim(),
      url: String(values.url).trim(),
      events: values.events as string[],
      direction: values.direction as WebhookRow['direction'],
      status: values.status as WebhookStatus,
    }
    if (editing) {
      hooks.patch(editing.id, common)
      notify.success('Webhook saved', `${common.name} was changed in this session only.`)
    } else {
      hooks.add({
        id: hooks.nextId('webhook'),
        ...common,
        consecutiveFailures: 0,
        lastDeliveryAt: null,
        createdAt: hooks.now(),
        createdBy: 'You',
        tenantId: null,
      })
      notify.success('Webhook created', 'It exists in this session only. Nothing is sent to it.')
    }
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Webhooks"
        description="Outgoing and incoming webhook endpoints with their subscribed events and delivery history. Common to both CRMs. Endpoints are fictional and nothing is sent."
        crumbs={sectionCrumbs(crm, 'Infrastructure & Settings', 'Webhooks')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setForm({ row: null })}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New webhook
          </Button>
        }
      />
      <StatGrid>
        <StatCard label="Webhooks" value={rows.length} hint="Outgoing and incoming" icon={WebhookIcon} />
        <StatCard
          label="Active"
          value={rows.filter((w) => w.status === 'ACTIVE').length}
          hint="Delivering"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Failing"
          value={rows.filter((w) => w.status === 'FAILING').length}
          hint="Repeated failures"
          icon={AlertTriangleIcon}
          valueClassName={rows.some((w) => w.status === 'FAILING') ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Deliveries"
          value={deliveries.rows.length}
          hint={`${deliveries.rows.filter((d) => d.status !== 'SUCCESS').length} failed or retrying`}
          icon={SendIcon}
        />
      </StatGrid>
      <ResourceView<WebhookRow>
        data={hooks}
        noun="webhooks"
        caption="Webhook endpoints"
        searchLabel="Search webhooks"
        searchPlaceholder="Search by name, address or event"
        searchText={(w) => `${w.name} ${w.url} ${w.events.join(' ')}`}
        rowLabel={(w) => w.name}
        emptyIcon={WebhookIcon}
        sortValues={{
          name: (w) => w.name,
          status: (w) => w.status,
          created: (w) => Date.parse(w.createdAt),
          last: (w) => (w.lastDeliveryAt ? Date.parse(w.lastDeliveryAt) : 0),
        }}
        initialSort={{ columnId: 'name', direction: 'asc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(STATUS),
            predicate: (w, v) => w.status === v,
          },
          {
            id: 'direction',
            label: 'Direction',
            allLabel: 'Both directions',
            options: [
              { value: 'OUTGOING', label: 'Outgoing' },
              { value: 'INCOMING', label: 'Incoming' },
            ],
            predicate: (w, v) => w.direction === v,
          },
          {
            id: 'event',
            label: 'Event',
            allLabel: 'Any event',
            options: WEBHOOK_EVENTS.map((e) => ({ value: e, label: e })),
            predicate: (w, v) => w.events.includes(v),
          },
        ]}
        columns={(view) => [
          {
            id: 'name',
            header: 'Webhook',
            sortable: true,
            className: 'whitespace-normal',
            cell: (w) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(w)}
                >
                  {w.name}
                </button>
                <span className="text-muted-foreground text-xs break-all">{w.url}</span>
              </div>
            ),
          },
          { id: 'direction', header: 'Direction', hideBelow: 'md', cell: (w) => humanize(w.direction) },
          {
            id: 'events',
            header: 'Events',
            hideBelow: 'lg',
            className: 'whitespace-normal',
            cell: (w) => `${w.events.length} subscribed`,
          },
          { id: 'status', header: 'Status', sortable: true, cell: (w) => <StatusBadge value={w.status} /> },
          {
            id: 'last',
            header: 'Last delivery',
            sortable: true,
            hideBelow: 'sm',
            cell: (w) => (w.lastDeliveryAt ? formatDateTime(w.lastDeliveryAt) : 'Never'),
          },
        ]}
        actions={(w, view) => [
          { label: 'View webhook', icon: EyeIcon, onSelect: () => view.open(w) },
          { label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ row: w }) },
          { label: 'Send test delivery', icon: SendIcon, separated: true, onSelect: () => test(w) },
          w.status === 'DISABLED'
            ? {
                label: 'Enable',
                icon: CheckCircle2Icon,
                onSelect: () => {
                  hooks.patch(w.id, { status: 'ACTIVE', consecutiveFailures: 0 })
                  notify.success('Webhook enabled', 'Changed in this session only.')
                },
              }
            : {
                label: 'Disable',
                icon: AlertTriangleIcon,
                destructive: true,
                onSelect: () => {
                  hooks.patch(w.id, { status: 'DISABLED' })
                  notify.success('Webhook disabled', 'Changed in this session only.')
                },
              },
        ]}
        details={{
          title: (w) => (
            <>
              <span>{w.name}</span>
              <StatusBadge value={w.status} />
            </>
          ),
          description: (w) => `${humanize(w.direction)} · ${w.id}`,
          body: (w) => {
            const history = deliveries.rows
              .filter((d) => d.webhookId === w.id)
              .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
            return (
              <>
                <DetailList
                  items={[
                    { label: 'Address', value: <span className="font-mono text-xs break-all">{w.url}</span> },
                    { label: 'Created', value: `${formatDateTime(w.createdAt)} by ${w.createdBy}` },
                    { label: 'Consecutive failures', value: w.consecutiveFailures },
                    {
                      label: 'Last delivery',
                      value: w.lastDeliveryAt ? formatDateTime(w.lastDeliveryAt) : 'Never',
                    },
                    { label: 'Signing secret', value: 'Held in a vault reference. Never shown.' },
                  ]}
                />
                <DetailsSection title="Subscribed events">
                  <div className="flex flex-wrap gap-2">
                    {w.events.map((e) => (
                      <Badge key={e} variant="secondary">
                        {e}
                      </Badge>
                    ))}
                  </div>
                </DetailsSection>
                <DetailsSection title="Example payload (synthetic)">
                  <pre
                    className="bg-muted overflow-x-auto rounded-lg p-3 text-xs"
                    aria-label="Example payload"
                  >
                    {samplePayload(w.events[0] ?? 'test.ping')}
                  </pre>
                </DetailsSection>
                <DetailsSection title={`Delivery history (${history.length})`}>
                  {history.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No deliveries yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-2" aria-label="Delivery history">
                      {history.slice(0, 8).map((d) => (
                        <li
                          key={d.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                        >
                          <span>
                            {formatDateTime(d.at)} · {d.event}
                            {d.test ? ' (test)' : ''}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="text-muted-foreground text-xs">
                              {d.responseCode || 'no response'} · try {d.attempt}
                            </span>
                            <DeliveryBadge value={d.status} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </DetailsSection>
                <Alert>
                  <AlertDescription>
                    Fictional endpoint. Nothing is ever sent from this page.
                  </AlertDescription>
                </Alert>
              </>
            )
          },
          footer: (w) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setForm({ row: w })}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit
              </Button>
              <Button onClick={() => test(w)}>
                <SendIcon data-icon="inline-start" aria-hidden />
                Send test delivery
              </Button>
            </div>
          ),
        }}
      />
      <FormDialog
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
        title={form?.row ? `Edit ${form.row.name}` : 'New webhook'}
        description="A fictional endpoint. Saved in this session only; nothing is sent to it."
        fields={[
          {
            name: 'name',
            label: 'Label',
            type: 'text',
            required: true,
            validate: (v) => (String(v).trim().length > 80 ? 'Use 80 characters or fewer' : null),
          },
          {
            name: 'url',
            label: 'Endpoint address',
            type: 'url',
            required: true,
            help: 'Must start with https://',
          },
          {
            name: 'direction',
            label: 'Direction',
            type: 'select',
            required: true,
            options: [
              { value: 'OUTGOING', label: 'Outgoing' },
              { value: 'INCOMING', label: 'Incoming' },
            ],
          },
          {
            name: 'events',
            label: 'Events',
            type: 'multi',
            required: true,
            options: WEBHOOK_EVENTS.map((e) => ({ value: e, label: e })),
          },
          { name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(STATUS) },
        ]}
        initial={{
          name: form?.row?.name ?? '',
          url: form?.row?.url ?? '',
          direction: form?.row?.direction ?? 'OUTGOING',
          events: form?.row?.events ?? [],
          status: form?.row?.status ?? 'ACTIVE',
        }}
        submitLabel={form?.row ? 'Save changes' : 'Create webhook'}
        onSubmit={submit}
      />
    </div>
  )
}
