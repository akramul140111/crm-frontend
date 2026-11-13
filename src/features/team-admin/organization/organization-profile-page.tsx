'use client'

import { BuildingIcon, CheckCircle2Icon, CircleDashedIcon, SaveIcon, UndoIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Progress } from '@/components/ui/progress'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { SUBSCRIPTION_LABEL } from '@/features/team-admin/billing/billing-model'
import { FieldGrid } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import {
  BUSINESS_TYPE_LABEL,
  COUNTRIES,
  TENANT_STATUS_LABEL,
  TIME_ZONES,
  cleanDomain,
  profileChanges,
  profileErrors,
  profileToForm,
  timeZoneLabel,
  type ProfileForm,
} from '@/features/team-admin/organization/organization-model'
import {
  useTenantOrganization,
  type TenantOrganization,
} from '@/features/team-admin/organization/use-tenant-organization'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { profileSaved } from '@/redux/team-admin/organization-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'
import type { CrmModule } from '@/lib/crm-module'

const CRM_OF_VERTICAL: Record<string, CrmModule> = { MORTGAGE: 'mortgage', REALTOR: 'realtor' }

/**
 * The account's own profile (documentation 1.2 Tier C account management): the name, web domain, time zone and
 * headquarters, which the Team Admin keeps up to date, beside what the platform sets (the CRMs, the plan and the status)
 * and how far the set-up has got. The name shows at once in the header; a change is written in the audit log.
 */
export function OrganizationProfilePage() {
  const org = useTenantOrganization()
  if (!org) return <ComingSoonSkeleton />
  return <ProfileView org={org} />
}

