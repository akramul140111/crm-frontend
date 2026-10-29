'use client'

import {
  BlocksIcon,
  CheckCircle2Icon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  PuzzleIcon,
  SettingsIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { FormDialog, type FieldSpec, type FormValues } from '@/features/super-admin/admin-ops/form-dialog'
import {
  ProductBadges,
  makeBadge,
  optionsOf,
  productText,
  sectionCrumbs,
  num,
} from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { formatDate } from '@/features/super-admin/communication/shared/format'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import {
  addOnRows,
  optionalModuleRows,
  type ModuleCategory,
  type ModuleRow,
  type ModuleStatus,
} from '@/mocks/admin-ops/modules'

const STATUS_LABEL: Record<ModuleStatus, string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  SUSPENDED: 'Suspended',
  INACTIVE: 'Disabled',
}
const StatusBadge = makeBadge(STATUS_LABEL, {
  ACTIVE: 'success',
  TRIAL: 'info',
  SUSPENDED: 'danger',
  INACTIVE: 'neutral',
})
const CATEGORY_LABEL: Record<ModuleCategory, string> = {
  AI: 'AI',
  COMMUNICATION: 'Communication',
  COMPLIANCE: 'Compliance',
  MARKETING: 'Marketing',
  DOCUMENTS: 'Documents',
  LENDING: 'Lending',
  PORTALS: 'Portals',
  OPERATIONS: 'Operations',
  CRM: 'CRM product',
  MARKETPLACE: 'Marketplace',
}
const PRICING_LABEL = {
  MONTHLY_FEE: 'Monthly add-on fee',
  USAGE_CAP: 'Usage cap, no separate fee',
  PLAN_INCLUDED: 'Included in the plan',
} as const
const PRODUCT_CHOICES = [
  { value: 'BOTH', label: 'Mortgage and Realtor' },
  { value: 'MORTGAGE', label: 'Mortgage only' },
  { value: 'REALTOR', label: 'Realtor only' },
]
const money = (n: number | null) => (n === null ? 'Not priced separately' : `$${n} per tenant per month`)

type Variant = 'addon' | 'optional'

const productsOf = (v: string): ModuleRow['products'] =>
  v === 'BOTH' ? ['MORTGAGE', 'REALTOR'] : [v as 'MORTGAGE' | 'REALTOR']

function fieldsFor(variant: Variant, rows: readonly ModuleRow[], editingId: string | null): FieldSpec[] {
  return [
    {
      name: 'name',
      label: variant === 'addon' ? 'Add-on name' : 'Module name',
      type: 'text',
      required: true,
      validate: (v) => {
        const text = String(v).trim().toLowerCase()
        if (String(v).trim().length > 80) return 'Use 80 characters or fewer'
        return rows.some((r) => r.id !== editingId && r.name.trim().toLowerCase() === text)
          ? 'A module with this name already exists'
          : null
      },
    },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    {
      name: 'category',
      label: 'Category',
      type: 'select',
      required: true,
      options: optionsOf(CATEGORY_LABEL),
    },
    { name: 'products', label: 'CRM products', type: 'select', required: true, options: PRODUCT_CHOICES },
    ...(variant === 'addon'
      ? ([
          {
            name: 'price',
            label: 'Monthly price in dollars (optional)',
            type: 'number',
            min: 0,
            max: 100000,
            help: 'Leave empty if it has no separate fee. Nothing is billed from here.',
          },
        ] as FieldSpec[])
      : []),
    {
      name: 'cap',
      label: 'Usage cap, actions per month (optional)',
      type: 'number',
      min: 1,
      max: 10_000_000,
    },
    { name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(STATUS_LABEL) },
  ]
}

/**
 * The global catalogue of add-ons or of optional modules. Both are common to the two CRMs: the product column says
 * which CRM products a module supports. Changes apply to this tab only, and nothing is billed or provisioned.
 */
