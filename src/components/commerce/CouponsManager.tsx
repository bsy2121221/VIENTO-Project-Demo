import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Search } from 'lucide-react'
import { ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { useCatalog } from '@/context/StoreContext'
import { couponService } from '@/services/commerceService'
import type { Coupon, CouponListParams, CouponType, SaveCouponInput } from '@/types/commerce'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate } from '@/lib/format'

const STATE_STYLES: Record<Coupon['state'], string> = {
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  scheduled: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  expired: 'bg-slate-100 text-slate-600 ring-slate-400/30',
  exhausted: 'bg-slate-100 text-slate-600 ring-slate-400/30',
  inactive: 'bg-red-50 text-red-700 ring-red-600/20',
}

/** Coupon list + create/edit form. scope 'admin' manages platform and seller coupons; 'seller' only the seller's own. */
export default function CouponsManager({ scope }: { scope: 'admin' | 'seller' }) {
  const api = couponService(scope)
  const [params, setParams] = useState<CouponListParams>({ pageNumber: 1, pageSize: 20 })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<PagedResult<Coupon> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Coupon | null | undefined>(undefined)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await couponService(scope).list(params))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load coupons.')
    }
  }, [params, scope])

  useEffect(() => {
    void load()
  }, [load])

  const open = async (c: Coupon) => {
    try {
      setEditing(await api.get(c.id))
    } catch {
      setEditing(c)
    }
  }

  return (
    <>
      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            setParams((p) => ({ ...p, pageNumber: 1, search: search.trim() || undefined }))
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Code or title" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search coupons" />
        </form>
        <select
          className="input sm:w-40"
          value={params.state ?? ''}
          onChange={(e) => setParams((p) => ({ ...p, pageNumber: 1, state: (e.target.value || undefined) as CouponListParams['state'] }))}
          aria-label="Coupon state"
        >
          <option value="">All</option>
          <option value="live">Live</option>
          <option value="scheduled">Scheduled</option>
          <option value="expired">Expired / used up</option>
          <option value="inactive">Switched off</option>
        </select>
        <button className="btn btn-primary" onClick={() => setEditing(null)}>
          <Plus className="h-4 w-4" aria-hidden /> New coupon
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading coupons…" />}
      {page && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Offer</th>
                {scope === 'admin' && <th className="px-4 py-3">Funded by</th>}
                <th className="px-4 py-3">Valid</th>
                <th className="px-4 py-3">Used</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {page.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No coupons yet.
                  </td>
                </tr>
              )}
              {page.items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold text-navy-900">{c.code}</td>
                  <td className="px-4 py-3">
                    <p className="text-navy-900">{c.title}</p>
                    <p className="text-xs text-slate-500">
                      {c.summary}
                      {c.hasScope && ' · limited to selected items'}
                    </p>
                  </td>
                  {scope === 'admin' && <td className="px-4 py-3 text-xs">{c.fundedBy === 'seller' ? `Seller: ${c.sellerName ?? c.sellerId}` : 'VIENTO'}</td>}
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDate(c.startsAt)} – {c.endsAt ? formatDate(c.endsAt) : 'no end'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {c.usedCount}
                    {c.totalLimit ? ` / ${c.totalLimit}` : ''}
                    {c.perUserLimit ? ` · ${c.perUserLimit} per buyer` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset', STATE_STYLES[c.state])}>{c.state}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="btn btn-ghost btn-sm" onClick={() => open(c)} aria-label={`Edit ${c.code}`}>
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing !== undefined && (
        <CouponForm
          scope={scope}
          coupon={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            void load()
          }}
        />
      )}
    </>
  )
}

const toLocalInput = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null)
const num = (v: string) => (v.trim() === '' ? null : Number(v))

