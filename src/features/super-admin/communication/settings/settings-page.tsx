'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLinkIcon, SaveIcon, Undo2Icon } from 'lucide-react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import {
  CheckboxGroupField,
  SelectField,
  SwitchField,
  TextField,
  TextareaField,
} from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatDateTime } from '@/features/super-admin/communication/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import {
  DAYS,
  TIMEZONES,
  formToSettings,
  settingsSchema,
  settingsToForm,
  type SettingsInput,
  type SettingsValues,
} from '@/features/super-admin/communication/settings/settings-form'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { IntegrationIndicator } from '@/mocks/communication/types'
import { settingsSaved } from '@/redux/communication/communication-slice'

const INTEGRATION_LABEL: Record<IntegrationIndicator['status'], { label: string; tone: StatusTone }> = {
  CONNECTED: { label: 'Connected', tone: 'success' },
  MOCK: { label: 'Mock only', tone: 'info' },
  NOT_CONNECTED: { label: 'Not connected', tone: 'warning' },
}

/**
 * Communication preferences of one CRM: sender identity, business hours, limits, notifications, opt-out handling
 * and retention. Credentials are never entered or shown here, and the provider status lights only show whether
 * something is connected. Settings that live elsewhere (call routing hours, the consent vault) are linked, not copied.
 */
