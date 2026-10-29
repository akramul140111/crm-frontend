'use client'

import { LockIcon, RotateCcwIcon, SaveIcon, Undo2Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDate, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { settingRows, type SettingRow, type SettingValue } from '@/mocks/admin-ops/settings'

type Draft = Record<string, string | boolean>
type Kind = 'bool' | 'number' | 'window' | 'list' | 'text'

interface Rule {
  kind: Kind
  min?: number
  max?: number
  unit?: string
}

/** How each documented setting is edited, with the limits the form enforces. These are form limits, not business rules. */
const RULES: Record<string, Rule> = {
  'mfa.requiredForAdmins': { kind: 'bool' },
  'session.idleTimeoutMinutes': { kind: 'number', min: 5, max: 480, unit: 'minutes' },
  'impersonation.requireReason': { kind: 'bool' },
  'queries.requireTenantScope': { kind: 'bool' },
  'rateLimiter.defaultRequestsPerMinute': {
    kind: 'number',
    min: 1,
    max: 100000,
    unit: 'requests per minute',
  },
  'uploads.maxFileSizeMb': { kind: 'number', min: 1, max: 1000, unit: 'MB' },
  'auditLog.appendOnly': { kind: 'bool' },
  'consent.mandatoryCheckBeforeOutreach': { kind: 'bool' },
  'callWindow.defaultLocalHours': { kind: 'window' },
  'ai.guardrails.blockRateQuotes': { kind: 'bool' },
  'ai.guardrails.blockUnderwritingDecisions': { kind: 'bool' },
  'ai.guardrails.blockLegalAdvice': { kind: 'bool' },
  'billing.downgradeMode': { kind: 'text' },
  'advanceCredit.alertThresholdsPercent': { kind: 'list', min: 1, max: 100 },
}

const GROUPS: { id: string; label: string; description: string; categories: string[] }[] = [
  {
    id: 'security',
    label: 'Security and sessions',
    description: 'Sign-in and session rules for platform accounts.',
    categories: ['SECURITY'],
  },
  {
    id: 'data',
    label: 'Data and API',
    description: 'Tenant isolation, API rate limits and upload size.',
    categories: ['DATA_ISOLATION', 'API'],
  },
  {
    id: 'compliance',
    label: 'Audit and compliance',
    description: 'Audit logging, consent checks and the default calling window.',
    categories: ['AUDIT', 'COMPLIANCE'],
  },
  {
    id: 'ai',
    label: 'AI governance',
    description: 'The guardrails every AI model must respect.',
    categories: ['AI_GOVERNANCE'],
  },
  {
    id: 'billing',
    label: 'Billing',
    description: 'What happens to a tenant that downgrades, and credit alerts.',
    categories: ['BILLING'],
  },
]

const initialOf = (row: SettingRow): Draft => {
  const rule = RULES[row.key]
  const v = row.value
  if (rule?.kind === 'window' && typeof v === 'object' && !Array.isArray(v))
    return { [`${row.key}.start`]: v.start, [`${row.key}.end`]: v.end }
  if (rule?.kind === 'list' && Array.isArray(v)) return { [row.key]: v.join(', ') }
  return { [row.key]: typeof v === 'boolean' ? v : String(v) }
}
const draftOf = (rows: readonly SettingRow[]): Draft => Object.assign({}, ...rows.map(initialOf))

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function valueOf(row: SettingRow, draft: Draft): SettingValue {
  const rule = RULES[row.key]
  if (rule?.kind === 'bool') return draft[row.key] === true
  if (rule?.kind === 'number') return Number(draft[row.key])
  if (rule?.kind === 'window')
    return { start: String(draft[`${row.key}.start`]), end: String(draft[`${row.key}.end`]) }
  if (rule?.kind === 'list')
    return String(draft[row.key])
      .split(',')
      .map((n) => Number(n.trim()))
  return String(draft[row.key])
}

export function validateSetting(row: SettingRow, draft: Draft): string | null {
  const rule = RULES[row.key]
  if (!rule) return null
  if (rule.kind === 'number') {
    const text = String(draft[row.key]).trim()
    const n = Number(text)
    if (text === '' || !Number.isFinite(n) || !Number.isInteger(n)) return 'Enter a whole number'
    if (rule.min !== undefined && n < rule.min) return `Use ${rule.min} or more`
    if (rule.max !== undefined && n > rule.max) return `Use ${rule.max} or less`
  }
  if (rule.kind === 'window') {
    const start = String(draft[`${row.key}.start`])
    const end = String(draft[`${row.key}.end`])
    if (!TIME.test(start) || !TIME.test(end)) return 'Use the form 08:00'
    if (end <= start) return 'The end time must be after the start time'
  }
  if (rule.kind === 'list') {
    const parts = String(draft[row.key])
      .split(',')
      .map((p) => p.trim())
    const nums = parts.map(Number)
    if (
      parts.some((p) => p === '') ||
      nums.some((n) => !Number.isInteger(n) || n < (rule.min ?? 0) || n > (rule.max ?? 100))
    )
      return `Enter whole numbers from ${rule.min} to ${rule.max}, separated by commas`
    if (nums.some((n, i) => i > 0 && n <= nums[i - 1])) return 'Put the numbers in rising order'
  }
  return null
}

/** Settings that change security, AI guardrails or limits ask first when they are changed. */
const CONSEQUENTIAL = new Set(['SECURITY', 'AI_GOVERNANCE', 'DATA_ISOLATION', 'API'])

/**
 * The documented global platform settings, common to both CRMs. Only settings the sample data and documentation define
 * are here; a locked setting is required by the documentation and cannot be switched off. Saving changes this tab only:
 * no real platform or security policy is changed.
 */
export function PlatformSettingsPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<SettingRow>('platform-settings', settingRows)
  const rows = data.rows
  const [draft, setDraft] = useState<Draft>(() => draftOf(rows))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<SettingRow[] | null>(null)

  const changed = useMemo(
    () => rows.filter((r) => JSON.stringify(valueOf(r, draft)) !== JSON.stringify(r.value)),
    [rows, draft],
  )
  const set = (key: string, value: string | boolean, rowKey: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => {
      if (!e[rowKey]) return e
      const next = { ...e }
      delete next[rowKey]
      return next
    })
  }

  const apply = (list: SettingRow[]) => {
    for (const r of list)
      data.patch(r.id, {
        value: valueOf(r, draft),
        updatedAt: data.now(),
        updatedByUserId: data.actingUserId,
      })
    notify.success(
      'Settings saved',
      `${list.length} setting(s) changed in this session only. No real configuration was touched.`,
    )
  }
  const save = () => {
    const found: Record<string, string> = {}
    for (const r of changed) {
      const message = validateSetting(r, draft)
      if (message) found[r.key] = message
    }
    setErrors(found)
    if (Object.keys(found).length > 0) {
      notify.error('Check the highlighted settings', 'Fix the errors, then save again.')
      return
    }
    if (changed.length === 0) return
    if (changed.some((r) => CONSEQUENTIAL_CHANGE(r))) setConfirm(changed)
    else apply(changed)
  }
  const cancel = () => {
    setDraft(draftOf(rows))
    setErrors({})
    notify.info('Changes discarded', 'The form shows the saved settings again.')
  }
  const reset = () => {
    setDraft(draftOf(settingRows.map((r) => (r.locked ? (rows.find((x) => x.id === r.id) ?? r) : r))))
    setErrors({})
    notify.info('Defaults loaded', 'The form shows the sample defaults. Save to keep them.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Settings"
        description="The documented global platform settings. Common to both CRMs. Saving changes this tab only: no real platform configuration or security policy is changed."
        crumbs={sectionCrumbs(crm, 'Infrastructure & Settings', 'Settings')}
        badge={<CrmBadge crm={crm} />}
      />
      <Alert>
        <AlertTitle>What is here</AlertTitle>
        <AlertDescription>
          Only settings the documentation or the sample data define are shown. Localization, notification,
          retention and feature-control settings are not documented yet, so they are not invented here.
        </AlertDescription>
      </Alert>
      <Tabs defaultValue="security" className="gap-4">
        <TabsList>
          {GROUPS.map((g) => (
            <TabsTrigger key={g.id} value={g.id}>
              {g.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {GROUPS.map((g) => (
          <TabsContent key={g.id} value={g.id}>
            <Card>
              <CardHeader>
                <CardTitle>{g.label}</CardTitle>
                <CardDescription>{g.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                {rows
                  .filter((r) => g.categories.includes(r.category))
                  .map((r) => (
                    <SettingControl key={r.id} row={r} draft={draft} error={errors[r.key]} onChange={set} />
                  ))}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
      <div className="bg-background sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t py-3">
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {changed.length > 0
            ? `${changed.length} unsaved change${changed.length === 1 ? '' : 's'}.`
            : 'No unsaved changes.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={reset}>
            <RotateCcwIcon data-icon="inline-start" aria-hidden />
            Reset to defaults
          </Button>
          <Button variant="outline" onClick={cancel} disabled={changed.length === 0}>
            <Undo2Icon data-icon="inline-start" aria-hidden />
            Cancel changes
          </Button>
          <Button onClick={save} disabled={changed.length === 0}>
            <SaveIcon data-icon="inline-start" aria-hidden />
            Save settings
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Save these changes?"
        description={`These settings affect security, AI guardrails or limits: ${confirm?.map((r) => r.description).join('; ')}. In this prototype only this tab changes.`}
        confirmLabel="Save settings"
        onConfirm={() => confirm && apply(confirm)}
      />
    </div>
  )
}

const CONSEQUENTIAL_CHANGE = (r: SettingRow) => CONSEQUENTIAL.has(r.category)

function SettingControl({
  row,
  draft,
  error,
  onChange,
}: {
  row: SettingRow
  draft: Draft
  error?: string
  onChange: (key: string, value: string | boolean, rowKey: string) => void
}) {
  const rule = RULES[row.key]
  const id = `setting-${row.key}`
  const meta = (
    <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
      <StatusBadge tone={row.basis === 'PDF' ? 'success' : 'warning'}>
        {row.basis === 'PDF' ? 'Required by the documentation' : 'Sample value, needs review'}
      </StatusBadge>
      {row.locked && (
        <span className="flex items-center gap-1">
          <LockIcon aria-hidden className="size-3" />
          Locked: cannot be switched off
        </span>
      )}
      <span>
        Updated {formatDate(row.updatedAt)} by {userName(row.updatedByUserId)}
      </span>
    </p>
  )
  if (rule?.kind === 'bool')
    return (
      <Field orientation="horizontal" data-invalid={error ? true : undefined}>
        <div className="flex flex-1 flex-col gap-1">
          <FieldLabel htmlFor={id}>{row.description}</FieldLabel>
          <FieldDescription>
            {humanize(row.category)} · {row.key}
          </FieldDescription>
          {meta}
        </div>
        <Switch
          id={id}
          checked={draft[row.key] === true}
          disabled={row.locked}
          onCheckedChange={(v) => onChange(row.key, v, row.key)}
        />
      </Field>
    )
  if (rule?.kind === 'window')
    return (
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor={`${id}-start`}>{row.description}</FieldLabel>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={`${id}-start`}
            aria-label="Window start"
            className="w-28"
            value={String(draft[`${row.key}.start`])}
            onChange={(e) => onChange(`${row.key}.start`, e.target.value, row.key)}
            aria-invalid={error ? true : undefined}
          />
          <span aria-hidden>to</span>
          <Input
            aria-label="Window end"
            className="w-28"
            value={String(draft[`${row.key}.end`])}
            onChange={(e) => onChange(`${row.key}.end`, e.target.value, row.key)}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <FieldDescription>Local time of the lead. {row.key}</FieldDescription>
        {meta}
        {error && <FieldError errors={[{ message: error }]} />}
      </Field>
    )
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>
        {row.description}
        {rule?.unit ? ` (${rule.unit})` : ''}
      </FieldLabel>
      <Input
        id={id}
        className="max-w-sm"
        value={String(draft[row.key])}
        disabled={row.locked || rule?.kind === 'text'}
        onChange={(e) => onChange(row.key, e.target.value, row.key)}
        aria-invalid={error ? true : undefined}
      />
      <FieldDescription>
        {rule?.kind === 'text'
          ? 'Documented behavior. It is shown here and not edited.'
          : humanize(row.category)}{' '}
        · {row.key}
      </FieldDescription>
      {meta}
      {error && <FieldError errors={[{ message: error }]} />}
    </Field>
  )
}