function CouponForm({ scope, coupon, onClose, onSaved }: { scope: 'admin' | 'seller'; coupon: Coupon | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const { allCategories } = useCatalog()
  const [f, setF] = useState(() => ({
    code: coupon?.code ?? '',
    title: coupon?.title ?? '',
    description: coupon?.description ?? '',
    type: (coupon?.type ?? 'flat') as CouponType,
    value: String(coupon?.value ?? ''),
    maxDiscount: coupon?.maxDiscount ? String(coupon.maxDiscount) : '',
    minOrderValue: String(coupon?.minOrderValue ?? 0),
    startsAt: toLocalInput(coupon?.startsAt),
    endsAt: toLocalInput(coupon?.endsAt),
    totalLimit: coupon?.totalLimit ? String(coupon.totalLimit) : '',
    perUserLimit: coupon?.perUserLimit ? String(coupon.perUserLimit) : coupon ? '' : '1',
    fundedBy: coupon?.fundedBy ?? 'platform',
    sellerId: coupon?.sellerId ? String(coupon.sellerId) : '',
    isPublic: coupon?.isPublic ?? true,
    isActive: coupon?.isActive ?? true,
    categoryIds: coupon?.categoryIds ?? [],
    productIds: (coupon?.productIds ?? []).join(', '),
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))

  const save = async () => {
    setError(null)
    const input: SaveCouponInput = {
      code: f.code.trim().toUpperCase(),
      title: f.title.trim(),
      description: f.description.trim() || undefined,
      type: f.type,
      value: f.type === 'freeShipping' ? 0 : Number(f.value || 0),
      maxDiscount: f.type === 'percent' ? num(f.maxDiscount) : null,
      minOrderValue: Number(f.minOrderValue || 0),
      startsAt: fromLocalInput(f.startsAt),
      endsAt: fromLocalInput(f.endsAt),
      totalLimit: num(f.totalLimit),
      perUserLimit: num(f.perUserLimit),
      fundedBy: scope === 'admin' ? f.fundedBy : undefined,
      sellerId: scope === 'admin' && f.fundedBy === 'seller' ? num(f.sellerId) : null,
      isPublic: f.isPublic,
      isActive: f.isActive,
      categoryIds: f.categoryIds,
      productIds: f.productIds
        .split(/[\s,]+/)
        .map((x) => Number(x))
        .filter((x) => Number.isInteger(x) && x > 0),
      rowVersion: coupon?.rowVersion,
    }
    setBusy(true)
    try {
      const api = couponService(scope)
      if (coupon) await api.update(coupon.id, input)
      else await api.create(input)
      toast.success(coupon ? 'Coupon updated' : 'Coupon created', input.code)
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the coupon.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={coupon ? `Edit ${coupon.code}` : 'New coupon'}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" htmlFor="c-code" hint="Letters, digits, - or _. Shoppers type this.">
          <input id="c-code" className="input uppercase" value={f.code} onChange={(e) => set('code', e.target.value)} maxLength={30} />
        </Field>
        <Field label="Title" htmlFor="c-title">
          <input id="c-title" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={100} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description (optional)" htmlFor="c-desc">
            <input id="c-desc" className="input" value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={300} />
          </Field>
        </div>
        <Field label="Type" htmlFor="c-type">
          <select id="c-type" className="input" value={f.type} onChange={(e) => set('type', e.target.value as CouponType)}>
            <option value="flat">Flat amount off</option>
            <option value="percent">Percentage off</option>
            <option value="freeShipping">Free delivery</option>
          </select>
        </Field>
        {f.type !== 'freeShipping' ? (
          <Field label={f.type === 'flat' ? 'Amount off (₹)' : 'Percent off (1-90)'} htmlFor="c-value">
            <input id="c-value" className="input" inputMode="decimal" value={f.value} onChange={(e) => set('value', e.target.value)} />
          </Field>
        ) : (
          <div />
        )}
        {f.type === 'percent' && (
          <Field label="Maximum discount (₹, optional)" htmlFor="c-max">
            <input id="c-max" className="input" inputMode="decimal" value={f.maxDiscount} onChange={(e) => set('maxDiscount', e.target.value)} />
          </Field>
        )}
        <Field label="Minimum order value (₹)" htmlFor="c-min" hint="Of the items the coupon applies to.">
          <input id="c-min" className="input" inputMode="decimal" value={f.minOrderValue} onChange={(e) => set('minOrderValue', e.target.value)} />
        </Field>
        <Field label="Starts" htmlFor="c-start" hint="Empty = now">
          <input id="c-start" type="datetime-local" className="input" value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
        </Field>
        <Field label="Ends (optional)" htmlFor="c-end">
          <input id="c-end" type="datetime-local" className="input" value={f.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
        </Field>
        <Field label="Total uses (optional)" htmlFor="c-total">
          <input id="c-total" className="input" inputMode="numeric" value={f.totalLimit} onChange={(e) => set('totalLimit', e.target.value)} />
        </Field>
        <Field label="Uses per buyer (optional)" htmlFor="c-peruser">
          <input id="c-peruser" className="input" inputMode="numeric" value={f.perUserLimit} onChange={(e) => set('perUserLimit', e.target.value)} />
        </Field>
        {scope === 'admin' && (
          <>
            <Field label="Funded by" htmlFor="c-fund">
              <select id="c-fund" className="input" value={f.fundedBy} onChange={(e) => set('fundedBy', e.target.value as 'platform' | 'seller')}>
                <option value="platform">VIENTO (platform)</option>
                <option value="seller">A seller</option>
              </select>
            </Field>
            {f.fundedBy === 'seller' ? (
              <Field label="Seller id" htmlFor="c-seller" hint="Applies only to this seller's products.">
                <input id="c-seller" className="input" inputMode="numeric" value={f.sellerId} onChange={(e) => set('sellerId', e.target.value)} />
              </Field>
            ) : (
              <div />
            )}
          </>
        )}
        <div className="sm:col-span-2">
          <Field label="Limit to categories (optional)" htmlFor="c-cats" hint="Hold Ctrl to pick several. Sub-categories are included.">
            <select
              id="c-cats"
              multiple
              className="input h-32"
              value={f.categoryIds.map(String)}
              onChange={(e) => set('categoryIds', Array.from(e.target.selectedOptions).map((o) => Number(o.value)))}
            >
              {allCategories.map((c) => (
                <option key={c.apiId} value={c.apiId}>
                  {'— '.repeat(c.depth)}
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Limit to product ids (optional)" htmlFor="c-products" hint="Comma separated, e.g. 12, 15">
            <input id="c-products" className="input" value={f.productIds} onChange={(e) => set('productIds', e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={f.isPublic} onChange={(e) => set('isPublic', e.target.checked)} /> Show under “Available offers”
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={f.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Active
        </label>
      </div>
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </Modal>
  )
}
