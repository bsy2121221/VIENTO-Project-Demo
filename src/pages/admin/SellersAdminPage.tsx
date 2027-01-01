import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Eye, FileText, MessageSquareWarning, PlayCircle, RotateCcw, Search, Store, XCircle } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate, formatDateTime } from '@/lib/format'
import { StatusPill } from '@/pages/seller/SellerOnboardingPage'
import { PICKUP_STATUS_TEXT, adminSellerService as api, type SellerListItem, type SellerPickupLocation, type SellerReviewAction } from '@/services/adminSellerService'
import { BUSINESS_TYPES, DOCUMENT_TYPES, SELLER_STATUS_TEXT, openBlob, type SellerApplication, type SellerStatus } from '@/services/sellerOnboardingService'

/* ======================================================================
   /admin/sellers: seller review queue (API, needs sellers.review)
   ====================================================================== */

type Filter = 'all' | SellerStatus
const FILTERS: Filter[] = ['all', 'submitted', 'underReview', 'actionRequired', 'approved', 'rejected', 'suspended', 'draft']
const PAGE_SIZE = 20

const message = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

export default function SellersAdminPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<SellerListItem> | null>(null)
  const [counts, setCounts] = useState<Record<SellerStatus, number> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState<number | null>(null)

  // Debounce typing so every key press is not a request.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, c] = await Promise.all([
        api.list({ status: filter === 'all' ? undefined : filter, search: search || undefined, pageNumber: page, pageSize: PAGE_SIZE, sortBy: 'submittedAt', sortDir: 'desc' }),
        api.counts(),
      ])
      setData(list)
      setCounts(c)
    } catch (e) {
      setError(message(e, 'Could not load sellers.'))
    } finally {
      setLoading(false)
    }
  }, [filter, search, page])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data || !counts) return <PageLoader label="Loading sellers…" />

  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const waiting = counts.submitted + counts.underReview

  return (
    <>
      <AdminPageHeader
        title="Sellers"
        description={`${counts.approved} active seller${counts.approved === 1 ? '' : 's'} · ${waiting} application${waiting === 1 ? '' : 's'} waiting for review`}
        actions={
          <Link to="/sell" target="_blank" className="btn btn-outline">
            <ExternalLink className="h-4 w-4" aria-hidden /> Seller sign-up page
          </Link>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex gap-1 overflow-x-auto" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const n = f === 'all' ? total : counts[f]
            const highlight = (f === 'submitted' || f === 'underReview') && n > 0
            return (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f)
                  setPage(1)
                }}
                aria-pressed={filter === f}
                className={cn('shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition', filter === f ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
              >
                {f === 'all' ? 'All' : SELLER_STATUS_TEXT[f]}
                <span className={cn('ml-1.5 rounded-full px-1.5 py-0.5 text-[11px]', filter === f ? 'bg-white/20' : highlight ? 'bg-amber-100 text-amber-800' : 'bg-slate-100')}>{n}</span>
              </button>
            )
          })}
        </div>
        <div className="relative lg:ml-auto lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="seller-search" className="sr-only">
            Search sellers
          </label>
          <input id="seller-search" type="search" className="input pl-9" placeholder="Store, legal name, GSTIN, mobile, seller ID" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className={cn('card overflow-hidden transition-opacity', loading && 'opacity-60')}>
        {data.items.length === 0 ? (
          <EmptyState icon={<Store className="h-8 w-8" />} title="No sellers here" description={filter === 'submitted' ? 'There are no applications waiting for review.' : 'Try another filter or search.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Store</th>
                  <th className="px-5 py-3 font-medium">Business</th>
                  <th className="px-5 py-3 font-medium">Location</th>
                  <th className="px-5 py-3 font-medium">Progress</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((s) => {
                  const pending = s.status === 'submitted' || s.status === 'underReview'
                  return (
                    <tr key={s.id} className={cn('hover:bg-slate-50/70', pending && 'bg-amber-50/40')}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-navy-900">{s.storeName ?? <span className="text-slate-400">No store name yet</span>}</p>
                        <p className="text-xs text-slate-500">
                          {s.ownerName ?? 'Owner not named'} · {s.ownerMobile} · <span className="font-mono">{s.sellerCode}</span>
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-navy-900">{s.legalName ?? '-'}</p>
                        <p className="font-mono text-xs text-slate-500">{s.gstin ?? ''}</p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-slate-600">{s.city ? `${s.city}, ${s.stateName}` : '-'}</td>
                      <td className="px-5 py-3 whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-navy-900">{s.completedSteps}</span>
                        <span className="text-slate-400"> / {s.totalSteps}</span>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <StatusPill status={s.status} />
                        <p className="mt-1 text-xs text-slate-400">{s.submittedAt ? `Submitted ${formatDate(s.submittedAt)}` : `Started ${formatDate(s.createdAt)}`}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button type="button" className={cn('btn btn-sm', pending ? 'btn-primary' : 'btn-outline')} onClick={() => setOpenId(s.id)}>
                          <Eye className="h-4 w-4" aria-hidden /> {pending ? 'Review' : 'View'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
            <span className="text-slate-500">
              Page {data.pageNumber} of {data.totalPages} · {data.totalCount} sellers
            </span>
            <div className="flex gap-2">
              <button type="button" className="btn btn-sm btn-outline" disabled={!data.hasPreviousPage} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className="btn btn-sm btn-outline" disabled={!data.hasNextPage} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>

      {openId !== null && <SellerReviewModal id={openId} onClose={() => setOpenId(null)} onChanged={() => void load()} />}
    </>
  )
}

/* ---------------------------------------------------------------------- review modal */

const ACTIONS: Record<SellerReviewAction, { label: string; icon: typeof CheckCircle2; className: string; needsReason: boolean; done: string }> = {
  'start-review': { label: 'Start review', icon: PlayCircle, className: 'btn-outline', needsReason: false, done: 'Review started' },
  'request-changes': { label: 'Ask for changes', icon: MessageSquareWarning, className: 'btn-outline text-amber-700', needsReason: true, done: 'Sent back to the seller' },
  reject: { label: 'Reject', icon: XCircle, className: 'btn-outline text-red-600', needsReason: true, done: 'Application rejected' },
  approve: { label: 'Approve seller', icon: CheckCircle2, className: 'bg-emerald-600 text-white hover:bg-emerald-700', needsReason: false, done: 'Seller approved' },
  suspend: { label: 'Suspend', icon: Ban, className: 'btn-outline text-red-600', needsReason: true, done: 'Seller suspended' },
  reinstate: { label: 'Reinstate', icon: RotateCcw, className: 'bg-emerald-600 text-white hover:bg-emerald-700', needsReason: false, done: 'Seller reinstated' },
}

const actionsFor = (app: SellerApplication): SellerReviewAction[] => {
  switch (app.status) {
    case 'submitted':
      return ['start-review', 'request-changes', 'reject', 'approve']
    case 'underReview':
      return ['request-changes', 'reject', 'approve']
    case 'approved':
      return app.isOfficialStore ? [] : ['suspend']
    case 'suspended':
      return ['reinstate']
    default:
      return []
  }
}

function SellerReviewModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const { categories } = useCatalog()
  const [app, setApp] = useState<SellerApplication | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [docNotes, setDocNotes] = useState<Record<number, string>>({})

  useEffect(() => {
    api.get(id).then(setApp).catch((e) => setError(message(e, 'Could not load the application.')))
  }, [id])

  const act = async (action: SellerReviewAction) => {
    if (!app) return
    if (ACTIONS[action].needsReason && !reason.trim()) {
      setError('Enter a reason. The seller will see it.')
      document.getElementById('review-reason')?.focus()
      return
    }
    setBusy(action)
    setError(null)
    try {
      const next = await api.act(id, action, ACTIONS[action].needsReason ? reason : undefined, app.rowVersion)
      setApp(next)
      setReason('')
      toast.success(ACTIONS[action].done, next.store.storeName ?? next.sellerCode)
      onChanged()
    } catch (e) {
      setError(message(e, 'Could not update the seller.'))
    } finally {
      setBusy(null)
    }
  }

  const reviewDoc = async (docId: number, approve: boolean) => {
    const note = docNotes[docId]?.trim()
    if (!approve && !note) {
      setError('Enter why the document is rejected (in the note box under it).')
      return
    }
    setBusy(`doc-${docId}`)
    setError(null)
    try {
      setApp(await api.reviewDocument(id, docId, approve, note))
      onChanged()
    } catch (e) {
      setError(message(e, 'Could not review the document.'))
    } finally {
      setBusy(null)
    }
  }

  const view = async (docId: number) => {
    try {
      openBlob(await api.downloadDocument(id, docId))
    } catch (e) {
      setError(message(e, 'Could not open the file.'))
    }
  }

  const available = app ? actionsFor(app) : []
  const canReviewDocs = app?.status === 'submitted' || app?.status === 'underReview'

  const footer =
    available.length > 0 ? (
      <div className="flex flex-wrap justify-end gap-2">
        {available.map((a) => {
          const { label, icon: Icon, className } = ACTIONS[a]
          return (
            <button key={a} type="button" className={cn('btn', className)} disabled={!!busy} onClick={() => void act(a)}>
              {busy === a ? <Spinner className="h-4 w-4" /> : <Icon className="h-4 w-4" aria-hidden />} {label}
            </button>
          )
        })}
      </div>
    ) : undefined

  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-3 gap-3 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="col-span-2 font-medium break-words text-navy-900">{value ?? <span className="text-slate-400">Not provided</span>}</dd>
    </div>
  )

  const addr = (a?: SellerApplication['pickupAddress']) =>
    a ? `${a.line1}${a.line2 ? `, ${a.line2}` : ''}${a.landmark ? ` (near ${a.landmark})` : ''}, ${a.city}, ${a.stateName} ${a.pincode} · ${a.contactName}, ${a.contactMobile}` : undefined

  return (
    <Modal open onClose={onClose} title={app?.status === 'submitted' || app?.status === 'underReview' ? 'Review seller application' : 'Seller details'} footer={footer} size="lg">
      {!app ? (
        error ? <p className="text-sm text-red-700">{error}</p> : <PageLoader label="Loading application…" />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-lg font-extrabold text-navy-900">{app.store.storeName ?? 'No store name yet'}</p>
              <p className="text-xs text-slate-500">
                <span className="font-mono">{app.sellerCode}</span> · {app.completedSteps}/{app.totalSteps} steps · started {formatDate(app.createdAt)}
              </p>
            </div>
            <StatusPill status={app.status} />
          </div>
          {app.reviewNote && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Last note to seller: {app.reviewNote}</p>}

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Owner and business</h3>
          <dl className="divide-y divide-slate-100">
            {row('Owner', [app.personal.firstName, app.personal.lastName].filter(Boolean).join(' ') || undefined)}
            {row('Mobile / email', `${app.personal.mobile}${app.personal.email ? ` · ${app.personal.email}` : ''}`)}
            {row('Business', app.business && `${app.business.legalName} (${BUSINESS_TYPES.find((t) => t.value === app.business!.businessType)?.label})`)}
            {row('GSTIN / PAN', app.business && <span className="font-mono">{app.business.gstin ?? `Enrolment ${app.business.enrolmentId}`} · {app.business.pan}</span>)}
            {row('Pickup address', addr(app.pickupAddress))}
            {(app.status === 'approved' || app.status === 'suspended') && row('Courier pickup', <PickupLocationInfo sellerId={id} refreshKey={app.rowVersion} />)}
            {row('Return address', app.returnSameAsPickup ? (app.pickupAddress ? 'Same as pickup' : undefined) : addr(app.returnAddress))}
            {row('Bank', app.bank && <span>{app.bank.holderName} · <span className="font-mono">{app.bank.accountNumberMasked}</span> · {app.bank.ifsc}{app.bank.bankName ? ` · ${app.bank.bankName}` : ''} ({app.bank.accountType})</span>)}
          </dl>

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Store</h3>
          <dl className="divide-y divide-slate-100">
            {row('Link', app.store.slug && `/sellers/${app.store.slug}`)}
            {row(
              'Categories',
              app.store.categorySlugs.length ? (
                <span className="flex flex-wrap gap-1">
                  {app.store.categorySlugs.map((slug) => {
                    const c = categories.find((x) => x.id === slug)
                    return (
                      <span key={slug} className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={c ? { backgroundColor: `${c.color}1a`, color: c.color } : undefined}>
                        {c?.name ?? slug}
                      </span>
                    )
                  })}
                </span>
              ) : undefined,
            )}
            {row('About', app.store.description)}
            {row('Agreement', app.agreement && `Version ${app.agreement.termsVersion}, accepted ${formatDateTime(app.agreement.acceptedAt)}`)}
          </dl>

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Documents</h3>
          {app.documents.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">No documents uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {app.documents.map((d) => (
                <li key={d.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <FileText className="h-6 w-6 text-slate-400" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-navy-900">{DOCUMENT_TYPES.find((t) => t.value === d.docType)?.label ?? d.docType}</p>
                      <p className="truncate text-xs text-slate-500">
                        {d.fileName} · {Math.ceil(d.sizeBytes / 1024)} KB · {formatDate(d.uploadedAt)}
                      </p>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', d.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : d.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-700')}>{d.status}</span>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => void view(d.id)}>
                      <Eye className="h-4 w-4" aria-hidden /> View
                    </button>
                    {canReviewDocs && (
                      <>
                        <button type="button" className="btn btn-sm btn-outline text-emerald-700" disabled={!!busy || d.status === 'approved'} onClick={() => void reviewDoc(d.id, true)}>
                          {busy === `doc-${d.id}` ? <Spinner className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" aria-hidden />} OK
                        </button>
                        <button type="button" className="btn btn-sm btn-outline text-red-600" disabled={!!busy || d.status === 'rejected'} onClick={() => void reviewDoc(d.id, false)}>
                          <XCircle className="h-4 w-4" aria-hidden /> Reject
                        </button>
                      </>
                    )}
                  </div>
                  {d.reviewNote && <p className="mt-1 ml-9 text-xs text-red-700">{d.reviewNote}</p>}
                  {canReviewDocs && d.status !== 'rejected' && (
                    <input
                      className="input mt-2 ml-9 w-[calc(100%-2.25rem)] text-sm"
                      placeholder="Note if rejecting, e.g. photo is blurry"
                      aria-label={`Rejection note for ${d.fileName}`}
                      value={docNotes[d.id] ?? ''}
                      onChange={(e) => setDocNotes((n) => ({ ...n, [d.id]: e.target.value }))}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}

          {available.some((a) => ACTIONS[a].needsReason) && (
            <div className="mt-5">
              <Field label="Reason / message to the seller" htmlFor="review-reason" hint="Required to ask for changes, reject or suspend. The seller receives it by SMS and email.">
                <textarea id="review-reason" rows={3} className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
              </Field>
            </div>
          )}
          {error && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">History</h3>
          <ol className="mt-2 space-y-2">
            {app.history.map((h, i) => (
              <li key={i} className="text-sm">
                <span className="font-semibold text-navy-900">{SELLER_STATUS_TEXT[h.toStatus]}</span>
                <span className="text-slate-500">
                  {' '}
                  · {h.by} · {formatDateTime(h.at)}
                </span>
                {h.reason && <p className="text-slate-600">{h.reason}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  )
}

/** The seller's own courier pickup location (Shiprocket nickname) with its sync status and a retry button. */
function PickupLocationInfo({ sellerId, refreshKey }: { sellerId: number; refreshKey?: string }) {
  const toast = useToast()
  const [pickup, setPickup] = useState<SellerPickupLocation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.pickupLocation(sellerId).then(setPickup).catch((e) => setError(message(e, 'Could not load the pickup location.')))
  }, [sellerId, refreshKey])

  const sync = async () => {
    setBusy(true)
    setError(null)
    try {
      const next = await api.syncPickupLocation(sellerId)
      setPickup(next)
      if (next.status === 'synced' || next.status === 'simulated') toast.success('Pickup location registered', next.nickname ?? '')
      else setError(next.lastError ?? 'Not registered yet.')
    } catch (e) {
      setError(message(e, 'Could not sync the pickup location.'))
    } finally {
      setBusy(false)
    }
  }

  if (!pickup) return error ? <span className="text-red-700">{error}</span> : <Spinner className="h-4 w-4" />
  if (pickup.isOfficialStore) return <span>Platform location <span className="font-mono">{pickup.bookingNickname}</span></span>

  const ok = pickup.status === 'synced' || pickup.status === 'simulated'
  return (
    <span className="flex flex-col gap-1">
      <span>
        <span className="font-mono">{pickup.nickname ?? 'Not assigned'}</span>
        {' · '}
        <span className={cn(ok ? 'text-emerald-700' : pickup.status === 'failed' ? 'text-red-700' : 'text-amber-700')}>
          {pickup.status ? PICKUP_STATUS_TEXT[pickup.status] : 'Not registered'}
        </span>
        {pickup.syncedAt && <span className="text-xs font-normal text-slate-500"> · {formatDateTime(pickup.syncedAt)}</span>}
      </span>
      {pickup.bookingNickname !== pickup.nickname && (
        <span className="text-xs font-normal text-amber-700">Parcels book from <span className="font-mono">{pickup.bookingNickname}</span> until this is registered.</span>
      )}
      {pickup.addressChanged && <span className="text-xs font-normal text-amber-700">The pickup address changed since it was registered.</span>}
      {(error ?? pickup.lastError) && !ok && <span className="text-xs font-normal text-red-700">{error ?? pickup.lastError}</span>}
      <span>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void sync()}>
          {busy ? <Spinner className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" aria-hidden />} Sync pickup
        </button>
      </span>
    </span>
  )
}