export function CommunicationSettingsPage({ crm }: { crm: CrmModule }) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const scope = useCommunicationScope()
  const canEdit = scope.can('call_window_rule:update')
  const routingHref = scope.callRoutingHref(crm)
  const crumbs = useCommunicationCrumbs(crm, 'Communication Settings')
  const settings = data.settings
  const form = useForm<SettingsInput, unknown, SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settingsToForm(settings),
  })
  const { isDirty } = form.formState

  const save = (values: SettingsValues) => {
    dispatch(settingsSaved({ crm, settings: formToSettings(values, settings, stamp()) }))
    form.reset(settingsToForm(formToSettings(values, settings, stamp())))
    notify.success('Settings saved', 'Saved in this session only. No provider was changed.')
  }
  const discard = () => {
    form.reset(settingsToForm(settings))
    notify.info('Changes discarded', 'The form shows the saved settings again.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Communication Settings"
        description="Preferences for texts, email and calls in this CRM. Each CRM has its own settings, and no credentials are stored here."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
      />

      <form
        onSubmit={form.handleSubmit(save)}
        noValidate
        className="flex flex-col gap-6"
        aria-label="Communication settings"
      >
        {!canEdit && (
          <p className="text-muted-foreground bg-muted/50 rounded-lg border p-3 text-sm">
            Your role can read these settings but not change them.
          </p>
        )}
        <fieldset disabled={!canEdit} className="contents">
          <Card>
            <CardHeader>
              <CardTitle>Sender identity</CardTitle>
              <CardDescription>How messages from this CRM are shown to contacts.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField control={form.control} name="senderName" label="Sender name" />
                  <TextField
                    control={form.control}
                    name="smsSenderNumber"
                    label="Text sender number"
                    type="tel"
                    description="The number contacts see. It is a label only: no number is bought or changed."
                  />
                  <TextField control={form.control} name="fromEmail" label="From email" type="email" />
                  <TextField control={form.control} name="replyToEmail" label="Reply-to email" type="email" />
                </div>
                <TextareaField control={form.control} name="signature" label="Signature" rows={2} />
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Business hours</CardTitle>
              <CardDescription>
                Used for the automatic reply outside hours. Call routing keeps its own hours per rule in{' '}
                {routingHref ? (
                  <Link className="text-primary underline-offset-4 hover:underline" href={routingHref}>
                    Call Routing
                  </Link>
                ) : (
                  'Call Routing'
                )}
                .
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <CheckboxGroupField control={form.control} name="days" label="Open on" options={DAYS} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextField
                    control={form.control}
                    name="start"
                    label="Opens"
                    type="text"
                    placeholder="08:00"
                  />
                  <TextField
                    control={form.control}
                    name="end"
                    label="Closes"
                    type="text"
                    placeholder="18:00"
                  />
                  <SelectField control={form.control} name="timezone" label="Time zone" options={TIMEZONES} />
                </div>
                <SwitchField
                  control={form.control}
                  name="outsideHoursAutoReply"
                  label="Reply automatically outside hours"
                />
                <TextareaField
                  control={form.control}
                  name="outsideHoursMessage"
                  label="Automatic reply"
                  rows={2}
                />
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Message limits</CardTitle>
              <CardDescription>
                How many texts and emails one contact can receive from this CRM in a rolling week. These are
                defaults; a tenant can set its own.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  control={form.control}
                  name="smsCap"
                  label="Texts per contact per week"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="emailCap"
                  label="Emails per contact per week"
                  inputMode="numeric"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
              <CardDescription>What staff of this CRM are told about.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <SwitchField control={form.control} name="notifyInbound" label="New inbound message" />
                <SwitchField
                  control={form.control}
                  name="notifyAssignment"
                  label="A conversation is assigned to me"
                />
                <SwitchField
                  control={form.control}
                  name="notifyMissedCall"
                  label="Missed call or voicemail"
                />
                <SwitchField control={form.control} name="notifyFollowUp" label="A follow-up is due" />
                <SwitchField
                  control={form.control}
                  name="notifyConsent"
                  label="A contact changes their consent"
                />
                <SelectField
                  control={form.control}
                  name="digest"
                  label="Summary email"
                  options={[
                    { value: 'OFF', label: 'Off' },
                    { value: 'DAILY', label: 'Daily' },
                    { value: 'WEEKLY', label: 'Weekly' },
                  ]}
                />
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Unsubscribe and opt-out</CardTitle>
              <CardDescription>
                What happens when a contact asks to stop. The consent record itself is kept under Consent
                Management.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <TextareaField
                  control={form.control}
                  name="footerText"
                  label="Unsubscribe line in every marketing email"
                  rows={2}
                />
                <SwitchField
                  control={form.control}
                  name="honorKeywords"
                  label="Treat opt-out words in a reply as an opt-out"
                />
                <TextField
                  control={form.control}
                  name="keywords"
                  label="Opt-out words"
                  description="Separated by commas, for example STOP, UNSUBSCRIBE"
                />
                <TextareaField
                  control={form.control}
                  name="confirmationReply"
                  label="Confirmation reply"
                  rows={2}
                />
                <SwitchField
                  control={form.control}
                  name="addEmailsToSuppression"
                  label="Suppress the address when email consent is withdrawn"
                />
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Retention</CardTitle>
              <CardDescription>How many months each kind of record is kept in this CRM.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  control={form.control}
                  name="messagesMonths"
                  label="Messages (months)"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="recordingsMonths"
                  label="Recording details (months)"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="logsMonths"
                  label="Delivery logs (months)"
                  inputMode="numeric"
                />
              </div>
            </CardContent>
          </Card>

          <div className="bg-background sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t py-3">
            <p className="text-muted-foreground text-sm">
              {isDirty
                ? 'You have unsaved changes.'
                : `Last saved ${formatDateTime(settings.updatedAt)} by ${staffName(settings.updatedByUserId)}.`}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={discard} disabled={!isDirty || !canEdit}>
                <Undo2Icon data-icon="inline-start" aria-hidden />
                Discard changes
              </Button>
              <Button type="submit" disabled={!canEdit}>
                <SaveIcon data-icon="inline-start" aria-hidden />
                Save settings
              </Button>
            </div>
          </div>
        </fieldset>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Connected services</CardTitle>
          <CardDescription>
            Status only. Credentials and provider settings are managed in Infrastructure & Settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y" aria-label="Connected services">
            {settings.integrations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="flex flex-col">
                  <span className="font-medium">{i.name}</span>
                  <span className="text-muted-foreground">{i.purpose}</span>
                </div>
                <StatusBadge tone={INTEGRATION_LABEL[i.status].tone}>
                  {INTEGRATION_LABEL[i.status].label}
                </StatusBadge>
              </li>
            ))}
          </ul>
          <Alert>
            <ExternalLinkIcon aria-hidden />
            <AlertTitle>Settings that live elsewhere</AlertTitle>
            <AlertDescription>
              Inbound call routing, hours and fallbacks are in{' '}
              {routingHref ? (
                <Link className="text-primary underline-offset-4 hover:underline" href={routingHref}>
                  Call Routing
                </Link>
              ) : (
                'Call Routing'
              )}
              . Consent history is kept in the Consent Vault under Compliance and Audit Logs.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  )
}
