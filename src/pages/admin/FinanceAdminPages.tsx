import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Play, Plus, Trash2, Wallet } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ConfirmDialog, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { errorMessage } from '@/components/seller/SellerNav'
import {
  DownloadButton,
  Kpi,
  LedgerTable,
  money,
  monthToDate,
  num,
  Pager,
  PeriodPicker,
  pct,
  PostingsTable,
  SettlementDetail,
  SettlementStatusBadge,
  type Period,
} from '@/components/finance/FinanceUi'
import { StatementView } from '@/pages/seller/SellerPaymentsPages'
import { useAdminAuth } from '@/context/AdminAuthContext'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate, formatDateTime } from '@/lib/format'
import { adminSellerService, type SellerListItem } from '@/services/adminSellerService'
import { adminFinanceService } from '@/services/financeService'
import {
  LEDGER_TYPE_LABELS,
  SETTLEMENT_STATUS_LABELS,
  type CodCollectionList,
  type CommissionPreview,
  type CommissionRule,
  type CommissionScope,
  type FinanceOverview,
  type LedgerEntry,
  type LedgerEntryType,
  type LedgerParams,
  type MarketplaceSettings,
  type Posting,
  type PostingParams,
  type SaveCommissionRule,
  type Settlement,
  type SettlementListItem,
  type SettlementParams,
  type SettlementStatus,
  type Statement,
} from '@/types/finance'

/* ======================================================================
   Admin > Finance (finance.view; changes need finance.payout):
   /admin/finance            overview, commission, ledger, posted orders, COD, statements
   /admin/settlements        payouts (generate, mark paid, cancel)
   /admin/settlements/:id    one payout
   ====================================================================== */

export const useCanPay = () => {
  const { session } = useAdminAuth()
  return !!session?.permissions.includes('finance.payout')
}

/** Approved sellers for pickers (needs sellers.review; falls back to an id box). */
function useSellers() {
  const [sellers, setSellers] = useState<SellerListItem[] | null>(null)
  useEffect(() => {
    adminSellerService
      .list({ status: 'approved', pageSize: 100, sortBy: 'storeName', sortDir: 'asc' })
      .then((p) => setSellers(p.items))
      .catch(() => setSellers([]))
  }, [])
  return sellers
}

function SellerSelect({ value, onChange, allLabel, id }: { value?: number; onChange: (id?: number) => void; allLabel?: string; id?: string }) {
  const sellers = useSellers()
  if (sellers && sellers.length === 0)
    return (
      <input
        id={id}
        className="input max-w-[12rem]"
        type="number"
        min={1}
        placeholder="Seller id"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
        aria-label="Seller id"
      />
    )
  return (
    <select id={id} className="input max-w-[16rem]" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)} aria-label="Seller">
      {allLabel !== undefined ? <option value="">{allLabel}</option> : <option value="">Choose a seller…</option>}
      {(sellers ?? []).map((s) => (
        <option key={s.id} value={s.id}>
          {s.storeName ?? s.sellerCode} ({s.sellerCode})
        </option>
      ))}
    </select>
  )
}

function usePaged<T, P>(fetch: (p: P) => Promise<PagedResult<T>>, initial: P) {
  const [params, setParams] = useState<P>(initial)
  const [page, setPage] = useState<PagedResult<T> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await fetch(params))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the list.'))
    }
  }, [params])
  useEffect(() => {
    void load()
  }, [load])
  return { params, setParams, page, error, load }
}

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'commission', label: 'Commission' },
  { key: 'marketplace', label: 'Marketplace rules' },
  { key: 'ledger', label: 'Ledger' },
  { key: 'postings', label: 'Posted orders' },
  { key: 'statement', label: 'Statements' },
  { key: 'cod', label: 'COD remittance' },
] as const
type Tab = (typeof TABS)[number]['key']

export function FinanceAdminPage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'overview') as Tab
  return (
    <>
      <AdminPageHeader
        title="Finance"
        description="Seller money: commission, the ledger, posted orders, statements and courier COD. Payouts are under Settlements."
        actions={
          <Link to="/admin/settlements" className="btn btn-primary">
            <Wallet className="h-4 w-4" aria-hidden /> Settlements
          </Link>
        }
      />
      <div className="mb-5 inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Finance">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setParams(t.key === 'overview' ? {} : { tab: t.key }, { replace: true })}
            className={cn('rounded-lg px-4 py-2 text-sm font-semibold', tab === t.key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <OverviewTab />}
      {tab === 'commission' && <CommissionTab />}
      {tab === 'marketplace' && <MarketplaceTab />}
      {tab === 'ledger' && <LedgerTab />}
      {tab === 'postings' && <PostingsTab />}
      {tab === 'statement' && <StatementTab />}
      {tab === 'cod' && <CodTab />}
    </>
  )
}