function ProfileView({ org }: { org: TenantOrganization }) {
  const { billing, tenant, profile, onboarding } = org
  const { people } = billing
  const dispatch = useAppDispatch()
  const canEdit = people.can('team:update')
  const [form, setForm] = useState<ProfileForm>(() => profileToForm(profile))
  const [tried, setTried] = useState(false)

  const errors = useMemo(() => profileErrors(form, org.takenDomains), [form, org.takenDomains])
  const saved = profileToForm(profile)
  const dirty = (Object.keys(saved) as Array<keyof ProfileForm>).some((k) =>
    k === 'primaryDomain' ? cleanDomain(form[k]) !== saved[k] : form[k].trim() !== saved[k],
  )
  const set = (patch: Partial<ProfileForm>) => setForm((f) => ({ ...f, ...patch }))
  const show = (k: string) => (tried ? errors[k] : undefined)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!canEdit || Object.keys(errors).length > 0 || !dirty) return
    const fields = {
      name: form.name.trim(),
      primaryDomain: cleanDomain(form.primaryDomain),
      timezone: form.timezone,
      city: form.city.trim(),
      state: form.state.trim(),
      country: form.country,
    }
    const changes = profileChanges(profile, fields)
    const at = communicationNowIso()
    dispatch(profileSaved({ tenantId: people.tenantId, fields, byUserId: people.actorId, at }))
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: 'TENANT_PROFILE_UPDATED',
        category: 'CONFIGURATION',
        entityType: 'TENANT',
        entityId: people.tenantId,
        changes,
        byUserId: people.actorId,
        at,
      }),
    )
    setForm(profileToForm({ ...profile, ...fields }))
    setTried(false)
    notify.success(
      'Profile saved',
      `${changes.length} ${changes.length === 1 ? 'change' : 'changes'} saved in this session.`,
    )
  }
  const reset = () => {
    setForm(profileToForm(profile))
    setTried(false)
  }

  const crms = tenant.verticals.map((v) => CRM_OF_VERTICAL[v]).filter(Boolean)
  const steps = onboarding?.steps ?? []

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Organization Profile"
        description="Who the account is: its name, web domain, time zone and headquarters, and the plan and CRMs it runs on."
        crumbs={[
          ...peopleCrumbs(people.crm, 'Organization Profile').slice(0, 1),
          { label: 'Organization Settings' },
          { label: 'Organization Profile' },
        ]}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      {tenant.status === 'TRIAL' && (
        <Alert>
          <AlertTitle>The organization is on trial</AlertTitle>
          <AlertDescription>
            {tenant.trialEndsAt ? `The trial ends ${formatDate(tenant.trialEndsAt)}. ` : ''}
            <Link className="underline" href={crmPath(people.crm, '/team-admin/billing')}>
              See billing
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!canEdit && (
        <Alert>
          <AlertTitle>You can read the profile but not change it</AlertTitle>
          <AlertDescription>Ask an administrator who can manage the account.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BuildingIcon aria-hidden className="size-5" />
              Profile
            </CardTitle>
            <CardDescription>
              {profile.updatedAt
                ? `Last changed ${formatDateTime(profile.updatedAt)} by ${billing.nameOf(profile.updatedByUserId)}.`
                : 'Not changed since the account was set up.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={save}
              noValidate
              className="flex flex-col gap-5"
              aria-label="Organization profile"
            >
              <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
                <Field className="sm:col-span-2" data-invalid={show('name') ? true : undefined}>
                  <FieldLabel htmlFor="org-name">Organization name</FieldLabel>
                  <Input
                    id="org-name"
                    value={form.name}
                    maxLength={80}
                    aria-invalid={show('name') ? true : undefined}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                  {show('name') && <FieldError>{errors.name}</FieldError>}
                </Field>
                <Field data-invalid={show('primaryDomain') ? true : undefined}>
                  <FieldLabel htmlFor="org-domain">Web domain</FieldLabel>
                  <Input
                    id="org-domain"
                    inputMode="url"
                    autoCapitalize="none"
                    placeholder="example.com"
                    value={form.primaryDomain}
                    aria-invalid={show('primaryDomain') ? true : undefined}
                    onChange={(e) => set({ primaryDomain: e.target.value })}
                  />
                  {show('primaryDomain') ? (
                    <FieldError>{errors.primaryDomain}</FieldError>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      Used for your team’s sign-in addresses and portals.
                    </p>
                  )}
                </Field>
                <Field data-invalid={show('timezone') ? true : undefined}>
                  <FieldLabel htmlFor="org-timezone">Time zone</FieldLabel>
                  <NativeSelect
                    id="org-timezone"
                    className="w-full"
                    value={form.timezone}
                    onChange={(e) => set({ timezone: e.target.value })}
                  >
                    {!TIME_ZONES.some((t) => t.value === form.timezone) && (
                      <NativeSelectOption value={form.timezone}>{form.timezone}</NativeSelectOption>
                    )}
                    {TIME_ZONES.map((t) => (
                      <NativeSelectOption key={t.value} value={t.value}>
                        {t.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {show('timezone') && <FieldError>{errors.timezone}</FieldError>}
                </Field>
                <Field data-invalid={show('city') ? true : undefined}>
                  <FieldLabel htmlFor="org-city">Headquarters city</FieldLabel>
                  <Input
                    id="org-city"
                    value={form.city}
                    aria-invalid={show('city') ? true : undefined}
                    onChange={(e) => set({ city: e.target.value })}
                  />
                  {show('city') && <FieldError>{errors.city}</FieldError>}
                </Field>
                <Field data-invalid={show('state') ? true : undefined}>
                  <FieldLabel htmlFor="org-state">State or region</FieldLabel>
                  <Input
                    id="org-state"
                    value={form.state}
                    aria-invalid={show('state') ? true : undefined}
                    onChange={(e) => set({ state: e.target.value })}
                  />
                  {show('state') && <FieldError>{errors.state}</FieldError>}
                </Field>
                <Field className="sm:col-span-2" data-invalid={show('country') ? true : undefined}>
                  <FieldLabel htmlFor="org-country">Country</FieldLabel>
                  <NativeSelect
                    id="org-country"
                    className="w-full"
                    value={form.country}
                    onChange={(e) => set({ country: e.target.value })}
                  >
                    {COUNTRIES.map((c) => (
                      <NativeSelectOption key={c.value} value={c.value}>
                        {c.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {show('country') && <FieldError>{errors.country}</FieldError>}
                </Field>
              </fieldset>
              {canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <p className="text-muted-foreground text-sm" aria-live="polite">
                    {dirty ? 'You have unsaved changes.' : 'Everything is saved.'}
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" disabled={!dirty} onClick={reset}>
                      <UndoIcon data-icon="inline-start" aria-hidden />
                      Discard
                    </Button>
                    <Button type="submit" disabled={!dirty}>
                      <SaveIcon data-icon="inline-start" aria-hidden />
                      Save profile
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
              <CardDescription>
                Set by the platform. Ask your platform contact to change these.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGrid
                className="sm:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1"
                items={[
                  {
                    label: 'Status',
                    value: (
                      <StatusBadge
                        tone={
                          tenant.status === 'ACTIVE'
                            ? 'success'
                            : tenant.status === 'TRIAL'
                              ? 'info'
                              : 'danger'
                        }
                      >
                        {TENANT_STATUS_LABEL[tenant.status] ?? tenant.status}
                      </StatusBadge>
                    ),
                  },
                  {
                    label: 'Type of business',
                    value: BUSINESS_TYPE_LABEL[tenant.businessType] ?? humanize(tenant.businessType),
                  },
                  {
                    label: 'CRMs',
                    value: (
                      <span className="flex flex-wrap gap-1.5">
                        {crms.map((c) => (
                          <Badge key={c} variant="outline">
                            {crmOption(c).label}
                          </Badge>
                        ))}
                      </span>
                    ),
                  },
                  {
                    label: 'Plan',
                    value: billing.plan ? (
                      <Link
                        className="underline"
                        href={crmPath(people.crm, '/team-admin/plan-seats-modules')}
                      >
                        {billing.plan.name.replace(/ \(custom package\)/, '')}
                        {billing.sub
                          ? ` · ${SUBSCRIPTION_LABEL[billing.sub.status] ?? billing.sub.status}`
                          : ''}
                      </Link>
                    ) : (
                      'None'
                    ),
                  },
                  { label: 'Billed by', value: billing.resellerName ?? 'The platform' },
                  {
                    label: 'Seats',
                    value: `${billing.seats.reduce((n, s) => n + s.used, 0)} in use, limit ${tenant.seatLimit}`,
                  },
                  { label: 'Account name', value: tenant.slug },
                  { label: 'Customer since', value: formatDate(tenant.createdAt) },
                  { label: 'Time zone now', value: timeZoneLabel(profile.timezone) },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Set-up progress</CardTitle>
              <CardDescription>
                {onboarding
                  ? `${onboarding.completedSteps} of ${onboarding.totalSteps} steps done.`
                  : 'No onboarding record.'}
              </CardDescription>
            </CardHeader>
            {onboarding && (
              <CardContent className="flex flex-col gap-4">
                <Progress value={onboarding.percentComplete} aria-label="Set-up progress" />
                <ol className="flex flex-col gap-2 text-sm" aria-label="Set-up steps">
                  {steps.map((s) => (
                    <li key={s.step} className="flex items-start gap-2">
                      {s.completed ? (
                        <CheckCircle2Icon aria-hidden className="text-success mt-0.5 size-4 shrink-0" />
                      ) : (
                        <CircleDashedIcon
                          aria-hidden
                          className="text-muted-foreground mt-0.5 size-4 shrink-0"
                        />
                      )}
                      <span className={s.completed ? '' : 'text-muted-foreground'}>
                        {humanize(s.step)}
                        {s.completedAt && (
                          <span className="text-muted-foreground block text-xs">
                            {formatDate(s.completedAt)}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
