import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, FileText, MapPin, Package, Printer, Truck, Upload, X } from 'lucide-react'
import { Field, Modal, ProductImage, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { apiClient } from '@/lib/apiClient'
import { cn, formatDateTime } from '@/lib/format'
import { errorMessage } from '@/components/seller/SellerNav'
import { formatPrice2 } from '@/pages/store/CartPage'
import { buyerFulfilmentService, fulfilmentService, openPrivateFile, returnsService, simulateTracking } from '@/services/fulfilmentService'
import type { OrderDetail, SellerOrder } from '@/types/commerce'
import {
  BUYER_CANCEL_REASONS,
  REFUND_METHOD_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_REASONS,
  RETURN_STATUS_LABELS,
  SELLER_CANCEL_REASONS,
  SHIPMENT_STATUS_LABELS,
  type DocumentRef,
  type RefundStatus,
  type RefundSummary,
  type ReturnDetail,
  type ReturnStatus,
  type ReturnType,
  type Shipment,
  type ShipmentInput,
  type ShipmentStatus,
  type ShippingSetup,
} from '@/types/fulfilment'

const pill = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset'

/* ---------- Badges ---------- */

const SHIPMENT_STYLES: Partial<Record<ShipmentStatus, string>> = {
  delivered: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  inTransit: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  outForDelivery: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  deliveryFailed: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  rtoInitiated: 'bg-red-50 text-red-700 ring-red-600/20',
  rtoDelivered: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-400/30',
}

export function ShipmentStatusBadge({ status }: { status: ShipmentStatus }) {
  return <span className={cn(pill, SHIPMENT_STYLES[status] ?? 'bg-amber-50 text-amber-800 ring-amber-600/25')}>{SHIPMENT_STATUS_LABELS[status]}</span>
}

const RETURN_STYLES: Partial<Record<ReturnStatus, string>> = {
  requested: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  rejected: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-400/30',
  refunded: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
}

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return <span className={cn(pill, RETURN_STYLES[status] ?? 'bg-sky-50 text-sky-700 ring-sky-600/20')}>{RETURN_STATUS_LABELS[status]}</span>
}

const REFUND_STYLES: Record<RefundStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  processing: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  failed: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-400/30',
}

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  return <span className={cn(pill, REFUND_STYLES[status])}>{REFUND_STATUS_LABELS[status]}</span>
}

/* ---------- Shipment tracking ---------- */

const DIRECTION_LABELS = { forward: 'Delivery', returnPickup: 'Return pickup', replacement: 'Replacement' } as const

