import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Lock, Search, UserCheck, UserMinus } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, PageLoader, Spinner } from '@/components/ui'
import { ReplyBox, TicketPriorityBadge, TicketStatusBadge, TicketThread, ticketError } from '@/components/support/TicketUi'
import { useToast } from '@/context/ToastContext'
import { adminTicketService } from '@/services/supportService'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDateTime } from '@/lib/format'
import {
  ADMIN_TICKET_STATUS_LABELS,
  TICKET_PRIORITY_LABELS,
  type AdminTicketListParams,
  type TicketCounts,
  type TicketDetail,
  type TicketListItem,
  type TicketPriority,
  type TicketStatus,
  type UpdateTicketInput,
} from '@/types/support'

const CATEGORIES = [
  { code: 'order', label: 'Order' },
  { code: 'delivery', label: 'Delivery' },
  { code: 'return_refund', label: 'Return or refund' },
  { code: 'payment', label: 'Payment' },
  { code: 'account', label: 'My account' },
  { code: 'product', label: 'Product' },
  { code: 'seller_payout', label: 'Seller payments and payouts' },
  { code: 'seller_account', label: 'Seller account' },
  { code: 'other', label: 'Something else' },
]

const TABS: Array<{ key: string; label: string; statuses?: string; count?: (c: TicketCounts) => number }> = [
  { key: 'open', label: 'Needs reply', statuses: 'open', count: (c) => c.open },
  { key: 'progress', label: 'In progress', statuses: 'inProgress', count: (c) => c.inProgress },
  { key: 'waiting', label: 'Waiting for requester', statuses: 'awaitingRequester', count: (c) => c.awaitingRequester },
  { key: 'resolved', label: 'Resolved', statuses: 'resolved', count: (c) => c.resolved },
  { key: 'closed', label: 'Closed', statuses: 'closed' },
  { key: 'all', label: 'All' },
]

const PRIORITIES: TicketPriority[] = ['low', 'normal', 'high', 'urgent']
const PRIORITY_RANK: Record<TicketPriority, number> = { low: 0, normal: 1, high: 2, urgent: 3 }

