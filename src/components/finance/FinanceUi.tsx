import { Fragment, useState, type ReactNode } from 'react'
import { BarChart3, ChevronDown, ChevronRight, Download, Table2 } from 'lucide-react'
import { Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/components/seller/SellerNav'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate, formatDateTime } from '@/lib/format'
import { formatPrice2 } from '@/pages/store/CartPage'
import { daysAgo, isoDay, saveBlob } from '@/services/financeService'
import type { DailyPoint, LedgerEntry, Posting, Settlement, SettlementStatus } from '@/types/finance'
import { SETTLEMENT_STATUS_LABELS } from '@/types/finance'

/* Shared pieces of the Phase 7 finance and report screens (seller and admin). */

export const money = formatPrice2
export const num = (v: number) => v.toLocaleString('en-IN')
export const pct = (v: number) => `${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`
/** A report day ("2026-11-12" or "2026-11-12T00:00:00Z") as a local date without shifting the day. */
export const dayLabel = (day: string, long = false) => {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-IN', long ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
}

// ---------------------------------------------------------------- Period

export interface Period {
  from: string
  to: string
}

export const lastDays = (n: number): Period => ({ from: daysAgo(n - 1), to: isoDay(new Date()) })
export const monthToDate = (): Period => {
  const d = new Date()
  return { from: isoDay(new Date(d.getFullYear(), d.getMonth(), 1)), to: isoDay(d) }
}

const PRESETS: Array<{ label: string; get: () => Period }> = [
  { label: '7 days', get: () => lastDays(7) },
  { label: '30 days', get: () => lastDays(30) },
  { label: '90 days', get: () => lastDays(90) },
  { label: 'This month', get: monthToDate },
]

/** Date range control: presets plus from / to dates (India time, both inclusive). */
export function PeriodPicker({ value, onChange, children }: { value: Period; onChange: (p: Period) => void; children?: ReactNode }) {
  const activePreset = PRESETS.find((p) => {
    const v = p.get()
    return v.from === value.from && v.to === value.to
  })?.label
  return (
    <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
      <div className="inline-flex flex-wrap rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Period">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(p.get())}
            aria-pressed={activePreset === p.label}
            className={cn('rounded-md px-3 py-1.5 text-xs font-semibold', activePreset === p.label ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {p.label}
          </button>
        ))}
      </div>
      <label className="text-xs text-slate-500">
        From
        <input type="date" className="input mt-1 py-1.5 text-sm" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} />
      </label>
      <label className="text-xs text-slate-500">
        To
        <input type="date" className="input mt-1 py-1.5 text-sm" value={value.to} min={value.from} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })} />
      </label>
      {children && <div className="ml-auto flex flex-wrap items-end gap-2">{children}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- Tiles

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'good' }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-extrabold text-navy-900 tabular-nums">{value}</p>
      {sub && <p className={cn('mt-1 text-xs', tone === 'warn' ? 'font-medium text-amber-700' : tone === 'good' ? 'text-emerald-700' : 'text-slate-500')}>{sub}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- Chart

const niceCeil = (v: number) => {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v) ?? 10 * p
}
const compact = (v: number) => (v >= 10_000_000 ? `₹${+(v / 10_000_000).toFixed(1)}Cr` : v >= 100_000 ? `₹${+(v / 100_000).toFixed(1)}L` : v >= 1000 ? `₹${+(v / 1000).toFixed(1)}k` : `₹${v}`)

/**
 * One series per day (order value), with a hover / focus tooltip carrying orders and value, and a table view.
 * Single series, so the title names it and there is no legend.
 */
