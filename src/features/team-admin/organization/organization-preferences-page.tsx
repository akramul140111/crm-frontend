'use client'

import {
  LockIcon,
  SaveIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TagsIcon,
  UndoIcon,
  UserCheckIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { MODULE_STATUS_LABEL } from '@/features/team-admin/billing/billing-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import {
  AI_TOGGLES,
  HITL_ITEMS,
  PLATFORM_GUARDRAILS,
  moduleAllows,
  toggleChanges,
  type HitlKey,
} from '@/features/team-admin/organization/organization-model'
import {
  useTenantOrganization,
  type TenantOrganization,
} from '@/features/team-admin/organization/use-tenant-organization'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import { STATUS_LABEL } from '@/features/team-admin/tasks/task-model'
import { TASK_STATUSES } from '@/features/team-admin/tasks/task-types'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { preferencesSaved } from '@/redux/team-admin/organization-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'
import { selectTasksState, statusLabelsSaved } from '@/redux/team-admin/tasks-slice'
import { tenantSettings } from '@/mocks/modules/tenant-management'

/**
 * The organization's AI and task defaults (documentation 1.3 AI safety and 8.2.1.3 statuses): which AI features are on,
 * which AI messages a person must approve before they go out, and what the task statuses are called. An AI feature needs
 * its module, so one the plan does not have cannot be switched on. The platform's own guardrails always apply. The AI
 * switches and the review rules are read by the AI Draft Approvals page; the status names show on every task page.
 */
export function OrganizationPreferencesPage() {
  const org = useTenantOrganization()
  if (!org) return <ComingSoonSkeleton />
  return <PreferencesView org={org} />
}