/** Admin > Support (needs support.manage): the queue of customer and seller tickets. */
export function TicketsAdminPage() {
  const [tab, setTab] = useState('open')
  const [filters, setFilters] = useState<AdminTicketListParams>({})
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<PagedResult<TicketListItem> | null>(null)
  const [counts, setCounts] = useState<TicketCounts | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const statuses = TABS.find((t) => t.key === tab)?.statuses
      const [list, c] = await Promise.all([adminTicketService.list({ ...filters, statuses, pageNumber, pageSize: 20 }), adminTicketService.counts()])
      setPage(list)
      setCounts(c)
    } catch (e) {
      setError(ticketError(e, 'Could not load tickets.'))
    }
  }, [tab, filters, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const set = (patch: Partial<AdminTicketListParams>) => {
    setPageNumber(1)
    setFilters((f) => ({ ...f, ...patch }))
  }

  return (
    <>
      <AdminPageHeader
        title="Support tickets"
        description={
          counts ? `${counts.unassigned} open ticket${counts.unassigned === 1 ? '' : 's'} not picked up · ${counts.assignedToMe} assigned to you` : 'Customer and seller tickets.'
        }
      />
      <div className="no-scrollbar mb-4 flex gap-1 overflow-x-auto" role="tablist" aria-label="Ticket status">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key)
              setPageNumber(1)
            }}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
          >
            {t.label}
            {counts && t.count && <span className="ml-1.5 opacity-70">{t.count(counts)}</span>}
          </button>
        ))}
      </div>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <form
          className="relative lg:col-span-2"
          onSubmit={(e) => {
            e.preventDefault()
            set({ search: search.trim() || undefined })
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Ticket, order, subject, name, mobile" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tickets" />
        </form>
        <select className="input" aria-label="Category" value={filters.category ?? ''} onChange={(e) => set({ category: e.target.value || undefined })}>
          <option value="">All topics</option>
          {CATEGORIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Requester"
          value={filters.requesterType ?? ''}
          onChange={(e) => set({ requesterType: (e.target.value || undefined) as AdminTicketListParams['requesterType'] })}
        >
          <option value="">Customers and sellers</option>
          <option value="customer">Customers</option>
          <option value="seller">Sellers</option>
        </select>
        <div className="grid grid-cols-2 gap-3">
          <select className="input" aria-label="Priority" value={filters.priority ?? ''} onChange={(e) => set({ priority: (e.target.value || undefined) as TicketPriority | undefined })}>
            <option value="">Any priority</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TICKET_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          <select className="input" aria-label="Assignment" value={filters.assigned ?? ''} onChange={(e) => set({ assigned: e.target.value || undefined })}>
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading tickets…" />}
      {page && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Last activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {page.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    No tickets here.
                  </td>
                </tr>
              )}
              {page.items.map((t) => (
                <tr key={t.ticketNumber} className={cn('hover:bg-slate-50', t.lastReplyBy === 'requester' && t.status === 'open' && 'bg-amber-50/40')}>
                  <td className="px-4 py-3">
                    <Link to={`/admin/tickets/${t.ticketNumber}`} className="font-semibold text-navy-800 hover:underline">
                      {t.subject}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {t.ticketNumber}
                      {(t.subOrderNumber ?? t.orderNumber) && ` · ${t.subOrderNumber ?? t.orderNumber}`} · {t.messageCount} message{t.messageCount === 1 ? '' : 's'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{t.requesterType === 'seller' ? (t.sellerName ?? t.requesterName) : t.requesterName}</p>
                    <p className="text-xs text-slate-500">
                      {t.requesterType === 'seller' ? 'Seller' : 'Customer'}
                      {t.requesterMobile && ` · ${t.requesterMobile}`}
                    </p>
                  </td>
                  <td className="px-4 py-3">{t.categoryLabel}</td>
                  <td className="px-4 py-3">
                    <TicketPriorityBadge priority={t.priority} />
                  </td>
                  <td className="px-4 py-3">
                    <TicketStatusBadge status={t.status} admin />
                  </td>
                  <td className="px-4 py-3 text-xs">{t.assignedToMe ? <span className="font-semibold text-navy-800">You</span> : (t.assignedToName ?? <span className="text-slate-400">Nobody</span>)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDateTime(t.lastMessageAt)}
                    <br />
                    {t.lastReplyBy === 'agent' ? 'by support' : 'by requester'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page && page.totalPages > 1 && (
        <div className="mt-4 flex justify-center gap-3">
          <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
            Previous
          </button>
          <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setPageNumber((n) => n + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}

/** Admin > Support > ticket: the conversation with internal notes, reply, assignment, priority and status. */
export function TicketDetailAdminPage() {
  const { ticketNumber = '' } = useParams()
  const toast = useToast()
  const [ticket, setTicket] = useState<TicketDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [replyStatus, setReplyStatus] = useState<TicketStatus>('awaitingRequester')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setTicket(await adminTicketService.get(ticketNumber))
    } catch (e) {
      setError(ticketError(e, 'Could not load the ticket.'))
    }
  }, [ticketNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!ticket) return <PageLoader label="Loading ticket…" />

  const update = async (key: string, input: UpdateTicketInput, done: string) => {
    setBusy(key)
    try {
      setTicket(await adminTicketService.update(ticket.ticketNumber, { ...input, rowVersion: ticket.rowVersion }))
      toast.success(done)
    } catch (e) {
      toast.error('Not changed', ticketError(e, 'Please try again.'))
      await load()
    } finally {
      setBusy(null)
    }
  }

  const canAct = ticket.actions.length > 0
  const from = ticket.requesterType === 'seller' ? (ticket.sellerName ?? ticket.requesterName) : ticket.requesterName
  const orderNo = ticket.orderNumber

  return (
    <>
      <Link to="/admin/tickets" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All tickets
      </Link>
      <AdminPageHeader
        title={ticket.subject}
        description={`${ticket.ticketNumber} · ${ticket.categoryLabel} · ${ticket.requesterType === 'seller' ? 'Seller' : 'Customer'} ${from} · raised ${formatDateTime(ticket.createdAt)}`}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <TicketThread ticket={ticket} />
          {canAct ? (
            <div className="space-y-2">
              <div className="flex gap-1" role="tablist" aria-label="Message type">
                {(['reply', 'note'] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => setMode(m)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold ${mode === m ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
                  >
                    {m === 'note' && <Lock className="h-3.5 w-3.5" aria-hidden />}
                    {m === 'reply' ? 'Reply to requester' : 'Internal note'}
                  </button>
                ))}
              </div>
              <ReplyBox
                key={mode}
                tone={mode === 'note' ? 'internal' : 'default'}
                label={mode === 'note' ? 'Add note' : 'Send reply'}
                placeholder={mode === 'note' ? 'Only the support team sees this note…' : `Reply to ${from}…`}
                extra={
                  mode === 'reply' && (
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      Then set
                      <select className="input w-auto py-1.5" value={replyStatus} onChange={(e) => setReplyStatus(e.target.value as TicketStatus)} aria-label="Status after the reply">
                        {(['awaitingRequester', 'inProgress', 'resolved', 'closed'] as TicketStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {ADMIN_TICKET_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )
                }
                onSend={async (message, files) => {
                  try {
                    setTicket(
                      await adminTicketService.reply(ticket.ticketNumber, message, mode === 'note' ? { internal: true, files } : { status: replyStatus, files }),
                    )
                    toast.success(mode === 'note' ? 'Note added' : 'Reply sent', mode === 'note' ? undefined : 'The requester has been notified.')
                    setReplyStatus('awaitingRequester')
                    return true
                  } catch (e) {
                    toast.error('Not sent', ticketError(e, 'Please try again.'))
                    return false
                  }
                }}
              />
            </div>
          ) : (
            <p className="card p-4 text-center text-sm text-slate-500">This ticket is closed.</p>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card space-y-3 p-5 text-sm">
            <h2 className="font-bold text-navy-900">Requester</h2>
            <p className="font-semibold">{from}</p>
            {ticket.requesterType === 'seller' && ticket.sellerName && <p className="text-xs text-slate-500">Owner: {ticket.requesterName}</p>}
            {ticket.requesterMobile && <p className="text-slate-600">{ticket.requesterMobile}</p>}
            {ticket.requesterEmail && <p className="break-all text-slate-600">{ticket.requesterEmail}</p>}
            {orderNo && (
              <p>
                Order{' '}
                <Link to={`/admin/orders/${orderNo}`} className="font-semibold text-navy-700 hover:underline">
                  {ticket.subOrderNumber ?? orderNo}
                </Link>
              </p>
            )}
          </div>

          <div className="card space-y-4 p-5 text-sm">
            <h2 className="font-bold text-navy-900">Ticket</h2>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <TicketStatusBadge status={ticket.status} admin />
            </div>
            {canAct && (
              <label className="block">
                <span className="text-xs text-slate-500">Change status</span>
                <select
                  className="input mt-1"
                  value={ticket.status}
                  disabled={busy !== null}
                  onChange={(e) => {
                    const status = e.target.value as TicketStatus
                    if (status === 'closed' && !window.confirm('Close this ticket? Nobody can reply to it afterwards.')) return
                    void update('status', { status }, `Status: ${ADMIN_TICKET_STATUS_LABELS[status]}`)
                  }}
                >
                  {(Object.keys(ADMIN_TICKET_STATUS_LABELS) as TicketStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {ADMIN_TICKET_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Priority</span>
              <TicketPriorityBadge priority={ticket.priority} />
            </div>
            {canAct && (
              <div className="grid grid-cols-4 gap-1" role="group" aria-label="Priority">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={busy !== null || ticket.priority === p}
                    onClick={() => void update('priority', { priority: p }, `Priority: ${TICKET_PRIORITY_LABELS[p]}`)}
                    className={cn(
                      'rounded-lg px-2 py-1.5 text-xs font-semibold ring-1',
                      ticket.priority === p ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50',
                      PRIORITY_RANK[p] >= 2 && ticket.priority !== p && 'text-orange-700',
                    )}
                  >
                    {TICKET_PRIORITY_LABELS[p]}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Assigned to</span>
              <span className="font-semibold">{ticket.assignedToMe ? 'You' : (ticket.assignedToName ?? 'Nobody')}</span>
            </div>
            {canAct &&
              (ticket.assignedToMe ? (
                <button type="button" className="btn btn-outline btn-sm w-full" disabled={busy !== null} onClick={() => void update('assign', { unassign: true }, 'Unassigned')}>
                  {busy === 'assign' ? <Spinner className="h-4 w-4" /> : <UserMinus className="h-4 w-4" aria-hidden />} Unassign me
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm w-full" disabled={busy !== null} onClick={() => void update('assign', { assignToMe: true }, 'Assigned to you')}>
                  {busy === 'assign' ? <Spinner className="h-4 w-4" /> : <UserCheck className="h-4 w-4" aria-hidden />} Assign to me
                </button>
              ))}
            <dl className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <div className="flex justify-between">
                <dt>First response</dt>
                <dd>{ticket.firstResponseAt ? formatDateTime(ticket.firstResponseAt) : 'Not yet'}</dd>
              </div>
              {ticket.resolvedAt && (
                <div className="flex justify-between">
                  <dt>Resolved</dt>
                  <dd>{formatDateTime(ticket.resolvedAt)}</dd>
                </div>
              )}
              {ticket.closedAt && (
                <div className="flex justify-between">
                  <dt>Closed</dt>
                  <dd>{formatDateTime(ticket.closedAt)}</dd>
                </div>
              )}
            </dl>
          </div>
        </aside>
      </div>
    </>
  )
}