export function DailyChart({ data, title, valueLabel = 'Order value' }: { data: DailyPoint[]; title: string; valueLabel?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [active, setActive] = useState<number | null>(null)
  const max = niceCeil(Math.max(...data.map((d) => d.amount), 0) * 1.1)
  const ticks = [0, 0.5, 1].map((t) => t * max)
  const labelEvery = Math.max(1, Math.ceil(data.length / 8))
  const total = data.reduce((s, d) => s + d.amount, 0)
  const orders = data.reduce((s, d) => s + d.orders, 0)

  return (
    <section className="card p-5" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          <p className="text-xs text-slate-500">
            {valueLabel} per day · {money(total)} from {num(orders)} orders
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Chart view">
          {(['chart', 'table'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium', view === v ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}>
              {v === 'chart' ? <BarChart3 className="h-3.5 w-3.5" aria-hidden /> : <Table2 className="h-3.5 w-3.5" aria-hidden />}
              {v === 'chart' ? 'Chart' : 'Table'}
            </button>
          ))}
        </div>
      </div>

      {view === 'table' ? (
        <div className="mt-4 max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 font-medium">Day</th>
                <th className="py-2 text-right font-medium">Orders</th>
                <th className="py-2 text-right font-medium">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.day} className="border-b border-slate-100">
                  <td className="py-1.5 text-navy-900">{dayLabel(d.day, true)}</td>
                  <td className="py-1.5 text-right tabular-nums">{d.orders}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{money(d.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <div className="relative h-52 w-12 shrink-0 text-right text-[11px] text-slate-400" aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 tabular-nums" style={{ bottom: `${(t / max) * 100}%`, transform: 'translateY(50%)' }}>
                {compact(t)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-52" aria-hidden>
              {ticks.map((t) => (
                <div key={t} className={cn('absolute inset-x-0 border-t', t === 0 ? 'border-slate-300' : 'border-dashed border-slate-100')} style={{ bottom: `${(t / max) * 100}%` }} />
              ))}
            </div>
            <ul className="relative flex h-52 items-end gap-[2px]">
              {data.map((d, i) => {
                const h = (d.amount / max) * 100
                return (
                  <li key={d.day} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
                    <button
                      type="button"
                      className="group flex h-full w-full items-end justify-center focus:outline-none"
                      onMouseEnter={() => setActive(i)}
                      onMouseLeave={() => setActive(null)}
                      onFocus={() => setActive(i)}
                      onBlur={() => setActive(null)}
                      aria-label={`${dayLabel(d.day, true)}: ${money(d.amount)} from ${d.orders} orders`}
                    >
                      <span
                        className={cn('w-full max-w-7 rounded-t-[4px] bg-navy-800 transition-opacity', active !== null && active !== i && 'opacity-40', 'group-focus-visible:ring-2 group-focus-visible:ring-gold-400')}
                        style={{ height: d.amount > 0 ? `${Math.max(h, 1.5)}%` : '0' }}
                      />
                    </button>
                    {active === i && (
                      <div
                        role="tooltip"
                        className={cn('pointer-events-none absolute z-10 -translate-y-2 rounded-lg bg-navy-950 px-3 py-2 text-xs whitespace-nowrap text-white shadow-lg', i > data.length * 0.7 ? 'right-0' : i < data.length * 0.3 ? 'left-0' : '')}
                        style={{ bottom: `${h}%` }}
                      >
                        <p className="font-semibold">{dayLabel(d.day, true)}</p>
                        <p className="text-navy-200">
                          {money(d.amount)} · {d.orders} order{d.orders === 1 ? '' : 's'}
                        </p>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="mt-1.5 flex gap-[2px] text-[11px] text-slate-500" aria-hidden>
              {data.map((d, i) => (
                <span key={d.day} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
                  {i % labelEvery === 0 ? dayLabel(d.day) : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

/** Horizontal magnitude bars for a short labelled list (one hue; the numbers are printed). */
export function BarList({ items, format = num }: { items: Array<{ key: string; label: string; value: number; sub?: string }>; format?: (v: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 1)
  if (items.length === 0) return <p className="text-sm text-slate-500">Nothing in this period.</p>
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.key}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate text-navy-900">{i.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {format(i.value)}
              {i.sub && <span className="ml-1 text-xs font-normal text-slate-500">{i.sub}</span>}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100">
            <div className="h-1.5 rounded-full bg-navy-700" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------- Lists

export function Pager<T>({ page, noun, onPage }: { page: PagedResult<T>; noun: string; onPage: (n: number) => void }) {
  if (page.totalPages <= 1) return null
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
      <span className="text-slate-500">
        {num(page.totalCount)} {noun} · page {page.pageNumber} of {page.totalPages}
      </span>
      <div className="flex gap-2">
        <button type="button" className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => onPage(page.pageNumber - 1)}>
          Previous
        </button>
        <button type="button" className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => onPage(page.pageNumber + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}

const SETTLEMENT_STYLES: Record<SettlementStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-400/30',
}

export function SettlementStatusBadge({ status }: { status: SettlementStatus }) {
  return <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', SETTLEMENT_STYLES[status])}>{SETTLEMENT_STATUS_LABELS[status]}</span>
}

export const Amount = ({ value, className }: { value: number; className?: string }) => (
  <span className={cn('font-semibold tabular-nums', value < 0 ? 'text-red-700' : 'text-navy-900', className)}>{value < 0 ? `−${money(-value)}` : money(value)}</span>
)

/** Ledger rows (newest first). showSeller adds the seller column for admins. */
export function LedgerTable({ items, showSeller = false, empty = 'No entries.' }: { items: LedgerEntry[]; showSeller?: boolean; empty?: string }) {
  const showBalance = items.some((e) => e.balance !== undefined && e.balance !== null)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2.5 font-medium">Date</th>
            {showSeller && <th className="px-4 py-2.5 font-medium">Seller</th>}
            <th className="px-4 py-2.5 font-medium">Entry</th>
            <th className="px-4 py-2.5 font-medium">Available on</th>
            <th className="px-4 py-2.5 font-medium">Payout</th>
            <th className="px-4 py-2.5 text-right font-medium">Amount</th>
            {showBalance && <th className="px-4 py-2.5 text-right font-medium">Balance</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          )}
          {items.map((e) => (
            <tr key={e.id} className="hover:bg-slate-50/70">
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{formatDate(e.createdAt)}</td>
              {showSeller && (
                <td className="px-4 py-2.5">
                  <p className="font-medium text-navy-900">{e.sellerName}</p>
                  <p className="font-mono text-xs text-slate-500">{e.sellerCode}</p>
                </td>
              )}
              <td className="px-4 py-2.5">
                <p className="font-medium text-navy-900">{e.entryLabel}</p>
                <p className="text-xs text-slate-500">{e.description}</p>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{formatDate(e.availableOn)}</td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                {e.settlementNumber ? (
                  <span className="text-xs">
                    <span className="font-mono">{e.settlementNumber}</span> {e.settlementStatus && <SettlementStatusBadge status={e.settlementStatus} />}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">Not yet</span>
                )}
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                <Amount value={e.amount} />
              </td>
              {showBalance && <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-slate-600">{e.balance !== undefined && e.balance !== null ? money(e.balance) : ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Posted orders with the sale-to-net calculation; a row expands to the per-line commission. */
export function PostingsTable({ items, showSeller = false }: { items: Posting[]; showSeller?: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2.5 font-medium">Order</th>
            {showSeller && <th className="px-4 py-2.5 font-medium">Seller</th>}
            <th className="px-4 py-2.5 text-right font-medium">Sale</th>
            <th className="px-4 py-2.5 text-right font-medium">Refund</th>
            <th className="px-4 py-2.5 text-right font-medium">Commission + GST</th>
            <th className="px-4 py-2.5 text-right font-medium">TCS</th>
            <th className="px-4 py-2.5 text-right font-medium">Shipping</th>
            <th className="px-4 py-2.5 text-right font-medium">Net</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                No posted orders yet. Orders are posted once the return window has closed.
              </td>
            </tr>
          )}
          {items.map((p) => (
            <Fragment key={p.sellerOrderId}>
              <tr className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5">
                  <button type="button" className="flex items-start gap-1.5 text-left" onClick={() => setOpen(open === p.sellerOrderId ? null : p.sellerOrderId)} aria-expanded={open === p.sellerOrderId}>
                    {open === p.sellerOrderId ? <ChevronDown className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden /> : <ChevronRight className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />}
                    <span>
                      <span className="block font-mono font-semibold text-navy-900">{p.subOrderNumber}</span>
                      <span className="block text-xs text-slate-500">
                        {p.isRto ? (p.deliveredAt ? `RTO ${formatDate(p.deliveredAt)}` : 'RTO') : p.deliveredAt ? `Delivered ${formatDate(p.deliveredAt)}` : ''} · posted {formatDate(p.postedAt)}
                      </span>
                      {p.isRto && <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Not delivered (RTO): 0% commission</span>}
                    </span>
                  </button>
                </td>
                {showSeller && <td className="px-4 py-2.5 text-navy-900">{p.sellerName}</td>}
                <td className="px-4 py-2.5 text-right tabular-nums">{money(p.saleAmount)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{p.refundAmount ? `−${money(p.refundAmount)}` : '-'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">−{money(p.commission + p.commissionGst)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">−{money(p.tcs)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums" title={shippingTitle(p)}>{shippingCell(p)}</td>
                <td className="px-4 py-2.5 text-right">
                  <Amount value={p.netAmount} />
                </td>
              </tr>
              {open === p.sellerOrderId && (
                <tr className="bg-slate-50/60">
                  <td colSpan={8} className="px-4 py-3">
                    <table className="w-full text-xs">
                      <thead className="text-left text-slate-500">
                        <tr>
                          <th className="py-1 font-medium">Item</th>
                          <th className="py-1 text-right font-medium">Qty (returned)</th>
                          <th className="py-1 text-right font-medium">Sale value</th>
                          <th className="py-1 text-right font-medium">VIENTO coupon</th>
                          <th className="py-1 text-right font-medium">Returned</th>
                          <th className="py-1 text-right font-medium">Taxable value</th>
                          <th className="py-1 text-right font-medium">Commission</th>
                        </tr>
                      </thead>
                      <tbody>
                        {p.lines.map((l) => (
                          <tr key={l.orderItemId} className="border-t border-slate-200/70">
                            <td className="py-1.5">
                              {l.product} <span className="text-slate-400">{l.sku}</span>
                            </td>
                            <td className="py-1.5 text-right tabular-nums">
                              {l.qty}
                              {l.refundedQty ? ` (${l.refundedQty})` : ''}
                            </td>
                            <td className="py-1.5 text-right tabular-nums">{money(l.saleValue)}</td>
                            <td className="py-1.5 text-right tabular-nums">{l.platformDiscount ? money(l.platformDiscount) : '-'}</td>
                            <td className="py-1.5 text-right tabular-nums">{l.refundValue ? `−${money(l.refundValue)}` : '-'}</td>
                            <td className="py-1.5 text-right tabular-nums">{money(l.taxableValue)}</td>
                            <td className="py-1.5 text-right tabular-nums">
                              {money(l.commission)} <span className="text-slate-500">({pct(l.commissionPercent)}, {l.commissionSource})</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <ShippingBreakdown p={p} />
                    <p className="mt-2 text-xs text-slate-500">
                      TCS {pct(p.tcsPercent)} of the taxable value {money(p.taxableValue)}. The sale value includes any VIENTO-funded coupon, which VIENTO pays you.
                    </p>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Breakdown, bank details, orders and entries of one settlement. */
export function SettlementDetail({ s }: { s: Settlement }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Net payout" value={money(s.netAmount)} sub={<SettlementStatusBadge status={s.status} />} />
        <Kpi label="Credits" value={money(s.gross)} sub={`${s.orderCount} order${s.orderCount === 1 ? '' : 's'} · ${s.entryCount} entries`} />
        <Kpi label="Deductions" value={`−${money(s.deductions)}`} sub="Refunds, commission, GST, TCS" />
        <Kpi
          label={s.status === 'paid' ? 'Paid' : 'Bank account'}
          value={<span className="text-base">{s.bankName ?? 'Bank'} ••{s.bankAccountLast4}</span>}
          sub={s.status === 'paid' ? `UTR ${s.utrNumber} · ${s.paidAt ? formatDateTime(s.paidAt) : ''}` : s.bankIfsc}
        />
      </div>

      <section className="card p-5">
        <h3 className="text-sm font-bold">Breakdown</h3>
        <dl className="mt-3 divide-y divide-slate-100 text-sm">
          {s.breakdown.map((b) => (
            <div key={b.entryType} className="flex justify-between py-2">
              <dt className="text-slate-600">
                {b.label} <span className="text-xs text-slate-400">({b.count})</span>
              </dt>
              <dd>
                <Amount value={b.amount} />
              </dd>
            </div>
          ))}
          <div className="flex justify-between py-2 font-bold">
            <dt>Net payout</dt>
            <dd className="tabular-nums">{money(s.netAmount)}</dd>
          </div>
        </dl>
        {s.note && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{s.note}</p>}
      </section>

      {s.orders.length > 0 && (
        <section className="card overflow-hidden">
          <h3 className="px-5 pt-4 text-sm font-bold">Orders in this payout</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Order</th>
                  <th className="px-4 py-2.5 text-right font-medium">Sale</th>
                  <th className="px-4 py-2.5 text-right font-medium">Refund</th>
                  <th className="px-4 py-2.5 text-right font-medium">Commission + GST</th>
                  <th className="px-4 py-2.5 text-right font-medium">TCS</th>
                  <th className="px-4 py-2.5 text-right font-medium">Shipping</th>
                  <th className="px-4 py-2.5 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {s.orders.map((o) => (
                  <tr key={o.sellerOrderId}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono font-semibold text-navy-900">{o.subOrderNumber}</p>
                      <p className="text-xs text-slate-500">Delivered {formatDate(o.deliveredAt)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{money(o.saleAmount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.refundAmount ? `−${money(o.refundAmount)}` : '-'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">−{money(o.commission + o.commissionGst)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">−{money(o.tcs)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.shippingCredit ? money(o.shippingCredit) : '-'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Amount value={o.netAmount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card overflow-hidden">
        <h3 className="px-5 pt-4 text-sm font-bold">Entries</h3>
        <div className="mt-2">
          <LedgerTable items={s.entries} />
        </div>
      </section>
    </div>
  )
}

/** A button that downloads a file from the API (CSV / PDF) and saves it. */
export function DownloadButton({ label, fileName, get, className }: { label: string; fileName: string; get: () => Promise<Blob>; className?: string }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      saveBlob(await get(), fileName)
    } catch (e) {
      toast.error('Download failed', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className={cn('btn btn-outline btn-sm', className)} disabled={busy} onClick={() => void run()}>
      {busy ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" aria-hidden />} {label}
    </button>
  )
}


/** Net shipping for a posted seller order: delivery credit (self-ship) minus this parcel's courier charges. */
function shippingNet(p: Posting) {
  return (p.shippingCredit ?? 0) - (p.forwardShippingDeduction ?? 0) - (p.rtoShippingDeduction ?? 0) - (p.returnShippingDeduction ?? 0)
}

function shippingCell(p: Posting) {
  const net = shippingNet(p)
  if (net === 0) return '-'
  return net > 0 ? money(net) : `−${money(-net)}`
}

function shippingTitle(p: Posting) {
  const parts: string[] = []
  if (p.forwardShippingDeduction) parts.push(`Courier charge ${money(p.forwardShippingDeduction)}`)
  if (p.rtoShippingDeduction) parts.push(`RTO charge ${money(p.rtoShippingDeduction)}`)
  if (p.returnShippingDeduction) parts.push(`Your share of return pickup ${money(p.returnShippingDeduction)}`)
  if (p.shippingCredit) parts.push(`Delivery fee credit ${money(p.shippingCredit)}`)
  return parts.join(' · ') || undefined
}

/** Per-seller-order shipping deductions, shown under the line breakdown. */
function ShippingBreakdown({ p }: { p: Posting }) {
  const rows: Array<[string, number]> = []
  if (p.forwardShippingDeduction) rows.push(['Courier charge for this parcel (100%)', -p.forwardShippingDeduction])
  if (p.rtoShippingDeduction) rows.push(['RTO charge, parcel returned to you (100%)', -p.rtoShippingDeduction])
  if (p.returnShippingDeduction) rows.push(['Your share of the return pickup charge (the buyer paid the other share)', -p.returnShippingDeduction])
  if (p.shippingCredit) rows.push(['Delivery fee credit (self-shipped)', p.shippingCredit])
  if (rows.length === 0 && !p.codFeeAmount) return null
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs">
      <p className="font-semibold text-navy-900">Shipping for {p.subOrderNumber}</p>
      <dl className="mt-1 space-y-0.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-slate-600">{label}</dt>
            <dd className="tabular-nums">{value < 0 ? `−${money(-value)}` : money(value)}</dd>
          </div>
        ))}
      </dl>
      {p.codFeeAmount ? (
        <p className="mt-1 text-slate-500">The buyer's cash on delivery fee for this parcel ({money(p.codFeeAmount)}) is kept by VIENTO and is not part of your payout.</p>
      ) : null}
    </div>
  )
}
