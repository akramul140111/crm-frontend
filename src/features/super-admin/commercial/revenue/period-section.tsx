'use client'

import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BlocksIcon,
  BotIcon,
  BuildingIcon,
  CircleAlertIcon,
  CircleDollarSignIcon,
  HandshakeIcon,
  HouseIcon,
  LandmarkIcon,
  PuzzleIcon,
  TrendingUpIcon,
} from 'lucide-react'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  SOURCE_KEYS,
  SOURCE_LABEL,
  type Figures,
  type PeriodRevenue,
} from '@/features/super-admin/commercial/revenue/period-revenue'
import { PERIOD_PREVIOUS, type RevenuePeriod } from '@/features/super-admin/commercial/revenue/periods'
import { formatChange, formatMoney, percentChange } from '@/features/super-admin/commercial/shared/format'
import { formatNumber } from '@/features/super-admin/platform-control/shared/format'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

/**
 * The change from the previous period: an arrow in the status colour, the percent, and what it is compared with.
 * For a cost (`increaseIsBad`) a rise is red and a fall is green; for revenue it is the other way round.
 */
export function ChangeHint({
  current,
  previous,
  previousWord,
  noun = 'revenue',
  increaseIsBad = false,
}: {
  current: number
  previous: number
  previousWord: string
  noun?: string
  increaseIsBad?: boolean
}) {
  const change = percentChange(current, previous)
  if (change === null) {
    return (
      <>
        {previous === 0 && current === 0
          ? `No ${noun} ${previousWord} either`
          : `No ${noun} ${previousWord} to compare with`}
      </>
    )
  }
  const Arrow = change >= 0 ? ArrowUpRightIcon : ArrowDownRightIcon
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <Arrow
        aria-hidden
        className={cn('size-3.5', change >= 0 !== increaseIsBad ? 'text-success' : 'text-destructive')}
      />
      <span className="text-foreground font-medium">{formatChange(change)}</span>
      <span>
        vs {formatMoney(previous)} {previousWord}
      </span>
    </span>
  )
}

/**
 * The ten period cards: the revenue of the current day, week, month or year, split by source and by CRM, with
 * the growth and the failed payments, each compared with the previous equivalent period. The two CRM cards come
 * from each product's own data; the one for the CRM that is not open is for comparison only and is not part of
 * this page's totals.
 */
export function PeriodCards({
  crm,
  period,
  byCrm,
}: {
  crm: CrmModule
  period: RevenuePeriod
  byCrm: Readonly<Record<CrmModule, PeriodRevenue>>
}) {
  const own = byCrm[crm]
  const { current, previous } = own
  const word = PERIOD_PREVIOUS[period]
  const sourceIcon = {
    tenant: BuildingIcon,
    wlp: HandshakeIcon,
    addOn: PuzzleIcon,
    optional: BlocksIcon,
    aiCredit: BotIcon,
  } as const
  const source = (key: (typeof SOURCE_KEYS)[number], hint: string) => (
    <StatCard
      key={key}
      label={SOURCE_LABEL[key]}
      value={formatMoney(current[key])}
      hint={
        <>
          {hint}
          <br />
          <ChangeHint current={current[key]} previous={previous[key]} previousWord={word} />
        </>
      }
      icon={sourceIcon[key]}
    />
  )
  const productCard = (product: CrmModule) => {
    const figures = byCrm[product]
    const isOpen = product === crm
    return (
      <StatCard
        key={product}
        label={`${crmOption(product).label} Revenue`}
        value={formatMoney(figures.current.total)}
        hint={
          <>
            {isOpen
              ? 'This page’s CRM, the same as Total Revenue'
              : 'For comparison only, not in this page’s totals'}
            <br />
            <ChangeHint
              current={figures.current.total}
              previous={figures.previous.total}
              previousWord={word}
            />
          </>
        }
        icon={product === 'mortgage' ? LandmarkIcon : HouseIcon}
      />
    )
  }

  return (
    <section aria-label="Revenue by period">
      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total Revenue"
          value={formatMoney(current.total)}
          hint={
            <>
              All sources, {own.label}
              <br />
              <ChangeHint current={current.total} previous={previous.total} previousWord={word} />
            </>
          }
          icon={CircleDollarSignIcon}
        />
        {source('tenant', 'Subscriptions and tenant payments')}
        {source('wlp', 'Fees from white-label partners')}
        {source('addOn', 'Add-on modules')}
        {source('optional', 'Optional modules')}
        {CRM_MODULES.map(productCard)}
        {source('aiCredit', 'AI credit purchases')}
        <StatCard
          label="Revenue Growth"
          value={formatChange(own.growth)}
          valueClassName={own.growth !== null && own.growth < 0 ? 'text-destructive' : undefined}
          hint={
            own.growth === null
              ? `No revenue ${word} to compare with`
              : `${formatMoney(current.total)} against ${formatMoney(previous.total)} ${word}`
          }
          icon={TrendingUpIcon}
        />
        <StatCard
          label="Failed Payments"
          value={formatNumber(current.failedCount)}
          valueClassName={current.failedCount > 0 ? 'text-destructive' : undefined}
          hint={
            <>
              Amount not collected: {formatMoney(current.failedAmount)}
              <br />
              {formatNumber(previous.failedCount)} failed ({formatMoney(previous.failedAmount)}) {word}
            </>
          }
          icon={CircleAlertIcon}
        />
      </StatGrid>
    </section>
  )
}

/** The revenue of the period by source, next to the previous period, with each source's share and change. */
export function SourceTable({ revenue }: { revenue: PeriodRevenue }) {
  const { current, previous } = revenue
  const share = (value: number, total: number) => (total > 0 ? `${Math.round((value / total) * 100)}%` : '–')
  const change = (now: number, before: number) => formatChange(percentChange(now, before))
  const rows = (figures: Figures) =>
    SOURCE_KEYS.map((key) => ({ key, label: SOURCE_LABEL[key], now: figures[key], before: previous[key] }))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Revenue by source</CardTitle>
        <CardDescription>
          Each source for {revenue.label}, next to {revenue.previousLabel}. The sources add up to the total.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableCaption className="sr-only">Revenue by source for {revenue.label}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">{revenue.label}</TableHead>
              <TableHead className="text-right">{revenue.previousLabel}</TableHead>
              <TableHead className="text-right">Change</TableHead>
              <TableHead className="text-right">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows(current).map((row) => (
              <TableRow key={row.key}>
                <TableCell>{row.label}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(row.now)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(row.before)}</TableCell>
                <TableCell className="text-right tabular-nums">{change(row.now, row.before)}</TableCell>
                <TableCell className="text-right tabular-nums">{share(row.now, current.total)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell>Failed payments (count)</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(current.failedCount)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(previous.failedCount)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {change(current.failedCount, previous.failedCount)}
              </TableCell>
              <TableCell className="text-right">–</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Failed payments (amount not collected)</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(current.failedAmount)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(previous.failedAmount)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {change(current.failedAmount, previous.failedAmount)}
              </TableCell>
              <TableCell className="text-right">–</TableCell>
            </TableRow>
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>Total revenue</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(current.total)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(previous.total)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {change(current.total, previous.total)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{share(current.total, current.total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  )
}
