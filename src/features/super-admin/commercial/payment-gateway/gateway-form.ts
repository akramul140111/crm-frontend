import { z } from 'zod'
import { CRM_MODULES } from '@/lib/crm-module'
import {
  GATEWAY_PROVIDERS,
  PAYMENT_METHODS,
  type Gateway,
  type GatewayProvider,
} from '@/mocks/commercial/types'

const CURRENCIES = ['USD', 'CAD'] as const

/** A card statement descriptor is at most 22 characters. */
const DESCRIPTOR_MAX = 22

export const gatewaySchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a gateway name').max(60, 'Use 60 characters or fewer'),
    provider: z.enum(GATEWAY_PROVIDERS),
    accountRef: z
      .string()
      .trim()
      .min(1, 'Enter an account reference')
      .max(60, 'Use 60 characters or fewer')
      .regex(/^[A-Za-z0-9_.-]+$/, 'Use letters, numbers, dots, dashes and underscores'),
    methods: z.array(z.enum(PAYMENT_METHODS)).min(1, 'Choose at least one payment method'),
    currencies: z.array(z.enum(CURRENCIES)).min(1, 'Choose at least one currency'),
    active: z.boolean(),
    mortgageEnabled: z.boolean(),
    mortgageDescriptor: z.string().trim().max(DESCRIPTOR_MAX, `Use ${DESCRIPTOR_MAX} characters or fewer`),
    realtorEnabled: z.boolean(),
    realtorDescriptor: z.string().trim().max(DESCRIPTOR_MAX, `Use ${DESCRIPTOR_MAX} characters or fewer`),
  })
  .superRefine((value, ctx) => {
    if (!value.mortgageEnabled && !value.realtorEnabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['mortgageEnabled'],
        message: 'Enable the gateway for at least one CRM',
      })
    }
    if (value.mortgageEnabled && !value.mortgageDescriptor) {
      ctx.addIssue({ code: 'custom', path: ['mortgageDescriptor'], message: 'Enter a statement descriptor' })
    }
    if (value.realtorEnabled && !value.realtorDescriptor) {
      ctx.addIssue({ code: 'custom', path: ['realtorDescriptor'], message: 'Enter a statement descriptor' })
    }
  })

export type GatewayFormValues = z.infer<typeof gatewaySchema>

export const emptyGatewayForm: GatewayFormValues = {
  name: '',
  provider: 'STRIPE',
  accountRef: '',
  methods: ['CARD'],
  currencies: ['USD'],
  active: false,
  mortgageEnabled: false,
  mortgageDescriptor: '',
  realtorEnabled: false,
  realtorDescriptor: '',
}

export const gatewayToForm = (gateway: Gateway): GatewayFormValues => ({
  name: gateway.name,
  provider: gateway.provider,
  accountRef: gateway.accountRef,
  methods: [...gateway.methods],
  currencies: [...gateway.currencies],
  active: gateway.status === 'ACTIVE',
  mortgageEnabled: gateway.products.mortgage.enabled,
  mortgageDescriptor: gateway.products.mortgage.statementDescriptor,
  realtorEnabled: gateway.products.realtor.enabled,
  realtorDescriptor: gateway.products.realtor.statementDescriptor,
})

/** The mask shown for a gateway's credential. A real credential is never typed in or kept here. */
export const maskFor = (provider: GatewayProvider) =>
  provider === 'STRIPE'
    ? 'sk_test_••••••••••••'
    : provider === 'CHARGEBEE'
      ? 'cb_test_••••••••••••'
      : 'Not needed'

/** The changes a valid form makes to a gateway. A product that is turned off keeps no descriptor. */
export function formToChanges(values: GatewayFormValues, existing?: Gateway) {
  const productOf = (crm: (typeof CRM_MODULES)[number]) => {
    const enabled = crm === 'mortgage' ? values.mortgageEnabled : values.realtorEnabled
    const descriptor = crm === 'mortgage' ? values.mortgageDescriptor : values.realtorDescriptor
    const previous = existing?.products[crm]
    return {
      enabled,
      statementDescriptor: enabled ? descriptor : '',
      webhookStatus: !enabled ? ('NOT_SET_UP' as const) : (previous?.webhookStatus ?? 'NOT_SET_UP'),
    }
  }
  return {
    name: values.name.trim(),
    provider: values.provider,
    accountRef: values.accountRef.trim(),
    methods: values.methods,
    currencies: values.currencies,
    status: values.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
    products: { mortgage: productOf('mortgage'), realtor: productOf('realtor') },
  }
}

/** True when another gateway already has this name. */
export const gatewayNameTaken = (gateways: readonly Gateway[], name: string, exceptId?: string) =>
  gateways.some((g) => g.id !== exceptId && g.name.toLowerCase() === name.trim().toLowerCase())
