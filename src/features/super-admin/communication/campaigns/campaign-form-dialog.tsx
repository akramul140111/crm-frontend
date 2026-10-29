'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import {
  CAMPAIGN_TYPES,
  TYPES_FOR,
  campaignNameTaken,
  campaignSchema,
  campaignToForm,
  emptyCampaignForm,
  formToCampaign,
  type CampaignInput,
  type CampaignValues,
} from '@/features/super-admin/communication/campaigns/campaign-form'
import { campaignStatusOptions } from '@/features/super-admin/communication/shared/labels'
import { StepsEditor } from '@/features/super-admin/communication/shared/steps-editor'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { Campaign } from '@/mocks/communication/types'
import { activationProblem, campaignSaved, nextRecordId } from '@/redux/communication/communication-slice'

/**
 * Create or edit a drip or nurture campaign of one CRM. The audience is a description and an estimated size: when
 * a campaign runs, contacts without consent for its channel, and suppressed addresses, are left out. Nothing is sent.
 */
export function CampaignFormDialog({
  crm,
  campaign,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  campaign: Campaign | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const form = useForm<CampaignInput, unknown, CampaignValues>({
    resolver: zodResolver(campaignSchema),
    defaultValues: campaign ? campaignToForm(campaign) : emptyCampaignForm(crm),
  })

  useEffect(() => {
    if (open) form.reset(campaign ? campaignToForm(campaign) : emptyCampaignForm(crm))
  }, [open, campaign, crm, form])

  const channel = useWatch({ control: form.control, name: 'channel' })

  const submit = (values: CampaignValues) => {
    if (campaignNameTaken(data.campaigns, values.name, campaign?.id)) {
      form.setError('name', { message: 'A campaign with this name already exists' })
      return
    }
    // Every step uses the campaign's channel, whatever the step rows held.
    const stepChannel = values.channel
    const steps = values.steps.map((s) => ({ ...s, channel: stepChannel }))
    const wrongChannel = steps.findIndex(
      (s) => data.templates.find((t) => t.id === s.templateId)?.channel !== stepChannel,
    )
    if (wrongChannel >= 0) {
      form.setError(`steps.${wrongChannel}.templateId`, {
        message: 'Choose a template of the campaign channel',
      })
      return
    }
    if (values.status === 'ACTIVE') {
      const problem = activationProblem(data, steps)
      if (problem) {
        form.setError('status', { message: problem })
        return
      }
    }
    const id = campaign?.id ?? nextRecordId(crm, 'cmp', data.campaigns)
    dispatch(
      campaignSaved({
        crm,
        campaign: formToCampaign({ ...values, steps }, { id, crm, existing: campaign ?? undefined }, stamp()),
      }),
    )
    notify.success(
      campaign ? 'Campaign saved' : 'Campaign created',
      `${values.name.trim()} was saved in this session only. Nothing is sent.`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{campaign ? 'Edit campaign' : 'New campaign'}</DialogTitle>
          <DialogDescription>
            A timed series of emails or texts to an audience of this CRM. People without consent for the
            channel, or on a suppression list, are left out when it runs.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <TextField control={form.control} name="name" label="Name" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="campaignType"
                label="Type"
                options={TYPES_FOR[crm].map((t) => ({ value: t, label: CAMPAIGN_TYPES[t] }))}
              />
              <SelectField
                control={form.control}
                name="channel"
                label="Channel"
                options={[
                  { value: 'EMAIL', label: 'Email' },
                  { value: 'SMS', label: 'SMS' },
                ]}
              />
            </div>
            <TextField
              control={form.control}
              name="audience"
              label="Audience"
              description="Who it is for, for example: Closed 11+ months ago"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="audienceSize"
                label="Estimated audience size"
                inputMode="numeric"
              />
              <SelectField
                control={form.control}
                name="status"
                label="Status"
                options={campaignStatusOptions}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="startOn" label="Start date" type="date" />
              <TextField control={form.control} name="endOn" label="End date (optional)" type="date" />
            </div>
          </FieldGroup>
          <StepsEditor control={form.control} templates={data.templates} mode="campaign" channel={channel} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{campaign ? 'Save campaign' : 'Create campaign'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