// ---------------------------------------------------------------- Overview

function OverviewTab() {
  const toast = useToast()
  const canPay = useCanPay()
  const [o, setO] = useState<FinanceOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setO(await adminFinanceService.overview())
    } catch (e) {
      setError(errorMessage(e, 'Could not load the finance overview.'))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const run = async () => {
    setRunning(true)
    try {
      const r = await adminFinanceService.runPosting()
      if (r.failed > 0) toast.error(`${r.posted} posted, ${r.failed} failed`, r.errors.slice(0, 2).join(' '))
      else toast.success(r.posted ? `${r.posted} order${r.posted === 1 ? '' : 's'} posted` : 'Nothing to post', r.posted ? `Net ${money(r.netPosted)} added to seller ledgers.` : `${r.checked} checked.`)
      void load()
    } catch (e) {
      toast.error('Posting failed', errorMessage(e, 'Please try again.'))
    } finally {
      setRunning(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!o) return <PageLoader />
  const t = o.totals
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Available to settle" value={money(t.availableToSettle)} sub="Goes into the next settlement run" />
        <Kpi label="On hold" value={money(t.onHold)} sub={`Released ${o.settlementDelayDays} days after the return window`} />
        <Kpi label="Payouts to transfer" value={money(t.pendingPayoutAmount)} sub={`${t.pendingPayoutCount} pending settlement(s)`} tone={t.pendingPayoutCount ? 'warn' : undefined} />
        <Kpi label="Paid in the last 30 days" value={money(t.paidLast30Days)} />
        <Kpi label="Delivered, not yet posted" value={num(t.deliveredAwaitingPosting)} sub="Seller orders inside the return window" />
        <Kpi label="Commission (30 days)" value={money(t.commissionLast30Days)} sub={`Plus ${pct(o.commissionGstPercent)} GST, charged to sellers`} />
        <Kpi label="TCS collected (30 days)" value={money(t.tcsLast30Days)} sub={`${pct(o.tcsPercent)} of net taxable value (GSTR-8)`} />
        <div className="card flex flex-col justify-between p-4">
          <p className="text-xs text-slate-500">The finance job posts orders every hour. Run it now after testing a return or delivery.</p>
          {canPay && (
            <button type="button" className="btn btn-outline btn-sm mt-3 self-start" disabled={running} onClick={() => void run()}>
              {running ? <Spinner className="h-4 w-4" /> : <Play className="h-4 w-4" aria-hidden />} Post delivered orders now
            </button>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{o.payoutSchedule}</p>

      <section className="card mt-6 overflow-hidden">
        <h2 className="px-5 pt-4 text-base font-bold">Largest seller balances</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-5 py-2.5 font-medium">Seller</th>
              <th className="px-5 py-2.5 text-right font-medium">Available</th>
              <th className="px-5 py-2.5 text-right font-medium">On hold</th>
              <th className="px-5 py-2.5 font-medium">Next release</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {o.topBalances.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-slate-500">
                  No unsettled seller balances.
                </td>
              </tr>
            )}
            {o.topBalances.map((b) => (
              <tr key={b.sellerId}>
                <td className="px-5 py-2.5">
                  <Link to={`/admin/finance?tab=ledger&sellerId=${b.sellerId}`} className="font-medium text-navy-800 hover:underline">
                    {b.sellerName ?? b.sellerCode}
                  </Link>{' '}
                  <span className="font-mono text-xs text-slate-500">{b.sellerCode}</span>
                </td>
                <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{money(b.available)}</td>
                <td className="px-5 py-2.5 text-right tabular-nums">{money(b.onHold)}</td>
                <td className="px-5 py-2.5 text-slate-500">{b.nextReleaseAt ? formatDate(b.nextReleaseAt) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

// ---------------------------------------------------------------- Commission rules

const SCOPE_LABELS: Record<CommissionScope, string> = { default: 'Default (all sellers)', category: 'Category', seller: 'Seller' }

function CommissionTab() {
  const toast = useToast()
  const canPay = useCanPay()
  const [rules, setRules] = useState<CommissionRule[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CommissionRule | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CommissionRule | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setRules(await adminFinanceService.rules())
    } catch (e) {
      setError(errorMessage(e, 'Could not load the commission rules.'))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await adminFinanceService.deleteRule(deleting.id)
      toast.success('Rule deleted')
      setDeleting(null)
      void load()
    } catch (e) {
      toast.error('Not deleted', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!rules) return <PageLoader />
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-slate-600">
          The most specific rule wins: seller + category, then seller, then category (nearest parent), then the category&apos;s own commission %, then the default rule. Rules apply to orders
          placed from their start date. To change a rate, end the current rule and add a new one so past orders keep their rate.
        </p>
        {canPay && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden /> Add rule
          </button>
        )}
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Applies to</th>
                <th className="px-4 py-2.5 text-right font-medium">Commission</th>
                <th className="px-4 py-2.5 text-right font-medium">Fixed fee / order</th>
                <th className="px-4 py-2.5 font-medium">Effective</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-navy-900">
                      {r.scope === 'default' ? 'All sellers, all categories' : [r.sellerName && `${r.sellerName} (${r.sellerCode})`, r.categoryName].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {SCOPE_LABELS[r.scope]}
                      {r.note ? ` · ${r.note}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{pct(r.percent)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.fixedFee ? money(r.fixedFee) : '-'}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                    {formatDate(r.effectiveFrom)} – {r.effectiveTo ? formatDate(r.effectiveTo) : 'open'}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={cn(
                        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
                        r.isCurrent ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' : r.isActive ? 'bg-sky-50 text-sky-700 ring-sky-600/20' : 'bg-slate-100 text-slate-600 ring-slate-400/30',
                      )}
                    >
                      {r.isCurrent ? 'In force' : r.isActive ? 'Scheduled / ended' : 'Off'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {canPay && (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(r)} aria-label="Edit rule">
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm text-red-600" onClick={() => setDeleting(r)} aria-label="Delete rule">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CommissionPreviewBox />

      {editing && <RuleDialog rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => void load()} />}
      <ConfirmDialog
        open={!!deleting}
        title="Delete this rule?"
        message="Orders already posted keep their commission. Prefer setting an end date so the history stays visible."
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

const toDateInput = (iso?: string) => (iso ? iso.slice(0, 10) : '')
const fromDateInput = (v: string) => (v ? `${v}T00:00:00+05:30` : undefined)

function RuleDialog({ rule, onClose, onSaved }: { rule: CommissionRule | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const { allCategories } = useCatalog()
  const [f, setF] = useState<SaveCommissionRule>(() => ({
    scope: rule?.scope ?? 'category',
    categoryId: rule?.categoryId,
    sellerId: rule?.sellerId,
    percent: rule?.percent ?? 10,
    fixedFee: rule?.fixedFee ?? 0,
    effectiveFrom: rule?.effectiveFrom,
    effectiveTo: rule?.effectiveTo,
    isActive: rule?.isActive ?? true,
    note: rule?.note,
    rowVersion: rule?.rowVersion,
  }))
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<SaveCommissionRule>) => setF((x) => ({ ...x, ...patch }))

  const save = async () => {
    setBusy(true)
    try {
      const body: SaveCommissionRule = {
        ...f,
        sellerId: f.scope === 'seller' ? f.sellerId : undefined,
        categoryId: f.scope === 'default' ? undefined : f.categoryId,
      }
      if (rule) await adminFinanceService.updateRule(rule.id, body)
      else await adminFinanceService.createRule(body)
      toast.success('Commission rule saved')
      onSaved()
      onClose()
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please check the rule.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={rule ? 'Edit commission rule' : 'Add commission rule'}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Applies to" htmlFor="rule-scope">
          <select id="rule-scope" className="input" value={f.scope} onChange={(e) => set({ scope: e.target.value as CommissionScope })} disabled={!!rule}>
            {Object.entries(SCOPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        {f.scope === 'seller' && (
          <Field label="Seller" htmlFor="rule-seller">
            <SellerSelect id="rule-seller" value={f.sellerId} onChange={(sellerId) => set({ sellerId })} />
          </Field>
        )}
        {f.scope !== 'default' && (
          <Field label={f.scope === 'seller' ? 'Category (optional: only this category for the seller)' : 'Category'} htmlFor="rule-category" hint="Sub-categories inherit the rule unless they have their own.">
            <select id="rule-category" className="input" value={f.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{f.scope === 'seller' ? 'All categories' : 'Choose a category…'}</option>
              {allCategories.map((c) => (
                <option key={c.apiId} value={c.apiId}>
                  {c.parentId ? '— ' : ''}
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Commission %" htmlFor="rule-percent" hint="Of the sale value, before GST.">
            <input id="rule-percent" className="input" type="number" min={0} max={50} step={0.01} value={f.percent} onChange={(e) => set({ percent: Number(e.target.value) })} />
          </Field>
          <Field label="Fixed fee per order (₹)" htmlFor="rule-fee">
            <input id="rule-fee" className="input" type="number" min={0} step={0.01} value={f.fixedFee} onChange={(e) => set({ fixedFee: Number(e.target.value) })} />
          </Field>
          <Field label="From" htmlFor="rule-from" hint="Empty: today.">
            <input id="rule-from" className="input" type="date" value={toDateInput(f.effectiveFrom)} onChange={(e) => set({ effectiveFrom: fromDateInput(e.target.value) })} />
          </Field>
          <Field label="Until (optional)" htmlFor="rule-to">
            <input id="rule-to" className="input" type="date" value={toDateInput(f.effectiveTo)} onChange={(e) => set({ effectiveTo: fromDateInput(e.target.value) })} />
          </Field>
        </div>
        <Field label="Note" htmlFor="rule-note">
          <input id="rule-note" className="input" maxLength={300} value={f.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Active
        </label>
      </div>
    </Modal>
  )
}

function CommissionPreviewBox() {
  const { allCategories } = useCatalog()
  const [sellerId, setSellerId] = useState<number>()
  const [categoryId, setCategoryId] = useState<number>()
  const [result, setResult] = useState<CommissionPreview | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!sellerId) return setResult(null)
    setError(null)
    adminFinanceService
      .preview(sellerId, categoryId)
      .then(setResult)
      .catch((e) => setError(errorMessage(e, 'Could not check.')))
  }, [sellerId, categoryId])

  return (
    <section className="card mt-6 p-5">
      <h2 className="text-base font-bold">Which commission applies?</h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <SellerSelect value={sellerId} onChange={setSellerId} />
        <select className="input max-w-[16rem]" value={categoryId ?? ''} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)} aria-label="Category">
          <option value="">Any category</option>
          {allCategories.map((c) => (
            <option key={c.apiId} value={c.apiId}>
              {c.parentId ? '— ' : ''}
              {c.name}
            </option>
          ))}
        </select>
        {result && (
          <p className="text-sm">
            <span className="font-bold">{pct(result.percent)}</span>
            {result.fixedFee ? ` + ${money(result.fixedFee)} per order` : ''} <span className="text-slate-500">· {result.source}</span>
          </p>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Ledger and adjustments

function LedgerTab() {
  const [search] = useSearchParams()
  const canPay = useCanPay()
  const initialSeller = Number(search.get('sellerId')) || undefined
  const { page, error, load, params, setParams } = usePaged<LedgerEntry, LedgerParams>((p) => adminFinanceService.ledger(p), { sellerId: initialSeller })
  const [adjusting, setAdjusting] = useState(false)
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SellerSelect value={params.sellerId} allLabel="All sellers" onChange={(sellerId) => setParams({ ...params, sellerId, pageNumber: 1 })} />
        <select className="input max-w-[12rem]" value={params.entryType ?? ''} onChange={(e) => setParams({ ...params, entryType: (e.target.value || undefined) as LedgerEntryType | undefined, pageNumber: 1 })} aria-label="Entry type">
          <option value="">All entries</option>
          {Object.entries(LEDGER_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          className="input max-w-[12rem]"
          value={params.settled === undefined ? '' : String(params.settled)}
          onChange={(e) => setParams({ ...params, settled: e.target.value === '' ? undefined : e.target.value === 'true', pageNumber: 1 })}
          aria-label="Settled"
        >
          <option value="">Settled and unsettled</option>
          <option value="false">Not settled</option>
          <option value="true">In a settlement</option>
        </select>
        {canPay && (
          <button type="button" className="btn btn-outline ml-auto" onClick={() => setAdjusting(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Adjustment
          </button>
        )}
      </div>
      {params.sellerId === undefined && <p className="mb-2 text-xs text-slate-500">Choose a seller to see their running balance.</p>}
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <LedgerTable items={page.items} showSeller={params.sellerId === undefined} empty="No ledger entries." />
          <Pager page={page} noun="entries" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}
      {adjusting && <AdjustmentDialog sellerId={params.sellerId} onClose={() => setAdjusting(false)} onDone={() => void load()} />}
    </>
  )
}

function AdjustmentDialog({ sellerId: initial, onClose, onDone }: { sellerId?: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [sellerId, setSellerId] = useState(initial)
  const [kind, setKind] = useState<'credit' | 'debit'>('debit')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [subOrder, setSubOrder] = useState('')
  const [busy, setBusy] = useState(false)
  const value = Number(amount)

  const save = async () => {
    if (!sellerId) return
    setBusy(true)
    try {
      await adminFinanceService.adjust(sellerId, kind === 'debit' ? -value : value, reason.trim(), subOrder.trim())
      toast.success('Adjustment added', 'It goes into the seller’s next settlement.')
      onDone()
      onClose()
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please check the adjustment.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title="Manual adjustment"
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || !sellerId || !(value > 0) || reason.trim().length < 3}>
            {busy && <Spinner className="h-4 w-4" />} Add {kind}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Seller" htmlFor="adj-seller">
          <SellerSelect id="adj-seller" value={sellerId} onChange={setSellerId} />
        </Field>
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Credit or debit">
          {(['debit', 'credit'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn('rounded-md px-3 py-1.5 text-sm font-semibold', kind === k ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}>
              {k === 'debit' ? 'Debit (seller pays)' : 'Credit (VIENTO pays)'}
            </button>
          ))}
        </div>
        <Field label="Amount (₹)" htmlFor="adj-amount">
          <input id="adj-amount" className="input" type="number" min={0.01} step={0.01} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Reason (the seller sees it)" htmlFor="adj-reason">
          <input id="adj-reason" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Field label="Sub-order number (optional)" htmlFor="adj-sub">
          <input id="adj-sub" className="input font-mono" maxLength={30} value={subOrder} onChange={(e) => setSubOrder(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

function PostingsTab() {
  const [search, setSearch] = useState('')
  const { page, error, load, params, setParams } = usePaged<Posting, PostingParams>((p) => adminFinanceService.postings(p), {})
  return (
    <>
      <form
        className="mb-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setParams({ ...params, search: search.trim() || undefined, pageNumber: 1 })
        }}
      >
        <SellerSelect value={params.sellerId} allLabel="All sellers" onChange={(sellerId) => setParams({ ...params, sellerId, pageNumber: 1 })} />
        <input className="input max-w-xs" placeholder="Order number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Order number" />
        <button className="btn btn-outline">Search</button>
      </form>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <PostingsTable items={page.items} showSeller={params.sellerId === undefined} />
          <Pager page={page} noun="orders" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}
    </>
  )
}

function StatementTab() {
  const [sellerId, setSellerId] = useState<number>()
  const [period, setPeriod] = useState<Period>(monthToDate)
  const [st, setSt] = useState<Statement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!sellerId) return setSt(null)
    setLoading(true)
    setError(null)
    adminFinanceService
      .statement(sellerId, period.from, period.to)
      .then(setSt)
      .catch((e) => setError(errorMessage(e, 'Could not load the statement.')))
      .finally(() => setLoading(false))
  }, [sellerId, period])

  const name = `VIENTO-statement-${st?.sellerCode ?? sellerId}-${period.from}-${period.to}`
  return (
    <>
      <PeriodPicker value={period} onChange={setPeriod}>
        <SellerSelect value={sellerId} onChange={setSellerId} />
        {sellerId && (
          <>
            <DownloadButton label="PDF" fileName={`${name}.pdf`} get={() => adminFinanceService.statementFile(sellerId, 'pdf', period.from, period.to)} />
            <DownloadButton label="CSV" fileName={`${name}.csv`} get={() => adminFinanceService.statementFile(sellerId, 'csv', period.from, period.to)} />
          </>
        )}
      </PeriodPicker>
      {!sellerId ? (
        <p className="card p-6 text-sm text-slate-500">Choose a seller to see their account statement.</p>
      ) : error ? (
        <ErrorState message={error} />
      ) : !st ? (
        <PageLoader />
      ) : (
        <StatementView st={st} loading={loading} />
      )}
    </>
  )
}

// ---------------------------------------------------------------- COD remittance

function CodTab() {
  const toast = useToast()
  const canPay = useCanPay()
  const [params, setParams] = useState<{ remitted?: boolean; pageNumber?: number; search?: string }>({ remitted: false })
  const [data, setData] = useState<CodCollectionList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await adminFinanceService.cod(params))
      setSelected([])
    } catch (e) {
      setError(errorMessage(e, 'Could not load COD collections.'))
    }
  }, [params])
  useEffect(() => {
    void load()
  }, [load])

  const remit = async () => {
    setBusy(true)
    try {
      const r = await adminFinanceService.codRemitted(selected, ref.trim())
      toast.success(`${r.updated} collection(s) marked remitted`, money(r.amount))
      setRef('')
      void load()
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <PageLoader />
  const items = data.page.items
  const selectedAmount = items.filter((c) => selected.includes(c.id)).reduce((s, c) => s + c.amount, 0)
  return (
    <>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Kpi label="Cash collected by couriers" value={money(data.totals.collected)} />
        <Kpi label="Remitted to VIENTO" value={money(data.totals.remitted)} />
        <Kpi label="Still with couriers" value={money(data.totals.outstanding)} sub={`${data.totals.outstandingCount} collection(s)`} tone={data.totals.outstanding > 0 ? 'warn' : undefined} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select
          className="input max-w-[12rem]"
          value={params.remitted === undefined ? '' : String(params.remitted)}
          onChange={(e) => setParams({ ...params, remitted: e.target.value === '' ? undefined : e.target.value === 'true', pageNumber: 1 })}
          aria-label="Remitted"
        >
          <option value="false">Not remitted</option>
          <option value="true">Remitted</option>
          <option value="">All</option>
        </select>
        {canPay && selected.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-600">
              {selected.length} selected · {money(selectedAmount)}
            </span>
            <input className="input max-w-[14rem]" placeholder="Courier remittance ref / UTR" value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Remittance reference" />
            <button type="button" className="btn btn-primary" disabled={busy || ref.trim().length < 3} onClick={() => void remit()}>
              {busy && <Spinner className="h-4 w-4" />} Mark remitted
            </button>
          </div>
        )}
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                {canPay && <th className="w-10 px-4 py-2.5" />}
                <th className="px-4 py-2.5 font-medium">Order</th>
                <th className="px-4 py-2.5 font-medium">Courier</th>
                <th className="px-4 py-2.5 font-medium">Collected</th>
                <th className="px-4 py-2.5 font-medium">Remitted</th>
                <th className="px-4 py-2.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Nothing here.
                  </td>
                </tr>
              )}
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  {canPay && (
                    <td className="px-4 py-2.5">
                      {!c.remittedAt && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${c.subOrderNumber}`}
                          checked={selected.includes(c.id)}
                          onChange={(e) => setSelected((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))}
                        />
                      )}
                    </td>
                  )}
                  <td className="px-4 py-2.5">
                    <Link to={`/admin/orders/${c.orderNumber}`} className="font-mono font-semibold text-navy-800 hover:underline">
                      {c.subOrderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {c.courierName ?? '-'} {c.awb && <span className="font-mono text-xs">{c.awb}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{formatDate(c.collectedAt)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{c.remittedAt ? `${formatDate(c.remittedAt)} · ${c.remittanceRef ?? ''}` : <span className="text-amber-700">Pending</span>}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(c.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data.page} noun="collections" onPage={(n) => setParams({ ...params, pageNumber: n })} />
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Settlements

export function SettlementsAdminPage() {
  const toast = useToast()
  const canPay = useCanPay()
  const [search, setSearch] = useState('')
  const { page, error, load, params, setParams } = usePaged<SettlementListItem, SettlementParams>((p) => adminFinanceService.settlements(p), { status: 'pending' })
  const [generating, setGenerating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState<SettlementListItem | null>(null)

  const generate = async () => {
    setBusy(true)
    try {
      const created = await adminFinanceService.generate({})
      toast.success(
        created.length ? `${created.length} settlement(s) created` : 'No settlements created',
        created.length ? `Total ${money(created.reduce((s, x) => s + x.netAmount, 0))}. Sellers have been told.` : 'No seller has an available balance above the minimum payout.',
      )
      setGenerating(false)
      setParams({ ...params, status: 'pending', pageNumber: 1 })
      void load()
    } catch (e) {
      toast.error('Not generated', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Settlements"
        description="Seller payouts. The weekly run creates one pending settlement per seller; transfer the money, then record the bank UTR."
        actions={
          canPay && (
            <button type="button" className="btn btn-primary" onClick={() => setGenerating(true)}>
              <Play className="h-4 w-4" aria-hidden /> Run settlement now
            </button>
          )
        }
      />
      <form
        className="mb-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setParams({ ...params, search: search.trim() || undefined, pageNumber: 1 })
        }}
      >
        <select className="input max-w-[12rem]" value={params.status ?? ''} onChange={(e) => setParams({ ...params, status: (e.target.value || undefined) as SettlementStatus | undefined, pageNumber: 1 })} aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(SETTLEMENT_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <SellerSelect value={params.sellerId} allLabel="All sellers" onChange={(sellerId) => setParams({ ...params, sellerId, pageNumber: 1 })} />
        <input className="input max-w-xs" placeholder="Settlement no., UTR or seller" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <button className="btn btn-outline">Search</button>
      </form>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Settlement</th>
                  <th className="px-4 py-2.5 font-medium">Seller</th>
                  <th className="px-4 py-2.5 font-medium">Bank</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {page.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No settlements match.
                    </td>
                  </tr>
                )}
                {page.items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <Link to={`/admin/settlements/${s.id}`} className="font-mono font-semibold text-navy-800 hover:underline">
                        {s.settlementNumber}
                      </Link>
                      <p className="text-xs text-slate-500">
                        Up to {formatDate(s.periodTo)} · {s.orderCount} orders
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-navy-900">{s.sellerName}</p>
                      <p className="font-mono text-xs text-slate-500">{s.sellerCode}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      a/c ••{s.bankAccountLast4} · {s.bankIfsc}
                      {s.utrNumber && <span className="block">UTR {s.utrNumber}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <SettlementStatusBadge status={s.status} />
                      {s.paidAt && <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(s.paidAt)}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(s.netAmount)}</td>
                    <td className="px-4 py-2.5 text-right">
                      {canPay && s.status === 'pending' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setPaying(s)}>
                          Mark paid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} noun="settlements" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}

      <ConfirmDialog
        open={generating}
        title="Run the settlement now?"
        message="Every approved seller with an available balance of at least the minimum payout gets one pending settlement, and is told by email and in-app. The weekly job does the same every Monday."
        confirmLabel="Create settlements"
        busy={busy}
        onConfirm={() => void generate()}
        onCancel={() => setGenerating(false)}
      />
      {paying && <MarkPaidDialog id={paying.id} onClose={() => setPaying(null)} onDone={() => void load()} />}
    </>
  )
}

function MarkPaidDialog({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: (s: Settlement) => void }) {
  const toast = useToast()
  const [s, setS] = useState<Settlement | null>(null)
  const [utr, setUtr] = useState('')
  const [paidOn, setPaidOn] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    adminFinanceService
      .settlement(id)
      .then(setS)
      .catch((e) => toast.error('Could not load the settlement', errorMessage(e, 'Please try again.')))
  }, [id, toast])

  const save = async () => {
    if (!s) return
    setBusy(true)
    try {
      const paid = await adminFinanceService.markPaid(s.id, utr.trim().toUpperCase(), s.rowVersion, paidOn ? `${paidOn}T12:00:00+05:30` : undefined)
      toast.success('Payout recorded', 'The seller has been told by SMS, email and in-app.')
      onDone(paid)
      onClose()
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please check the UTR.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={s ? `Pay ${s.settlementNumber}` : 'Pay settlement'}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Close
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || !s || utr.trim().length < 6} onClick={() => void save()}>
            {busy && <Spinner className="h-4 w-4" />} Mark paid
          </button>
        </>
      }
    >
      {!s ? (
        <div className="flex justify-center p-6">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Transfer <span className="font-bold text-navy-900">{money(s.netAmount)}</span> to {s.sellerName}, then record the bank reference.
          </p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-slate-50 p-4 text-sm">
            <dt className="text-slate-500">Account holder</dt>
            <dd className="font-semibold">{s.bankHolderName}</dd>
            <dt className="text-slate-500">Account</dt>
            <dd className="font-mono font-semibold">••{s.bankAccountLast4}</dd>
            <dt className="text-slate-500">IFSC</dt>
            <dd className="font-mono font-semibold">{s.bankIfsc}</dd>
            <dt className="text-slate-500">Bank</dt>
            <dd>{s.bankName}</dd>
          </dl>
          <p className="mt-2 text-xs text-slate-500">The full account number is in the seller&apos;s bank details (Sellers page). Bank details are copied when the settlement is created.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="UTR / bank reference" htmlFor="st-utr">
              <input id="st-utr" className="input font-mono uppercase" maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value)} />
            </Field>
            <Field label="Paid on (empty: now)" htmlFor="st-paid">
              <input id="st-paid" className="input" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </Field>
          </div>
        </>
      )}
    </Modal>
  )
}

/** /admin/settlements/:id */
export function SettlementDetailAdminPage() {
  const { id = '' } = useParams()
  const toast = useToast()
  const canPay = useCanPay()
  const [s, setS] = useState<Settlement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setS(await adminFinanceService.settlement(Number(id)))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the settlement.'))
    }
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  const cancel = async () => {
    if (!s) return
    setBusy(true)
    try {
      setS(await adminFinanceService.cancel(s.id, reason.trim(), s.rowVersion))
      toast.success('Settlement cancelled', 'Its entries go into the next run.')
      setCancelling(false)
    } catch (e) {
      toast.error('Not cancelled', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!s) return <PageLoader label="Loading settlement…" />
  return (
    <>
      <Link to="/admin/settlements" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All settlements
      </Link>
      <AdminPageHeader
        title={`Settlement ${s.settlementNumber}`}
        description={`${s.sellerName} (${s.sellerCode}) · money available up to ${formatDate(s.periodTo)} · created ${formatDateTime(s.createdAt)}`}
        actions={
          canPay &&
          s.status === 'pending' && (
            <>
              <button type="button" className="btn btn-outline text-red-600" onClick={() => setCancelling(true)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setPaying(true)}>
                Mark paid
              </button>
            </>
          )
        }
      />
      <SettlementDetail s={s} />
      {paying && <MarkPaidDialog id={s.id} onClose={() => setPaying(false)} onDone={setS} />}
      <Modal
        open={cancelling}
        onClose={busy ? () => {} : () => setCancelling(false)}
        title="Cancel this settlement?"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelling(false)} disabled={busy}>
              Keep it
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void cancel()} disabled={busy || reason.trim().length < 3}>
              {busy && <Spinner className="h-4 w-4" />} Cancel settlement
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">Its {s.entryCount} entries are released and go into the next settlement run. Use this if the bank details are wrong or the transfer failed.</p>
        <div className="mt-4">
          <Field label="Reason" htmlFor="st-cancel">
            <input id="st-cancel" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </>
  )
}

// ---------------------------------------------------------------- Marketplace rules (finance.MarketplaceConfig)

/**
 * The commercial rules applied per seller order: commission, the COD fee per seller shipment, the buyer / seller split
 * of return pickup charges, free delivery for buyers and the RTO charge fallback. Changes apply to new checkouts and to
 * seller orders posted from then on.
 */
function MarketplaceTab() {
  const toast = useToast()
  const canPay = useCanPay()
  const [form, setForm] = useState<MarketplaceSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setForm(await adminFinanceService.marketplace())
    } catch (e) {
      setError(errorMessage(e, 'Could not load the marketplace rules.'))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!form) return <PageLoader />

  const set = (patch: Partial<MarketplaceSettings>) => setForm((f) => (f ? { ...f, ...patch } : f))
  const sharesOk = form.customerReturnShippingSharePercent + form.sellerReturnShippingSharePercent === 100

  const save = async () => {
    setBusy(true)
    try {
      setForm(await adminFinanceService.saveMarketplace(form))
      toast.success('Marketplace rules saved', 'New checkouts and postings use them within a minute.')
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const numberInput = (id: string, value: number, onChange: (v: number) => void, step = '0.01') => (
    <input id={id} type="number" min={0} step={step} className="input" value={value} disabled={!canPay}
      onChange={(e) => onChange(Number(e.target.value))} />
  )

  return (
    <div className="card max-w-3xl space-y-5 p-6 text-sm">
      <p className="text-slate-600">
        Every rule applies per seller order: when a buyer orders from 2 sellers, each seller's parcel ships on its own and carries its own COD fee,
        shipping, commission, RTO and return charges.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Commission (% of the seller's item value)" htmlFor="mk-commission">
          {numberInput('mk-commission', form.commissionPercent, (v) => set({ commissionPercent: v }))}
        </Field>
        <Field label="COD fee per seller shipment (₹)" htmlFor="mk-cod">
          {numberInput('mk-cod', form.codFeeAmount, (v) => set({ codFeeAmount: v }))}
        </Field>
        <Field label="Return pickup paid by the buyer (%)" htmlFor="mk-buyer">
          {numberInput('mk-buyer', form.customerReturnShippingSharePercent, (v) =>
            set({ customerReturnShippingSharePercent: v, sellerReturnShippingSharePercent: Math.max(0, 100 - v) }))}
        </Field>
        <Field label="Return pickup paid by the seller (%)" htmlFor="mk-seller">
          {numberInput('mk-seller', form.sellerReturnShippingSharePercent, (v) =>
            set({ sellerReturnShippingSharePercent: v, customerReturnShippingSharePercent: Math.max(0, 100 - v) }))}
        </Field>
        <Field label="RTO charge when the courier gives none (% of forward)" htmlFor="mk-rto">
          {numberInput('mk-rto', form.rtoChargePercentOfForward, (v) => set({ rtoChargePercentOfForward: v }))}
        </Field>
        <label className="flex items-center gap-2 self-end pb-2">
          <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={form.freeDeliveryForCustomers} disabled={!canPay}
            onChange={(e) => set({ freeDeliveryForCustomers: e.target.checked })} />
          Free delivery for buyers (sellers include shipping in the price)
        </label>
      </div>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Example: a cash on delivery order from 2 sellers pays {money(form.codFeeAmount)} × 2 = {money(form.codFeeAmount * 2)} COD fee. A delivered parcel
        pays {pct(form.commissionPercent)} commission plus 100% of its courier charge; an RTO parcel pays 0% commission and 100% of its forward + RTO
        charges; a return pickup is split {pct(form.customerReturnShippingSharePercent)} buyer / {pct(form.sellerReturnShippingSharePercent)} seller.
      </p>
      {!sharesOk && <p className="text-xs text-red-700">The buyer and seller shares must add up to 100%.</p>}
      {form.updatedAt && <p className="text-xs text-slate-500">Last changed {formatDateTime(form.updatedAt)}</p>}
      {canPay ? (
        <button className="btn btn-primary" disabled={busy || !sharesOk} onClick={save}>
          {busy ? <Spinner /> : null} Save rules
        </button>
      ) : (
        <p className="text-xs text-slate-500">Only users with the finance.payout permission can change these rules.</p>
      )}
    </div>
  )
}