function ModuleCatalogPage({ crm, variant }: { crm: CrmModule; variant: Variant }) {
  const base = variant === 'addon' ? addOnRows : optionalModuleRows
  const data = useCollection<ModuleRow>(variant === 'addon' ? 'addons' : 'optional-modules', base)
  const [form, setForm] = useState<{ row: ModuleRow | null } | null>(null)
  const [config, setConfig] = useState<ModuleRow | null>(null)
  const [toDisable, setToDisable] = useState<ModuleRow | null>(null)
  const rows = data.rows
  const addon = variant === 'addon'
  const noun = addon ? 'add-ons' : 'modules'
  const Icon = addon ? PuzzleIcon : BlocksIcon
  const optional = rows.filter((r) => r.kind === 'OPTIONAL')
  const tenants = rows.reduce((n, r) => n + r.tenantsTotal, 0)

  const toggle = (row: ModuleRow, on: boolean) => {
    data.patch(row.id, { status: on ? 'ACTIVE' : 'INACTIVE' })
    notify.success(
      on ? `${row.name} enabled` : `${row.name} disabled`,
      'Changed in this session only. Nothing is billed or provisioned.',
    )
  }
  const submit = (values: FormValues) => {
    const editing = form?.row ?? null
    const cap = String(values.cap).trim()
    const price =
      values.price === undefined || String(values.price).trim() === '' ? null : Number(values.price)
    const common = {
      name: String(values.name).trim(),
      description: String(values.description).trim(),
      category: values.category as ModuleCategory,
      products: productsOf(String(values.products)),
      status: values.status as ModuleStatus,
      usageCapActions: cap === '' ? null : Number(cap),
    }
    if (editing) {
      data.patch(editing.id, {
        ...common,
        ...(addon
          ? {
              priceMonthly: price,
              pricing:
                price !== null ? 'MONTHLY_FEE' : common.usageCapActions ? 'USAGE_CAP' : 'PLAN_INCLUDED',
            }
          : {}),
        updatedAt: data.now(),
        updatedByUserId: data.actingUserId,
      } as Partial<ModuleRow>)
      notify.success(`${common.name} saved`, 'Saved in this session only.')
    } else {
      data.add({
        id: data.nextId(addon ? 'addon' : 'module'),
        key: common.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
        kind: addon ? 'ADD_ON' : 'OPTIONAL',
        pricing: price !== null ? 'MONTHLY_FEE' : common.usageCapActions ? 'USAGE_CAP' : 'PLAN_INCLUDED',
        priceMonthly: price,
        tenantsTotal: 0,
        tenantsViaPlan: 0,
        tenantsViaAddon: 0,
        tenantsTrial: 0,
        pdfReference: 'Added in this session',
        updatedAt: data.now(),
        updatedByUserId: data.actingUserId,
        ...common,
      })
      notify.success(`${common.name} created`, 'It exists in this session only.')
    }
  }
  const initial = (row: ModuleRow | null): FormValues => ({
    name: row?.name ?? '',
    description: row?.description ?? '',
    category: row?.category ?? '',
    products: row ? (row.products.length === 2 ? 'BOTH' : row.products[0]) : 'BOTH',
    price: row?.priceMonthly?.toString() ?? '',
    cap: row?.usageCapActions?.toString() ?? '',
    status: row?.status ?? 'ACTIVE',
  })

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={addon ? 'All Add-ons' : 'All Optional Modules'}
        description={
          addon
            ? 'Paid extras that tenants can add to a plan. The list is common to both CRMs; the Products column shows which products an add-on supports.'
            : 'Optional modules that are switched on per tenant, and the core modules every plan includes. Common to both CRMs.'
        }
        crumbs={sectionCrumbs(
          crm,
          'Add-ons and Optional Modules',
          addon ? 'All Add-ons' : 'All Optional Modules',
        )}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setForm({ row: null })}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {addon ? 'New add-on' : 'New optional module'}
          </Button>
        }
      />
      <StatGrid>
        <StatCard
          label={addon ? 'Total add-ons' : 'Total modules'}
          value={rows.length}
          hint={
            addon ? 'In the catalogue' : `${optional.length} optional, ${rows.length - optional.length} core`
          }
          icon={Icon}
        />
        <StatCard
          label="Active"
          value={rows.filter((r) => r.status === 'ACTIVE').length}
          hint="Available to tenants"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label={addon ? 'Inactive' : 'In trial'}
          value={
            addon
              ? rows.filter((r) => r.status === 'INACTIVE' || r.status === 'SUSPENDED').length
              : rows.filter((r) => r.status === 'TRIAL').length
          }
          hint={addon ? 'Disabled or suspended' : 'Trial status'}
          icon={PowerOffIcon}
        />
        <StatCard
          label="Tenants using"
          value={num(tenants)}
          hint="Activations in the sample data"
          icon={UsersIcon}
        />
      </StatGrid>
      <ResourceView<ModuleRow>
        data={data}
        noun={noun}
        caption={addon ? 'Add-ons' : 'Optional and core modules'}
        searchLabel={`Search ${noun}`}
        searchPlaceholder="Search by name, description or category"
        searchText={(r) => `${r.name} ${r.description} ${CATEGORY_LABEL[r.category]} ${r.key}`}
        rowLabel={(r) => r.name}
        emptyIcon={Icon}
        sortValues={{
          name: (r) => r.name,
          status: (r) => r.status,
          category: (r) => r.category,
          tenants: (r) => r.tenantsTotal,
          price: (r) => r.priceMonthly ?? -1,
          cap: (r) => r.usageCapActions ?? -1,
        }}
        initialSort={{ columnId: 'name', direction: 'asc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(STATUS_LABEL),
            predicate: (r, v) => r.status === v,
          },
          {
            id: 'category',
            label: 'Category',
            allLabel: 'All categories',
            options: optionsOf(CATEGORY_LABEL),
            predicate: (r, v) => r.category === v,
          },
          {
            id: 'product',
            label: 'CRM product',
            allLabel: 'Both products',
            options: [
              { value: 'MORTGAGE', label: 'Mortgage CRM' },
              { value: 'REALTOR', label: 'Realtor CRM' },
            ],
            predicate: (r, v) => r.products.includes(v as 'MORTGAGE'),
          },
          ...(addon
            ? []
            : [
                {
                  id: 'kind',
                  label: 'Type',
                  allLabel: 'Optional and core',
                  options: [
                    { value: 'OPTIONAL', label: 'Optional modules' },
                    { value: 'CORE', label: 'Core modules' },
                  ],
                  predicate: (r: ModuleRow, v: string) => r.kind === v,
                },
              ]),
        ]}
        exportColumns={[
          { header: 'Name', value: (r) => r.name },
          { header: 'Type', value: (r) => r.kind },
          { header: 'Status', value: (r) => r.status },
          { header: 'Products', value: (r) => productText(r.products) },
          { header: 'Price per month', value: (r) => r.priceMonthly },
          { header: 'Usage cap (actions per month)', value: (r) => r.usageCapActions },
          { header: 'Tenants', value: (r) => r.tenantsTotal },
        ]}
        exportName={addon ? 'add-ons.csv' : 'optional-modules.csv'}
        columns={(view) => [
          {
            id: 'name',
            header: addon ? 'Add-on' : 'Module',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(r)}
                >
                  {r.name}
                </button>
                <span className="text-muted-foreground line-clamp-1 text-xs">{r.description}</span>
              </div>
            ),
          },
          ...(addon
            ? []
            : [
                {
                  id: 'kind',
                  header: 'Type',
                  hideBelow: 'sm' as const,
                  cell: (r: ModuleRow) => (
                    <Badge variant={r.kind === 'CORE' ? 'outline' : 'secondary'}>
                      {r.kind === 'CORE' ? 'Core module' : 'Optional module'}
                    </Badge>
                  ),
                },
              ]),
          {
            id: 'category',
            header: 'Category',
            sortable: true,
            hideBelow: 'md',
            cell: (r) => CATEGORY_LABEL[r.category],
          },
          { id: 'status', header: 'Status', sortable: true, cell: (r) => <StatusBadge value={r.status} /> },
          ...(addon
            ? [
                {
                  id: 'price',
                  header: 'Pricing',
                  sortable: true,
                  hideBelow: 'lg' as const,
                  className: 'whitespace-normal',
                  cell: (r: ModuleRow) =>
                    r.priceMonthly === null ? PRICING_LABEL[r.pricing] : `$${r.priceMonthly} per month`,
                },
              ]
            : [
                {
                  id: 'cap',
                  header: 'Pricing',
                  sortable: true,
                  hideBelow: 'lg' as const,

                  // An optional module is priced by its usage cap: how many actions a tenant may use each month.
                  cell: (r: ModuleRow) => (
                    <div className="flex flex-col">
                      <span>
                        {r.usageCapActions ? `Usage cap: ${num(r.usageCapActions)}` : 'No usage cap'}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {r.usageCapActions ? 'actions per month' : PRICING_LABEL[r.pricing]}
                      </span>
                    </div>
                  ),
                },
              ]),
          {
            id: 'products',
            header: 'Products',
            hideBelow: 'lg',
            cell: (r) => <ProductBadges products={r.products} />,
          },
          {
            id: 'tenants',
            header: 'Tenants',
            sortable: true,
            hideBelow: 'sm',
            className: 'tabular-nums',
            cell: (r) => r.tenantsTotal,
          },
        ]}
        actions={(row, view) => {
          const list = [
            { label: 'View details', icon: EyeIcon, onSelect: () => view.open(row) },
            {
              label: addon ? 'Edit' : 'Configure',
              icon: addon ? PencilIcon : SettingsIcon,
              onSelect: () => (addon ? setForm({ row }) : setConfig(row)),
            },
          ]
          if (row.kind === 'CORE')
            return [
              ...list,
              {
                label: 'Core modules cannot be disabled',
                icon: PowerOffIcon,
                disabled: true,
                separated: true,
                onSelect: () => undefined,
              },
            ]
          return row.status === 'INACTIVE'
            ? [
                ...list,
                { label: 'Enable', icon: PowerIcon, separated: true, onSelect: () => toggle(row, true) },
              ]
            : [
                ...list,
                {
                  label: 'Disable',
                  icon: PowerOffIcon,
                  destructive: true,
                  separated: true,
                  onSelect: () => setToDisable(row),
                },
              ]
        }}
        details={{
          title: (r) => (
            <>
              <span>{r.name}</span>
              <StatusBadge value={r.status} />
            </>
          ),
          description: (r) =>
            `${r.kind === 'ADD_ON' ? 'Add-on' : r.kind === 'OPTIONAL' ? 'Optional module' : 'Core module'} · ${CATEGORY_LABEL[r.category]}`,
          body: (r) => (
            <>
              <p className="text-sm">{r.description}</p>
              <DetailList
                items={[
                  { label: 'Module ID', value: <span className="font-mono text-xs">{r.id}</span> },
                  { label: 'CRM products', value: productText(r.products) },
                  {
                    label: 'Pricing',
                    value: r.priceMonthly === null ? PRICING_LABEL[r.pricing] : money(r.priceMonthly),
                  },
                  {
                    label: 'Usage cap',
                    value: r.usageCapActions ? `${num(r.usageCapActions)} actions per month` : 'No cap',
                  },
                  { label: 'Documented in', value: r.pdfReference },
                  {
                    label: 'Last updated',
                    value: `${formatDate(r.updatedAt)} by ${userName(r.updatedByUserId)}`,
                  },
                ]}
              />
              <DetailsSection title="Tenants using it">
                <DetailList
                  items={[
                    { label: 'Total', value: r.tenantsTotal },
                    { label: 'Through their plan', value: r.tenantsViaPlan },
                    { label: 'Bought as an add-on', value: r.tenantsViaAddon },
                    { label: 'In trial', value: r.tenantsTrial },
                  ]}
                />
                <p className="text-muted-foreground text-sm">
                  Plans and licenses are managed in{' '}
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={crmPath(crm, '/super-admin/plans')}
                  >
                    Plans
                  </Link>{' '}
                  and{' '}
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={crmPath(crm, '/super-admin/licenses')}
                  >
                    Licenses
                  </Link>
                  .
                </p>
              </DetailsSection>
              <Alert>
                <AlertDescription>
                  Mock data: enabling or disabling here changes this tab only. No tenant is changed and
                  nothing is billed.
                </AlertDescription>
              </Alert>
            </>
          ),
          footer: (r) => (
            <Button variant="outline" onClick={() => (addon ? setForm({ row: r }) : setConfig(r))}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              {addon ? 'Edit add-on' : 'Configure module'}
            </Button>
          ),
        }}
      />
      <FormDialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        title={form?.row ? `Edit ${form.row.name}` : addon ? 'New add-on' : 'New optional module'}
        description="Saved in this session only. Nothing is billed or provisioned."
        fields={fieldsFor(variant, rows, form?.row?.id ?? null)}
        initial={initial(form?.row ?? null)}
        submitLabel={form?.row ? 'Save changes' : 'Create'}
        onSubmit={submit}
      />
      <FormDialog
        open={config !== null}
        onOpenChange={(open) => !open && setConfig(null)}
        title={`Configure ${config?.name ?? ''}`}
        description="Usage cap and status of this module for the platform."
        fields={[
          {
            name: 'cap',
            label: 'Usage cap, actions per month (optional)',
            type: 'number',
            min: 1,
            max: 10_000_000,
          },
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            required: true,
            options: optionsOf(STATUS_LABEL),
            validate: (v) =>
              config?.kind === 'CORE' && v !== 'ACTIVE' && v !== 'TRIAL'
                ? 'A core module stays active or in trial'
                : null,
          },
        ]}
        initial={{ cap: config?.usageCapActions?.toString() ?? '', status: config?.status ?? 'ACTIVE' }}
        submitLabel="Save configuration"
        onSubmit={(values) => {
          if (!config) return
          const cap = String(values.cap).trim()
          data.patch(config.id, {
            usageCapActions: cap === '' ? null : Number(cap),
            status: values.status as ModuleStatus,
            updatedAt: data.now(),
            updatedByUserId: data.actingUserId,
          })
          notify.success('Configuration saved', `${config.name} was changed in this session only.`)
        }}
      />
      <ConfirmDialog
        open={toDisable !== null}
        onOpenChange={(open) => !open && setToDisable(null)}
        title={`Disable ${toDisable?.name ?? 'this module'}?`}
        description={
          toDisable
            ? `${toDisable.tenantsTotal} tenant${toDisable.tenantsTotal === 1 ? '' : 's'} have it in the sample data. In this prototype only this tab changes: no tenant is touched and nothing is billed.`
            : ''
        }
        confirmLabel="Disable"
        destructive
        onConfirm={() => toDisable && toggle(toDisable, false)}
      />
    </div>
  )
}

export const AddOnsPage = ({ crm }: { crm: CrmModule }) => <ModuleCatalogPage crm={crm} variant="addon" />
export const OptionalModulesPage = ({ crm }: { crm: CrmModule }) => (
  <ModuleCatalogPage crm={crm} variant="optional" />
)
