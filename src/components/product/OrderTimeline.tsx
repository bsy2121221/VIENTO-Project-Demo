import { Check, CircleDot, ClipboardCheck, Home, PackageCheck, Truck, XCircle } from 'lucide-react'
import type { OrderDetail, OrderStatus } from '@/types/commerce'
import { cn, formatDateTime } from '@/lib/format'

/** The happy path shown as steps. Phase 5 adds the fulfilment statuses; cancelled orders show a single red step. */
const STEPS: Array<{ status: OrderStatus; label: string; icon: typeof Check; covers: OrderStatus[] }> = [
  { status: 'placed', label: 'Order placed', icon: ClipboardCheck, covers: ['placed'] },
  { status: 'confirmed', label: 'Confirmed', icon: Check, covers: ['confirmed'] },
  { status: 'packed', label: 'Packed', icon: PackageCheck, covers: ['packed', 'readyToShip'] },
  { status: 'shipped', label: 'Shipped', icon: Truck, covers: ['shipped', 'outForDelivery'] },
  { status: 'delivered', label: 'Delivered', icon: Home, covers: ['delivered', 'returnRequested', 'returned'] },
]

export default function OrderTimeline({ order }: { order: OrderDetail }) {
  if (order.status === 'cancelled' || order.status === 'rto') {
    const event = [...order.history].reverse().find((h) => h.status === order.status)
    return (
      <p className="flex items-center gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800">
        <XCircle className="h-5 w-5" aria-hidden />
        {order.status === 'cancelled' ? 'This order was cancelled' : 'This order was returned to the seller'}
        {event && ` on ${formatDateTime(event.at)}`}
        {event?.note && `: ${event.note}`}
      </p>
    )
  }

  const current = STEPS.findIndex((s) => s.covers.includes(order.status))
  return (
    <ol className="relative grid gap-0 md:grid-cols-5" aria-label="Order progress">
      {STEPS.map((step, i) => {
        const event = order.history.find((e) => step.covers.includes(e.status))
        const done = i <= current
        const isCurrent = i === current
        const Icon = step.icon
        return (
          <li key={step.status} className="relative flex gap-4 pb-8 md:flex-col md:items-center md:pb-0 md:text-center" aria-current={isCurrent ? 'step' : undefined}>
            {i < STEPS.length - 1 && (
              <span
                className={cn('absolute top-11 left-[21px] h-[calc(100%-2.75rem)] w-0.5 md:top-[21px] md:left-[calc(50%+26px)] md:h-0.5 md:w-[calc(100%-52px)]', i < current ? 'bg-navy-900' : 'bg-slate-200')}
                aria-hidden
              />
            )}
            <span
              className={cn(
                'relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition',
                done ? 'border-navy-900 bg-navy-900 text-gold-300' : 'border-slate-200 bg-white text-slate-300',
                isCurrent && 'ring-4 ring-gold-300/50',
              )}
            >
              {isCurrent ? <CircleDot className="h-5 w-5" aria-hidden /> : <Icon className="h-5 w-5" aria-hidden />}
            </span>
            <div className="md:mt-3">
              <p className={cn('text-sm font-bold', done ? 'text-navy-900' : 'text-slate-400')}>{step.label}</p>
              <p className="mt-0.5 text-xs text-slate-500">{event ? formatDateTime(event.at) : done ? 'Completed' : 'Pending'}</p>
              {isCurrent && event?.note && <p className="mt-1 text-xs text-slate-600 md:max-w-[11rem]">{event.note}</p>}
              <span className="sr-only">{done ? (isCurrent ? '(current step)' : '(completed)') : '(upcoming)'}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