/** A parcel with its courier, AWB, tracking link and scans (newest first). */
export function ShipmentTracking({ shipment, devScans = false, onChanged }: { shipment: Shipment; devScans?: boolean; onChanged?: () => void }) {
  const events = [...shipment.events].reverse()
  return (
    <div className="rounded-xl border border-slate-200 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Truck className="h-4 w-4 text-navy-600" aria-hidden />
        <span className="font-semibold text-navy-900">{DIRECTION_LABELS[shipment.direction]}</span>
        <ShipmentStatusBadge status={shipment.status} />
        <span className="text-xs text-slate-500">
          {shipment.courierName}
          {shipment.awb && ` · AWB ${shipment.awb}`}
          {shipment.mode === 'selfShip' && ' · self-shipped'}
        </span>
        {shipment.trackingUrl && (
          <a href={shipment.trackingUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
            Track on courier site <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      </div>
      {shipment.codAmount !== undefined && shipment.codAmount !== null && (
        <p className="mt-1 text-xs text-amber-800">Courier collects {formatPrice2(shipment.codAmount)} in cash</p>
      )}
      {events.length > 0 && (
        <ol className="mt-3 space-y-2 border-l-2 border-slate-100 pl-4">
          {events.map((e, i) => (
            <li key={i} className="relative">
              <span className={cn('absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full', i === 0 ? 'bg-navy-900' : 'bg-slate-300')} aria-hidden />
              <p className={cn('text-xs', i === 0 ? 'font-semibold text-navy-900' : 'text-slate-600')}>
                {e.description ?? (e.status ? SHIPMENT_STATUS_LABELS[e.status] : 'Update')}
                {e.location && <span className="font-normal text-slate-500"> · {e.location}</span>}
              </p>
              <p className="text-[11px] text-slate-400">{formatDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
      )}
      {devScans && shipment.provider === 'simulated' && shipment.awb && !['delivered', 'rtoDelivered', 'cancelled'].includes(shipment.status) && (
        <SimulatedScans awb={shipment.awb} direction={shipment.direction} onChanged={onChanged} />
      )}
    </div>
  )
}

/** Development helper: sends courier scans for a simulated parcel (the real webhook path is used). */
function SimulatedScans({ awb, direction, onChanged }: { awb: string; direction: Shipment['direction']; onChanged?: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const scans: ShipmentStatus[] = direction === 'forward' ? ['inTransit', 'outForDelivery', 'delivered', 'deliveryFailed', 'rtoInitiated', 'rtoDelivered'] : ['inTransit', 'delivered']
  const send = async (status: ShipmentStatus) => {
    setBusy(true)
    try {
      await simulateTracking(awb, status)
      onChanged?.()
    } catch (e) {
      toast.error('Scan not sent', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/60 p-2">
      <p className="text-[11px] font-semibold text-amber-800">Development: simulate a courier scan</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {scans.map((s) => (
          <button key={s} className="btn btn-outline btn-sm !px-2 !py-1 text-xs" disabled={busy} onClick={() => void send(s)}>
            {SHIPMENT_STATUS_LABELS[s]}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---------- Documents, refunds, private images ---------- */

export function DocumentLinks({ invoice, creditNotes }: { invoice?: DocumentRef; creditNotes: DocumentRef[] }) {
  const toast = useToast()
  const docs = [...(invoice ? [invoice] : []), ...creditNotes]
  if (docs.length === 0) return null
  const open = async (d: DocumentRef) => {
    try {
      await openPrivateFile(d.downloadPath, `${d.number.replaceAll('/', '-')}.pdf`)
    } catch (e) {
      toast.error('Could not open the document', errorMessage(e, 'Please try again.'))
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {docs.map((d) => (
        <button key={`${d.kind}-${d.id}`} className="btn btn-outline btn-sm" onClick={() => void open(d)}>
          <FileText className="h-4 w-4" aria-hidden />
          {d.kind === 'invoice' ? 'Invoice' : 'Credit note'} {d.number}
        </button>
      ))}
    </div>
  )
}

export function RefundList({ refunds }: { refunds: RefundSummary[] }) {
  if (refunds.length === 0) return null
  return (
    <ul className="space-y-2 text-sm">
      {refunds.map((r) => (
        <li key={r.refundNumber} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <span>
            <span className="font-semibold text-navy-900">{formatPrice2(r.amount)}</span>
            <span className="ml-2 text-xs text-slate-500">
              {r.refundNumber} · {REFUND_METHOD_LABELS[r.method]}
              {r.bankAccountLast4 && ` (a/c ••${r.bankAccountLast4})`}
              {r.utrNumber && ` · UTR ${r.utrNumber}`}
            </span>
            <span className="block text-xs text-slate-500">{r.reason}</span>
          </span>
          <RefundStatusBadge status={r.status} />
        </li>
      ))}
    </ul>
  )
}

/** An image served by an authorised endpoint (return photos). */
export function PrivateImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let url: string | undefined
    let cancelled = false
    apiClient
      .getBlob(path)
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])
  return src ? (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={alt} className={cn('rounded-lg object-cover', className)} />
    </a>
  ) : (
    <div className={cn('animate-pulse rounded-lg bg-slate-100', className)} />
  )
}

/* ---------- Buyer: cancel and return ---------- */

export function CancelOrderDialog({ order, open, onClose, onDone }: { order: OrderDetail; open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const lines = order.sellerOrders.flatMap((so) => so.items.filter((i) => i.canCancel))
  const [selected, setSelected] = useState<number[]>([])
  const [reasonCode, setReasonCode] = useState('changedMind')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setSelected(lines.map((l) => l.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = async () => {
    setBusy(true)
    try {
      const all = selected.length === lines.length
      const result = await buyerFulfilmentService.cancel(order.orderNumber, { itemIds: all ? [] : selected, reasonCode, reason: reason.trim() || undefined })
      toast.success(
        'Cancelled',
        result.refundAmount > 0 ? `${result.cancelledItems} item(s) cancelled. Refund of ${formatPrice2(result.refundAmount)} started.` : `${result.cancelledItems} item(s) cancelled.`,
      )
      onDone()
      onClose()
    } catch (e) {
      toast.error('Could not cancel', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const refund = order.paymentMethod === 'online' ? lines.filter((l) => selected.includes(l.id)).reduce((s, l) => s + l.lineTotal, 0) : 0
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Cancel items"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Keep order
          </button>
          <button className="btn btn-danger" onClick={() => void submit()} disabled={busy || selected.length === 0}>
            {busy && <Spinner className="h-4 w-4" />} Cancel {selected.length} item{selected.length === 1 ? '' : 's'}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">Items can be cancelled until the seller packs them.</p>
      <ul className="mt-4 space-y-2">
        {lines.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm has-[:checked]:border-navy-600">
              <input
                type="checkbox"
                checked={selected.includes(l.id)}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, l.id] : s.filter((x) => x !== l.id)))}
              />
              <ProductImage src={l.imageUrl} alt="" className="h-10 w-10 rounded" />
              <span className="flex-1">
                {l.productName}
                {l.variantText && <span className="text-slate-500"> · {l.variantText}</span>}
                <span className="block text-xs text-slate-500">Qty {l.quantity}</span>
              </span>
              <span className="font-semibold">{formatPrice2(l.lineTotal)}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-3">
        <Field label="Reason" htmlFor="cancel-reason">
          <select id="cancel-reason" className="input" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            {BUYER_CANCEL_REASONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Anything else? (optional)" htmlFor="cancel-note">
          <textarea id="cancel-note" className="input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      {refund > 0 && (
        <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
          {formatPrice2(refund)} (plus the delivery charge if the whole parcel is cancelled) goes back to your original payment method in 5-7 working days.
        </p>
      )}
    </Modal>
  )
}

export function ReturnRequestDialog({
  order,
  sellerOrder,
  open,
  onClose,
  onDone,
}: {
  order: OrderDetail
  sellerOrder: SellerOrder
  open: boolean
  onClose: () => void
  onDone: (returnNumber: string) => void
}) {
  const toast = useToast()
  const lines = sellerOrder.items.filter((i) => i.returnableQty > 0)
  const [qty, setQty] = useState<Record<number, number>>({})
  const [type, setType] = useState<ReturnType>('return')
  const [reasonCode, setReasonCode] = useState('damaged')
  const [comment, setComment] = useState('')
  const [photos, setPhotos] = useState<Array<{ key: string; preview: string }>>([])
  const [uploading, setUploading] = useState(false)
  const [bank, setBank] = useState({ holderName: '', accountNumber: '', ifsc: '' })
  const [busy, setBusy] = useState(false)
  const needsPhoto = RETURN_REASONS.find((r) => r.code === reasonCode)?.photo ?? false
  const cod = order.paymentMethod === 'cod'

  useEffect(() => {
    if (open) setQty(Object.fromEntries(lines.map((l) => [l.id, l.returnableQty])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const upload = async (files: FileList | null) => {
    if (!files) return
    setUploading(true)
    try {
      for (const file of Array.from(files).slice(0, 5 - photos.length)) {
        const res = await buyerFulfilmentService.uploadPhoto(file)
        setPhotos((p) => [...p, { key: res.key, preview: URL.createObjectURL(file) }])
      }
    } catch (e) {
      toast.error('Photo not uploaded', errorMessage(e, 'Use a JPG or PNG under 5 MB.'))
    } finally {
      setUploading(false)
    }
  }

  const chosen = lines.filter((l) => (qty[l.id] ?? 0) > 0)
  const refund = chosen.reduce((s, l) => s + (l.lineTotal * (qty[l.id] ?? 0)) / l.quantity, 0)

  const submit = async () => {
    setBusy(true)
    try {
      const result = await buyerFulfilmentService.createReturn(order.orderNumber, {
        subOrderNumber: sellerOrder.subOrderNumber,
        type,
        reasonCode,
        comment: comment.trim() || undefined,
        items: chosen.map((l) => ({ orderItemId: l.id, quantity: qty[l.id] })),
        imageKeys: photos.map((p) => p.key),
        bank: type === 'return' && cod ? { ...bank, ifsc: bank.ifsc.toUpperCase() } : undefined,
      })
      toast.success('Request sent', `${type === 'return' ? 'Return' : 'Exchange'} ${result.returnNumber}: the seller will review it shortly.`)
      onDone(result.returnNumber)
      onClose()
    } catch (e) {
      toast.error('Could not send the request', errorMessage(e, 'Please check the details.'))
    } finally {
      setBusy(false)
    }
  }

  const bankOk = type === 'exchange' || !cod || (bank.holderName.trim().length > 1 && /^\d{9,18}$/.test(bank.accountNumber) && /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(bank.ifsc))
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      size="lg"
      title={`Return or exchange · ${sellerOrder.subOrderNumber}`}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Close
          </button>
          <button className="btn btn-primary" onClick={() => void submit()} disabled={busy || uploading || chosen.length === 0 || !bankOk || (needsPhoto && photos.length === 0)}>
            {busy && <Spinner className="h-4 w-4" />} Send request
          </button>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Return or exchange">
        {(['return', 'exchange'] as const).map((t) => (
          <button
            key={t}
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={cn('rounded-xl border p-3 text-left text-sm', type === t ? 'border-navy-900 ring-2 ring-navy-900/10' : 'border-slate-200')}
          >
            <span className="font-semibold">{t === 'return' ? 'Return for a refund' : 'Exchange for the same item'}</span>
            <span className="block text-xs text-slate-500">{t === 'return' ? (cod ? 'Refund to your bank account' : 'Refund to your original payment method') : 'A replacement unit is sent to you'}</span>
          </button>
        ))}
      </div>

      <ul className="mt-4 space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm">
            <ProductImage src={l.imageUrl} alt="" className="h-10 w-10 rounded" />
            <span className="flex-1">
              {l.productName}
              {l.variantText && <span className="text-slate-500"> · {l.variantText}</span>}
              <span className="block text-xs text-slate-500">Return by {l.returnBy ? formatDateTime(l.returnBy) : '-'}</span>
            </span>
            <label className="text-xs text-slate-500">
              Qty{' '}
              <select className="input !w-20 !py-1" value={qty[l.id] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [l.id]: Number(e.target.value) }))}>
                {Array.from({ length: l.returnableQty + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Reason" htmlFor="return-reason">
          <select id="return-reason" className="input" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            {RETURN_REASONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Details (optional)" htmlFor="return-comment">
          <input id="return-comment" className="input" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </div>

      <div className="mt-4">
        <p className="text-sm font-semibold">Photos {needsPhoto ? '(at least one)' : '(optional)'}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((p) => (
            <div key={p.key} className="relative">
              <img src={p.preview} alt="Return photo" className="h-16 w-16 rounded-lg object-cover" />
              <button className="absolute -top-2 -right-2 rounded-full bg-white p-0.5 shadow" aria-label="Remove photo" onClick={() => setPhotos((x) => x.filter((y) => y.key !== p.key))}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {photos.length < 5 && (
            <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-navy-400">
              {uploading ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" aria-hidden />}
              Add
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" multiple onChange={(e) => void upload(e.target.files)} />
            </label>
          )}
        </div>
      </div>

      {type === 'return' && chosen.length > 0 && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Items worth {formatPrice2(refund)} from {sellerOrder.seller.name}. Your share of the return pickup charge for this seller's parcel (normally 50%) is deducted
          from your refund; the seller pays the rest. You will see the exact amount once the pickup is booked.
        </p>
      )}

      {type === 'return' && cod && (
        <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-semibold">Refund to your bank account</p>
          <p className="text-xs text-slate-500">You paid in cash, so we transfer the refund. Your account number is stored encrypted.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Account holder" htmlFor="bank-holder">
              <input id="bank-holder" className="input" value={bank.holderName} onChange={(e) => setBank((b) => ({ ...b, holderName: e.target.value }))} />
            </Field>
            <Field label="Account number" htmlFor="bank-account">
              <input id="bank-account" className="input" inputMode="numeric" value={bank.accountNumber} onChange={(e) => setBank((b) => ({ ...b, accountNumber: e.target.value.replace(/\D/g, '') }))} />
            </Field>
            <Field label="IFSC" htmlFor="bank-ifsc">
              <input id="bank-ifsc" className="input uppercase" maxLength={11} value={bank.ifsc} onChange={(e) => setBank((b) => ({ ...b, ifsc: e.target.value }))} />
            </Field>
          </div>
        </div>
      )}

      {type === 'return' && refund > 0 && (
        <p className="mt-4 text-sm">
          Refund after the seller receives the items: <span className="font-bold">{formatPrice2(Math.round(refund * 100) / 100)}</span>
        </p>
      )}
    </Modal>
  )
}

/* ---------- Seller / admin: fulfilment actions ---------- */

const ACTION_LABELS: Record<string, string> = {
  accept: 'Accept order',
  pack: 'Mark packed',
  createShipment: 'Book courier & print label',
  selfShip: 'Self-ship',
  cancelShipment: 'Cancel shipment',
  dispatch: 'Handed to courier',
  outForDelivery: 'Out for delivery',
  delivered: 'Mark delivered',
  deliveryFailed: 'Delivery failed',
  rto: 'Returned to seller',
  cancel: 'Cancel order',
}

export function FulfilmentActions({ scope, sellerOrder, onChanged }: { scope: 'seller' | 'admin'; sellerOrder: SellerOrder; onChanged: () => void }) {
  const toast = useToast()
  const api = fulfilmentService(scope)
  const sub = sellerOrder.subOrderNumber
  const [setup, setSetup] = useState<ShippingSetup | null>(null)
  const [pickupFrom, setPickupFrom] = useState<{ nickname?: string; bookingNickname: string; status?: string } | null>(null)
  const [dialog, setDialog] = useState<null | 'pack' | 'selfShip' | 'cancel'>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const forward = sellerOrder.shipments.find((s) => s.direction === 'forward' && s.status !== 'cancelled')

  useEffect(() => {
    api.setup().then(setSetup).catch(() => undefined)
    if (scope === 'seller') api.pickupLocation().then(setPickupFrom).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope])

  const run = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key)
    try {
      await work()
      toast.success(done)
      setDialog(null)
      onChanged()
    } catch (e) {
      toast.error('Not done', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const click = (action: string) => {
    switch (action) {
      case 'accept':
        return run(action, () => api.accept(sub), 'Order accepted')
      case 'pack':
      case 'selfShip':
      case 'cancel':
        return setDialog(action)
      case 'createShipment':
        return run(action, () => api.createShipment(sub, { mode: 'aggregator' }), 'Courier booked, label and invoice ready')
      case 'cancelShipment':
        return run(action, () => api.cancelShipment(sub), 'Shipment cancelled')
      case 'dispatch':
        return run(action, () => api.dispatch(sub), 'Marked as shipped')
      case 'outForDelivery':
        return run(action, () => api.delivery(sub, 'outForDelivery'), 'Out for delivery')
      case 'delivered':
        return run(action, () => api.delivery(sub, 'delivered'), 'Marked delivered')
      case 'deliveryFailed':
        return run(action, () => api.delivery(sub, 'deliveryFailed'), 'Failed attempt recorded')
      case 'rto':
        return run(action, () => api.delivery(sub, 'rtoDelivered'), 'Marked returned to seller')
    }
  }

  const printLabel = async () => {
    try {
      await openPrivateFile(api.label(sub), `label-${sub}.pdf`)
    } catch (e) {
      toast.error('Label not available', errorMessage(e, 'Please try again.'))
    }
  }

  return (
    <div className="border-t border-slate-100 px-5 py-4">
      {sellerOrder.acceptBy && (
        <p className="mb-2 text-xs text-amber-800">Accept by {formatDateTime(sellerOrder.acceptBy)} or the order is cancelled automatically.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {sellerOrder.allowedActions.map((a) => (
          <button
            key={a}
            className={cn('btn btn-sm', a === 'cancel' || a === 'cancelShipment' ? 'btn-outline text-red-700' : a === sellerOrder.allowedActions[0] ? 'btn-primary' : 'btn-outline')}
            disabled={busy !== null}
            onClick={() => void click(a)}
          >
            {busy === a && <Spinner className="h-4 w-4" />}
            {ACTION_LABELS[a] ?? a}
          </button>
        ))}
        {forward?.hasLabel && (
          <button className="btn btn-outline btn-sm" onClick={() => void printLabel()}>
            <Printer className="h-4 w-4" aria-hidden /> Print label
          </button>
        )}
      </div>
      {sellerOrder.allowedActions.length === 0 && !forward && <p className="text-xs text-slate-500">No action needed.</p>}
      {pickupFrom && setup?.aggregatorAvailable && sellerOrder.allowedActions.includes('createShipment') && (
        <p className="mt-2 text-xs text-slate-500">
          Courier collects from pickup location <span className="font-mono">{pickupFrom.bookingNickname}</span>
          {pickupFrom.nickname && pickupFrom.nickname !== pickupFrom.bookingNickname ? ' (yours is being registered)' : ''}.
        </p>
      )}

      <PackDialog open={dialog === 'pack'} busy={busy === 'pack'} onClose={() => setDialog(null)} onSubmit={(p) => void run('pack', () => api.pack(sub, p), 'Marked packed')} />
      <ShipDialog
        open={dialog === 'selfShip'}
        title="Self-ship with your courier"
        setup={setup}
        busy={busy === 'selfShip'}
        allowDispatch
        onClose={() => setDialog(null)}
        onSubmit={(input) => void run('selfShip', () => api.createShipment(sub, input), 'Shipment saved, invoice ready')}
      />
      <ReasonDialog
        open={dialog === 'cancel'}
        title={`Cancel ${sub}`}
        reasons={SELLER_CANCEL_REASONS}
        busy={busy === 'cancel'}
        onClose={() => setDialog(null)}
        onSubmit={(code, note) => void run('cancel', () => api.cancel(sub, code, note), 'Order cancelled, buyer informed')}
      />
    </div>
  )
}

function PackDialog({ open, busy, onClose, onSubmit }: { open: boolean; busy: boolean; onClose: () => void; onSubmit: (p: { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number }) => void }) {
  const [v, setV] = useState({ weightGrams: '500', lengthCm: '20', breadthCm: '15', heightCm: '10' })
  const num = (k: keyof typeof v) => Number(v[k])
  const ok = num('weightGrams') > 0 && num('lengthCm') > 0 && num('breadthCm') > 0 && num('heightCm') > 0
  const input = (k: keyof typeof v, label: string) => (
    <Field label={label} htmlFor={`pack-${k}`}>
      <input id={`pack-${k}`} className="input" inputMode="decimal" value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />
    </Field>
  )
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Packed parcel"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={!ok || busy} onClick={() => onSubmit({ weightGrams: num('weightGrams'), lengthCm: num('lengthCm'), breadthCm: num('breadthCm'), heightCm: num('heightCm') })}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <p className="mb-3 flex items-center gap-2 text-sm text-slate-600">
        <Package className="h-4 w-4" aria-hidden /> Weight and size of the packed box (used for the courier booking).
      </p>
      <div className="grid grid-cols-2 gap-3">
        {input('weightGrams', 'Weight (grams)')}
        {input('lengthCm', 'Length (cm)')}
        {input('breadthCm', 'Breadth (cm)')}
        {input('heightCm', 'Height (cm)')}
      </div>
    </Modal>
  )
}

export function ShipDialog({
  open,
  title,
  setup,
  busy,
  allowDispatch = false,
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  setup: ShippingSetup | null
  busy: boolean
  allowDispatch?: boolean
  onClose: () => void
  onSubmit: (input: ShipmentInput) => void
}) {
  const [courierId, setCourierId] = useState<number | ''>('')
  const [courierName, setCourierName] = useState('')
  const [awb, setAwb] = useState('')
  const [trackingUrl, setTrackingUrl] = useState('')
  const [dispatchNow, setDispatchNow] = useState(true)
  const other = setup?.couriers.find((c) => c.id === courierId)?.code === 'other'
  const ok = courierId !== '' && awb.trim().length >= 5 && (!other || courierName.trim().length > 1)
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!ok || busy}
            onClick={() =>
              onSubmit({
                mode: 'selfShip',
                courierId: Number(courierId),
                courierName: other ? courierName.trim() : undefined,
                awb: awb.trim(),
                trackingUrl: trackingUrl.trim() || undefined,
                dispatchNow: allowDispatch ? dispatchNow : undefined,
              })
            }
          >
            {busy && <Spinner className="h-4 w-4" />} Save shipment
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Courier" htmlFor="ship-courier">
          <select id="ship-courier" className="input" value={courierId} onChange={(e) => setCourierId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Choose the courier</option>
            {setup?.couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        {other && (
          <Field label="Courier name" htmlFor="ship-courier-name">
            <input id="ship-courier-name" className="input" value={courierName} onChange={(e) => setCourierName(e.target.value)} />
          </Field>
        )}
        <Field label="AWB / tracking number" htmlFor="ship-awb">
          <input id="ship-awb" className="input uppercase" maxLength={40} value={awb} onChange={(e) => setAwb(e.target.value)} />
        </Field>
        <Field label="Tracking link (optional)" htmlFor="ship-url" hint="Filled in automatically for the listed couriers.">
          <input id="ship-url" className="input" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
        </Field>
        {allowDispatch && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dispatchNow} onChange={(e) => setDispatchNow(e.target.checked)} /> The parcel has already been handed to the courier
          </label>
        )}
      </div>
    </Modal>
  )
}

export function ReasonDialog({
  open,
  title,
  reasons,
  busy,
  requireNote = false,
  confirmLabel = 'Confirm',
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  reasons?: Array<{ code: string; label: string }>
  busy: boolean
  requireNote?: boolean
  confirmLabel?: string
  onClose: () => void
  onSubmit: (code: string, note?: string) => void
}) {
  const [code, setCode] = useState(reasons?.[0]?.code ?? '')
  const [note, setNote] = useState('')
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Back
          </button>
          <button className="btn btn-danger" disabled={busy || (requireNote && note.trim().length < 3)} onClick={() => onSubmit(code, note.trim() || undefined)}>
            {busy && <Spinner className="h-4 w-4" />} {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {reasons && (
          <Field label="Reason" htmlFor="reason-code">
            <select id="reason-code" className="input" value={code} onChange={(e) => setCode(e.target.value)}>
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={requireNote ? 'Note for the buyer' : 'Note (optional)'} htmlFor="reason-note">
          <textarea id="reason-note" className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

/* ---------- Return detail (buyer, seller, admin) ---------- */

const RETURN_ACTION_LABELS: Record<string, string> = {
  cancel: 'Withdraw request',
  approve: 'Approve',
  reject: 'Reject',
  pickedUp: 'Mark picked up',
  received: 'Items received & checked',
  shipReplacement: 'Ship replacement',
  complete: 'Replacement delivered',
}

export function ReturnDetailView({ ret, scope, onChanged }: { ret: ReturnDetail; scope: 'buyer' | 'seller' | 'admin'; onChanged: (r?: ReturnDetail) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [dialog, setDialog] = useState<null | 'reject' | 'ship' | 'approve'>(null)
  const [setup, setSetup] = useState<ShippingSetup | null>(null)
  const staff = scope !== 'buyer'
  const api = staff ? returnsService(scope) : null

  useEffect(() => {
    if (staff) fulfilmentService(scope).setup().then(setSetup).catch(() => undefined)
  }, [scope, staff])

  const run = async (key: string, work: () => Promise<ReturnDetail>, done: string) => {
    setBusy(key)
    try {
      const r = await work()
      toast.success(done)
      setDialog(null)
      onChanged(r)
    } catch (e) {
      toast.error('Not done', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const click = (a: string) => {
    if (a === 'cancel') return run(a, () => buyerFulfilmentService.cancelReturn(ret.returnNumber), 'Return withdrawn')
    if (!api) return
    if (a === 'approve') return setDialog('approve')
    if (a === 'reject') return setDialog('reject')
    if (a === 'pickedUp') return run(a, () => api.pickedUp(ret.returnNumber), 'Marked picked up')
    if (a === 'received') return run(a, () => api.received(ret.returnNumber), ret.type === 'return' ? 'Received: refund issued' : 'Received: ship the replacement')
    if (a === 'shipReplacement') return setDialog('ship')
    if (a === 'complete') return run(a, () => api.complete(ret.returnNumber), 'Exchange completed')
  }

  const a = ret.pickupAddress
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-4 lg:col-span-2">
        <div className="card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <ReturnStatusBadge status={ret.status} />
            <span className="text-sm text-slate-600">
              {ret.type === 'return' ? 'Return' : 'Exchange'} · {RETURN_REASONS.find((r) => r.code === ret.reasonCode)?.label ?? ret.reasonCode}
            </span>
          </div>
          {ret.comment && <p className="mt-2 text-sm text-slate-600">“{ret.comment}”</p>}
          {ret.sellerNote && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Seller: {ret.sellerNote}</p>}
          <ul className="mt-4 divide-y divide-slate-100">
            {ret.items.map((i) => (
              <li key={i.orderItemId} className="flex items-center gap-3 py-3 text-sm">
                <ProductImage src={i.imageUrl} alt="" className="h-12 w-12 rounded-lg" />
                <span className="flex-1">
                  <span className="font-semibold text-navy-900">{i.productName}</span>
                  {i.variantText && <span className="text-slate-500"> · {i.variantText}</span>}
                  <span className="block text-xs text-slate-500">
                    Qty {i.quantity} · SKU {i.sku}
                    {i.exchangeVariantText && ` · replacement: ${i.exchangeVariantText}`}
                  </span>
                </span>
                {ret.type === 'return' && <span className="font-semibold">{formatPrice2(i.refundAmount)}</span>}
              </li>
            ))}
          </ul>
          {ret.images.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {ret.images.map((img) => (
                <PrivateImage key={img.id} path={img.path} alt="Return photo" className="h-20 w-20" />
              ))}
            </div>
          )}
          {ret.allowedActions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              {ret.allowedActions.map((x, i) => (
                <button key={x} className={cn('btn btn-sm', x === 'reject' || x === 'cancel' ? 'btn-outline text-red-700' : i === 0 ? 'btn-primary' : 'btn-outline')} disabled={busy !== null} onClick={() => void click(x)}>
                  {busy === x && <Spinner className="h-4 w-4" />}
                  {RETURN_ACTION_LABELS[x] ?? x}
                </button>
              ))}
            </div>
          )}
        </div>

        {ret.shipments.length > 0 && (
          <div className="card space-y-3 p-5">
            <h2 className="font-bold">Pickup and shipping</h2>
            {ret.shipments.map((s) => (
              <ShipmentTracking key={s.id} shipment={s} devScans={staff} onChanged={() => onChanged()} />
            ))}
          </div>
        )}
      </section>

      <aside className="space-y-4">
        <div className="card p-5 text-sm">
          <h2 className="font-bold">{ret.type === 'return' ? 'Refund' : 'Exchange'}</h2>
          {ret.type === 'return' ? (
            <>
              <p className="mt-2 text-2xl font-extrabold text-navy-900">{formatPrice2(ret.netRefundAmount ?? ret.refundAmount)}</p>
              <ReturnShippingBreakdown ret={ret} />
              <p className="text-xs text-slate-500">
                {ret.refundMethod ? REFUND_METHOD_LABELS[ret.refundMethod] : ''}
                {ret.bankAccountLast4 && ` · a/c ••${ret.bankAccountLast4} (${ret.bankIfsc})`}
              </p>
              <div className="mt-3">
                <RefundList refunds={ret.refunds} />
              </div>
              {ret.refunds.length === 0 && <p className="mt-2 text-xs text-slate-500">Issued as soon as the seller receives the items.</p>}
            </>
          ) : (
            <p className="mt-2 text-slate-600">A replacement is shipped after the seller receives the items.</p>
          )}
          {ret.creditNotes.length > 0 && (
            <div className="mt-3">
              <DocumentLinks creditNotes={ret.creditNotes} />
            </div>
          )}
        </div>
        <div className="card p-5 text-sm">
          <h2 className="flex items-center gap-2 font-bold">
            <MapPin className="h-4 w-4 text-navy-600" aria-hidden /> Pickup address
          </h2>
          <p className="mt-2 leading-relaxed text-slate-600">
            <span className="font-semibold text-navy-900">{a.contactName}</span>
            <br />
            {a.line1}
            {a.line2 && `, ${a.line2}`}
            <br />
            {a.city}, {a.state} {a.pincode}
            {staff && (
              <>
                <br />
                Phone {a.contactMobile}
              </>
            )}
          </p>
        </div>
        <Timeline
          rows={[
            ['Requested', ret.requestedAt],
            ['Approved', ret.approvedAt],
            ['Picked up', ret.pickedUpAt],
            ['Received', ret.receivedAt],
            ['Closed', ret.closedAt],
          ]}
        />
      </aside>

      {api && (
        <>
          <ReasonDialog
            open={dialog === 'reject'}
            title={`Reject ${ret.returnNumber}`}
            busy={busy === 'reject'}
            requireNote
            confirmLabel="Reject"
            onClose={() => setDialog(null)}
            onSubmit={(_, note) => void run('reject', () => api.reject(ret.returnNumber, note ?? ''), 'Return rejected')}
          />
          <Modal
            open={dialog === 'approve'}
            onClose={() => setDialog(null)}
            title={`Approve ${ret.returnNumber}`}
            footer={
              <>
                <button className="btn btn-outline" onClick={() => setDialog(null)}>
                  Back
                </button>
                <button className="btn btn-primary" disabled={busy !== null} onClick={() => void run('approve', () => api.approve(ret.returnNumber), 'Return approved')}>
                  {busy === 'approve' && <Spinner className="h-4 w-4" />} Approve
                </button>
              </>
            }
          >
            <p className="text-sm text-slate-600">
              {setup?.aggregatorAvailable ? 'A courier pickup from the buyer is booked automatically.' : 'Arrange the pickup with your courier, then mark it picked up.'}
              {ret.type === 'exchange' && ' The replacement unit is reserved from your stock now.'}
            </p>
          </Modal>
          <ReplacementDialog
            open={dialog === 'ship'}
            setup={setup}
            busy={busy === 'ship'}
            onClose={() => setDialog(null)}
            onSubmit={(input) => void run('ship', () => api.shipReplacement(ret.returnNumber, input), 'Replacement shipped')}
          />
        </>
      )}
    </div>
  )
}

function ReplacementDialog({ open, setup, busy, onClose, onSubmit }: { open: boolean; setup: ShippingSetup | null; busy: boolean; onClose: () => void; onSubmit: (i: ShipmentInput) => void }) {
  const [self, setSelf] = useState(false)
  if (self || !setup?.aggregatorAvailable)
    return <ShipDialog open={open} title="Ship the replacement" setup={setup} busy={busy} onClose={onClose} onSubmit={onSubmit} />
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ship the replacement"
      footer={
        <>
          <button className="btn btn-outline" onClick={() => setSelf(true)}>
            Self-ship instead
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={() => onSubmit({ mode: 'aggregator' })}>
            {busy && <Spinner className="h-4 w-4" />} Book courier
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">A courier is booked to deliver the replacement to the buyer.</p>
    </Modal>
  )
}

export function Timeline({ rows }: { rows: Array<[string, string | undefined]> }): ReactNode {
  const done = rows.filter(([, at]) => at)
  if (done.length === 0) return null
  return (
    <div className="card p-5 text-sm">
      <h2 className="font-bold">Timeline</h2>
      <ul className="mt-2 space-y-1">
        {done.map(([label, at]) => (
          <li key={label} className="flex justify-between gap-2">
            <span className="text-slate-600">{label}</span>
            <span className="text-xs text-slate-500">{formatDateTime(at!)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Refund summary of a return: item value, the buyer's share of this seller's return pickup charge, and what is paid
 * back. Sellers and admins also see the seller's share (charged to the seller ledger).
 */
function ReturnShippingBreakdown({ ret }: { ret: ReturnDetail }) {
  const deduction = ret.returnShippingDeduction ?? 0
  const sellerShare = ret.sellerReturnShippingDeduction
  if (ret.reverseShippingCost === undefined || ret.reverseShippingCost === null) {
    return ret.customerReturnShippingSharePercent ? (
      <p className="mt-1 text-xs text-slate-500">
        {ret.customerReturnShippingSharePercent}% of the return pickup charge is deducted from the refund once the pickup is booked.
      </p>
    ) : null
  }
  return (
    <dl className="mt-3 space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
      <div className="flex justify-between">
        <dt className="text-slate-600">Items returned</dt>
        <dd>{formatPrice2(ret.refundAmount)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-slate-600">Return pickup charge</dt>
        <dd>{formatPrice2(ret.reverseShippingCost)}</dd>
      </div>
      <div className="flex justify-between text-red-700">
        <dt>Your share ({ret.customerReturnShippingSharePercent ?? 50}%)</dt>
        <dd>−{formatPrice2(deduction)}</dd>
      </div>
      {sellerShare !== undefined && sellerShare !== null && (
        <div className="flex justify-between text-slate-600">
          <dt>Seller share ({ret.sellerReturnShippingSharePercent ?? 50}%, charged to the seller)</dt>
          <dd>{formatPrice2(sellerShare)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-navy-900">
        <dt>Refund</dt>
        <dd>{formatPrice2(ret.netRefundAmount ?? ret.refundAmount - deduction)}</dd>
      </div>
    </dl>
  )
}