function PreferencesView({ org }: { org: TenantOrganization }) {
  const { billing, preferences } = org
  const { people } = billing
  const dispatch = useAppDispatch()
  const canEdit = people.can('team:update')
  const [ai, setAi] = useState(preferences.aiToggles)
  const [hitl, setHitl] = useState(preferences.hitlRequired)
  const [relax, setRelax] = useState<HitlKey | null>(null)
  const savedLabels = useAppSelector(selectTasksState).statusLabels[people.tenantId] ?? {}
  const [labels, setLabels] = useState<Record<string, string>>(savedLabels)

  const aiDirty = AI_TOGGLES.some((t) => ai[t.key] !== preferences.aiToggles[t.key])
  const hitlDirty = HITL_ITEMS.some((t) => hitl[t.key] !== preferences.hitlRequired[t.key])
  const dirty = aiDirty || hitlDirty
  const labelsDirty = TASK_STATUSES.some((s) => (labels[s] ?? '').trim() !== (savedLabels[s] ?? ''))
  const settingId = tenantSettings.find((t) => t.tenantId === people.tenantId)?.id ?? people.tenantId
  const draftingOn = ai.drafting

  const audit = (changes: Array<{ field: string; oldValue: unknown; newValue: unknown }>, at: string) =>
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: 'TENANT_SETTING_UPDATED',
        category: 'CONFIGURATION',
        entityType: 'TENANT_SETTING',
        entityId: settingId,
        changes,
        byUserId: people.actorId,
        at,
      }),
    )

  const save = () => {
    if (!canEdit || !dirty) return
    const at = communicationNowIso()
    const changes = [
      ...toggleChanges(
        preferences.aiToggles as unknown as Record<string, boolean>,
        ai as unknown as Record<string, boolean>,
        'aiToggles',
      ),
      ...toggleChanges(
        preferences.hitlRequired as unknown as Record<string, boolean>,
        hitl as unknown as Record<string, boolean>,
        'hitlRequired',
      ),
    ]
    dispatch(
      preferencesSaved({
        tenantId: people.tenantId,
        aiToggles: ai,
        hitlRequired: hitl,
        byUserId: people.actorId,
        at,
      }),
    )
    audit(changes, at)
    notify.success(
      'Preferences saved',
      `${changes.length} ${changes.length === 1 ? 'change' : 'changes'} saved in this session.`,
    )
  }
  const discard = () => {
    setAi(preferences.aiToggles)
    setHitl(preferences.hitlRequired)
  }
  const saveLabels = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit || !labelsDirty) return
    const at = communicationNowIso()
    const clean = Object.fromEntries(
      Object.entries(labels)
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v !== ''),
    )
    const changes = TASK_STATUSES.filter((s) => (clean[s] ?? '') !== (savedLabels[s] ?? '')).map((s) => ({
      field: `taskStatusLabels.${s}`,
      oldValue: savedLabels[s] ?? null,
      newValue: clean[s] ?? null,
    }))
    dispatch(statusLabelsSaved({ tenantId: people.tenantId, labels: clean }))
    audit(changes, at)
    setLabels(clean)
    notify.success('Status names saved', 'They show on every task page of your organization in this session.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Organization Preferences"
        description={`How AI works for ${people.tenantName}, which AI messages a person must approve, and what the task statuses are called. These apply to the whole organization, in both CRMs if it has both.`}
        crumbs={[
          ...peopleCrumbs(people.crm, 'Organization Preferences').slice(0, 1),
          { label: 'Organization Settings' },
          { label: 'Organization Preferences' },
        ]}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      {!canEdit && (
        <Alert>
          <AlertTitle>You can read the preferences but not change them</AlertTitle>
          <AlertDescription>Ask an administrator who can manage the account.</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SparklesIcon aria-hidden className="size-5" />
            AI features
          </CardTitle>
          <CardDescription>
            Switch on what your team wants. A feature needs its module, which comes with the plan or as an
            add-on.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y rounded-xl border" aria-label="AI features">
            {AI_TOGGLES.map((t) => {
              const status = t.moduleId ? org.moduleStatus(t.moduleId) : 'ACTIVE'
              const available = moduleAllows(status)
              const value = ai[t.key]
              const blocked = !available && !value
              return (
                <li key={t.key} className="flex items-start justify-between gap-4 px-4 py-3.5">
                  <div className="flex min-w-0 flex-col gap-1">
                    <label htmlFor={`ai-${t.key}`} className="font-medium">
                      {t.label}
                    </label>
                    <p className="text-muted-foreground text-sm">{t.description}</p>
                    {t.moduleId && (
                      <p className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-muted-foreground">{t.moduleName}</span>
                        <StatusBadge tone={available ? 'success' : 'warning'}>
                          {status ? (MODULE_STATUS_LABEL[status] ?? status) : 'Not on the plan'}
                        </StatusBadge>
                        {!available && (
                          <Link
                            className="underline"
                            href={crmPath(people.crm, '/team-admin/plan-seats-modules')}
                          >
                            Ask for it
                          </Link>
                        )}
                      </p>
                    )}
                  </div>
                  <Switch
                    id={`ai-${t.key}`}
                    checked={value}
                    disabled={!canEdit || blocked}
                    aria-label={t.label}
                    onCheckedChange={(on) => setAi((a) => ({ ...a, [t.key]: on }))}
                  />
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheckIcon aria-hidden className="size-5" />
            Human review of AI drafts
          </CardTitle>
          <CardDescription>
            What a person must approve before it goes out. Turning review off lets the agent send AI text
            without a check.
            {!draftingOn && ' AI drafting is off, so there is nothing to review until it is switched on.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y rounded-xl border" aria-label="Human review">
            {HITL_ITEMS.map((t) => (
              <li key={t.key} className="flex items-start justify-between gap-4 px-4 py-3.5">
                <div className="flex min-w-0 flex-col gap-1">
                  <label htmlFor={`hitl-${t.key}`} className="font-medium">
                    {t.label}
                  </label>
                  <p className="text-muted-foreground text-sm">{t.description}</p>
                  {!hitl[t.key] && (
                    <p className="text-warning text-xs">
                      No review: these go out without a person’s approval.
                    </p>
                  )}
                </div>
                <Switch
                  id={`hitl-${t.key}`}
                  checked={hitl[t.key]}
                  disabled={!canEdit}
                  aria-label={`Review ${t.label.toLowerCase()}`}
                  onCheckedChange={(on) => (on ? setHitl((h) => ({ ...h, [t.key]: true })) : setRelax(t.key))}
                />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {canEdit && (
        <div
          className="bg-card sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 shadow-md"
          role="region"
          aria-label="Save preferences"
        >
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {dirty ? 'You have unsaved changes to the AI preferences.' : 'The AI preferences are saved.'}
            {preferences.updatedAt && !dirty
              ? ` Last changed ${formatDateTime(preferences.updatedAt)} by ${billing.nameOf(preferences.updatedByUserId)}.`
              : ''}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!dirty} onClick={discard}>
              <UndoIcon data-icon="inline-start" aria-hidden />
              Discard
            </Button>
            <Button disabled={!dirty} onClick={save}>
              <SaveIcon data-icon="inline-start" aria-hidden />
              Save preferences
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheckIcon aria-hidden className="size-5" />
            Rules the platform always applies
          </CardTitle>
          <CardDescription>
            These guardrails protect your customers and cannot be switched off.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2 text-sm" aria-label="Platform guardrails">
            {PLATFORM_GUARDRAILS.map((g) => (
              <li key={g} className="flex items-center gap-2">
                <LockIcon aria-hidden className="text-muted-foreground size-4" />
                {g}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TagsIcon aria-hidden className="size-5" />
            Task status names
          </CardTitle>
          <CardDescription>
            Call a status what your team calls it, such as “Waiting on Client”. Leave a box empty to use the
            standard name.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveLabels} aria-label="Task status names" className="flex flex-col gap-4">
            <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TASK_STATUSES.map((status) => (
                <Field key={status}>
                  <FieldLabel htmlFor={`status-${status}`}>{STATUS_LABEL[status]}</FieldLabel>
                  <Input
                    id={`status-${status}`}
                    value={labels[status] ?? ''}
                    maxLength={30}
                    placeholder={STATUS_LABEL[status]}
                    onChange={(e) => setLabels((l) => ({ ...l, [status]: e.target.value }))}
                  />
                </Field>
              ))}
            </fieldset>
            {canEdit && (
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!labelsDirty}
                  onClick={() => setLabels(savedLabels)}
                >
                  Discard
                </Button>
                <Button type="submit" disabled={!labelsDirty}>
                  <SaveIcon data-icon="inline-start" aria-hidden />
                  Save names
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={relax !== null}
        onOpenChange={(o) => !o && setRelax(null)}
        title="Stop reviewing these drafts?"
        description={`${relax ? HITL_ITEMS.find((i) => i.key === relax)?.label : ''} will go out without a person’s approval once you save. The platform’s guardrails still apply, but nobody checks the wording first.`}
        confirmLabel="Stop reviewing"
        destructive
        onConfirm={() => relax && setHitl((h) => ({ ...h, [relax]: false }))}
      />
    </div>
  )
}
