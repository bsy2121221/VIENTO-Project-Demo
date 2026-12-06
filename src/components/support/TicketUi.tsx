import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, FileText, ImageIcon, LifeBuoy, Lock, Paperclip, Search, Send, X } from 'lucide-react'
import { EmptyState, ErrorState, Field, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { cn, formatDate, formatDateTime } from '@/lib/format'
import type { PagedResult } from '@/lib/apiClient'
import { myOrdersService, sellerOrdersService } from '@/services/commerceService'
import { openTicketAttachment, ticketService } from '@/services/supportService'
import {
  ADMIN_TICKET_STATUS_LABELS,
  TICKET_FILE_ACCEPT,
  TICKET_MAX_FILE_BYTES,
  TICKET_MAX_FILES,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  type TicketAttachment,
  type TicketCategory,
  type TicketDetail,
  type TicketListItem,
  type TicketPriority,
  type TicketScope,
  type TicketStatus,
} from '@/types/support'

export const ticketError = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

/** Where a requester's ticket pages live. */
export const ticketBase = (scope: 'me' | 'seller') => (scope === 'seller' ? '/seller/tickets' : '/account/tickets')

/* ---------------------------------------------------------------- Badges */

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  inProgress: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  awaitingRequester: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  closed: 'bg-slate-100 text-slate-600 ring-slate-400/30',
}

export function TicketStatusBadge({ status, admin = false }: { status: TicketStatus; admin?: boolean }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', STATUS_STYLES[status])}>
      {(admin ? ADMIN_TICKET_STATUS_LABELS : TICKET_STATUS_LABELS)[status]}
    </span>
  )
}

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  low: 'bg-slate-100 text-slate-600 ring-slate-400/30',
  normal: 'bg-white text-slate-600 ring-slate-300',
  high: 'bg-orange-50 text-orange-700 ring-orange-600/25',
  urgent: 'bg-red-50 text-red-700 ring-red-600/25',
}

export function TicketPriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', PRIORITY_STYLES[priority])}>
      {TICKET_PRIORITY_LABELS[priority]}
    </span>
  )
}

/* ---------------------------------------------------------------- Attachments */

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** Picks up to 3 photos/PDFs (5 MB each). The API checks the real file type again. */
export function AttachmentPicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)

  const add = (list: FileList | null) => {
    if (!list) return
    const next = [...files]
    for (const file of Array.from(list)) {
      if (next.length >= TICKET_MAX_FILES) {
        toast.error('Too many files', `Attach up to ${TICKET_MAX_FILES} files.`)
        break
      }
      if (!TICKET_FILE_ACCEPT.split(',').includes(file.type)) {
        toast.error('File not supported', `${file.name}: attach JPG, PNG or WebP photos or PDF files.`)
        continue
      }
      if (file.size > TICKET_MAX_FILE_BYTES) {
        toast.error('File too large', `${file.name} is larger than 5 MB.`)
        continue
      }
      next.push(file)
    }
    onChange(next)
    if (input.current) input.current.value = ''
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" accept={TICKET_FILE_ACCEPT} multiple className="sr-only" id="ticket-files" onChange={(e) => add(e.target.files)} disabled={disabled} />
      <label
        htmlFor="ticket-files"
        className={cn('btn btn-outline btn-sm cursor-pointer', (disabled || files.length >= TICKET_MAX_FILES) && 'pointer-events-none opacity-50')}
      >
        <Paperclip className="h-4 w-4" aria-hidden /> Attach
      </label>
      {files.map((f, i) => (
        <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
          {f.type === 'application/pdf' ? <FileText className="h-3.5 w-3.5" aria-hidden /> : <ImageIcon className="h-3.5 w-3.5" aria-hidden />}
          <span className="max-w-40 truncate">{f.name}</span>
          <button type="button" className="rounded-full p-0.5 hover:bg-slate-200" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      <span className="text-xs text-slate-400">Photos or PDF, up to {TICKET_MAX_FILES} files, 5 MB each</span>
    </div>
  )
}

function AttachmentLinks({ attachments }: { attachments: TicketAttachment[] }) {
  const toast = useToast()
  const [busy, setBusy] = useState<number | null>(null)
  if (attachments.length === 0) return null
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {attachments.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={busy === a.id}
          onClick={async () => {
            setBusy(a.id)
            try {
              await openTicketAttachment(a.url, a.fileName)
            } catch (e) {
              toast.error('Could not open the file', ticketError(e, 'Please try again.'))
            } finally {
              setBusy(null)
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-navy-800 ring-1 ring-slate-200 hover:bg-white"
        >
          {busy === a.id ? <Spinner className="h-3.5 w-3.5" /> : a.contentType === 'application/pdf' ? <FileText className="h-3.5 w-3.5" aria-hidden /> : <ImageIcon className="h-3.5 w-3.5" aria-hidden />}
          <span className="max-w-48 truncate">{a.fileName}</span>
          <span className="font-normal text-slate-400">{formatSize(a.sizeBytes)}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- Thread */

/** The conversation. Requesters see their own messages on the right; the support team sees its own on the right. */
export function TicketThread({ ticket }: { ticket: TicketDetail }) {
  return (
    <ol className="space-y-4" aria-label="Conversation">
      {ticket.messages.map((m) => {
        if (m.authorRole === 'system')
          return (
            <li key={m.id} className="flex justify-center">
              <p className={cn('rounded-full px-3 py-1 text-center text-xs', m.isInternal ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>
                {m.isInternal && <Lock className="mr-1 inline h-3 w-3" aria-label="Internal" />}
                {m.body} · {formatDateTime(m.createdAt)}
              </p>
            </li>
          )
        return (
          <li key={m.id} className={cn('flex', m.isMine ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[85%] rounded-2xl px-4 py-3 text-sm sm:max-w-[75%]',
                m.isInternal ? 'border border-dashed border-amber-300 bg-amber-50' : m.isMine ? 'bg-navy-900 text-white' : 'bg-white ring-1 ring-slate-200',
              )}
            >
              <p className={cn('mb-1 text-xs font-semibold', m.isMine && !m.isInternal ? 'text-gold-200' : 'text-slate-500')}>
                {m.isInternal && (
                  <span className="mr-1.5 inline-flex items-center gap-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 uppercase">
                    <Lock className="h-3 w-3" aria-hidden /> Internal note
                  </span>
                )}
                {m.authorName} · {formatDateTime(m.createdAt)}
              </p>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <AttachmentLinks attachments={m.attachments} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** Message box with attachments. `extra` renders more controls (status picker for agents) next to the send button. */
export function ReplyBox({
  onSend,
  placeholder = 'Write your reply…',
  label = 'Send reply',
  extra,
  tone = 'default',
}: {
  onSend: (message: string, files: File[]) => Promise<boolean>
  placeholder?: string
  label?: string
  extra?: React.ReactNode
  tone?: 'default' | 'internal'
}) {
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!message.trim()) return
    setBusy(true)
    try {
      if (await onSend(message.trim(), files)) {
        setMessage('')
        setFiles([])
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className={cn('card space-y-3 p-4', tone === 'internal' && 'border-amber-300 bg-amber-50/40')}>
      <label htmlFor="ticket-reply" className="sr-only">
        {label}
      </label>
      <textarea id="ticket-reply" className="input min-h-28" rows={4} maxLength={4000} placeholder={placeholder} value={message} onChange={(e) => setMessage(e.target.value)} disabled={busy} />
      <AttachmentPicker files={files} onChange={setFiles} disabled={busy} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {extra}
        <button type="submit" className="btn btn-primary" disabled={busy || !message.trim()}>
          {busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" aria-hidden />} {label}
        </button>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------- Requester: list */

export const REQUESTER_TABS = [
  { key: 'active', label: 'Active', statuses: 'open,inProgress,awaitingRequester' },
  { key: 'resolved', label: 'Resolved & closed', statuses: 'resolved,closed' },
  { key: 'all', label: 'All', statuses: undefined },
] as const

export function RequesterTicketList({ scope }: { scope: 'me' | 'seller' }) {
  const [tab, setTab] = useState<(typeof REQUESTER_TABS)[number]['key']>('active')
  const [page, setPage] = useState<PagedResult<TicketListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const base = ticketBase(scope)

  const load = useCallback(async () => {
    setError(null)
    try {
      const statuses = REQUESTER_TABS.find((t) => t.key === tab)?.statuses
      setPage(await ticketService(scope).list({ statuses, search: query, pageNumber, pageSize: 10 }))
    } catch (e) {
      setError(ticketError(e, 'Could not load your tickets.'))
    }
  }, [scope, tab, query, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist" aria-label="Ticket status">
          {REQUESTER_TABS.map((t) => (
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
            </button>
          ))}
        </div>
        <form
          className="relative sm:ml-auto sm:w-72"
          onSubmit={(e) => {
            e.preventDefault()
            setPageNumber(1)
            setQuery(search.trim() || undefined)
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Ticket or order number, subject" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tickets" />
        </form>
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading your tickets…" />}
      {page && page.items.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<LifeBuoy className="h-8 w-8" />}
            title="No tickets here"
            description="Questions you send to our support team will appear here."
            action={
              <Link to={`${base}/new`} className="btn btn-primary">
                Raise a ticket
              </Link>
            }
          />
        </div>
      )}
      {page && page.items.length > 0 && (
        <ul className="card divide-y divide-slate-100">
          {page.items.map((t) => (
            <li key={t.ticketNumber}>
              <Link to={`${base}/${t.ticketNumber}`} className="flex flex-wrap items-center gap-4 p-4 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900">{t.subject}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.ticketNumber} · {t.categoryLabel}
                    {(t.subOrderNumber ?? t.orderNumber) && ` · Order ${t.subOrderNumber ?? t.orderNumber}`} · Updated {formatDateTime(t.lastMessageAt)}
                  </p>
                </div>
                {t.lastReplyBy === 'agent' && t.status === 'awaitingRequester' && <span className="text-xs font-semibold text-violet-700">New reply</span>}
                <TicketStatusBadge status={t.status} />
                <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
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

/* ---------------------------------------------------------------- Requester: new ticket */

interface OrderChoice {
  value: string
  label: string
}

/** Raise a ticket. Buyers can link one of their recent orders, sellers one of their seller orders. */
export function NewTicketForm({ scope, presetOrder }: { scope: 'me' | 'seller'; presetOrder?: string }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [categories, setCategories] = useState<TicketCategory[] | null>(null)
  const [orders, setOrders] = useState<OrderChoice[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [category, setCategory] = useState(presetOrder ? 'order' : '')
  const [order, setOrder] = useState(presetOrder ?? '')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const [cats, choices] = await Promise.all([
        ticketService(scope).categories(),
        scope === 'me'
          ? myOrdersService
              .list({ pageSize: 20 })
              .then((p) => p.items.map((o) => ({ value: o.orderNumber, label: `${o.orderNumber} · ${o.firstItemName ?? 'Order'} · ${formatDate(o.placedAt)}` })))
              .catch(() => [] as OrderChoice[])
          : sellerOrdersService
              .list({ pageSize: 20 })
              .then((p) => p.items.map((o) => ({ value: o.subOrderNumber, label: `${o.subOrderNumber} · ${o.itemCount} item${o.itemCount === 1 ? '' : 's'} · ${formatDate(o.placedAt)}` })))
              .catch(() => [] as OrderChoice[]),
      ])
      setCategories(cats)
      setOrders(choices)
    } catch (e) {
      setLoadError(ticketError(e, 'Could not load the form.'))
    }
  }, [scope])

  useEffect(() => {
    void load()
  }, [load])

  // Keep a preset order number in the list even if it is older than the 20 recent orders.
  const orderChoices = useMemo(
    () => (presetOrder && !orders.some((o) => o.value === presetOrder) ? [{ value: presetOrder, label: presetOrder }, ...orders] : orders),
    [orders, presetOrder],
  )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!category) errs.category = 'Choose what your question is about.'
    if (subject.trim().length < 3) errs.subject = 'Enter a short subject.'
    if (message.trim().length < 5) errs.message = 'Describe the problem in a few words.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const ticket = await ticketService(scope).create({
        category,
        subject: subject.trim(),
        message: message.trim(),
        orderNumber: scope === 'me' ? order || undefined : undefined,
        subOrderNumber: scope === 'seller' ? order || undefined : undefined,
        files,
      })
      toast.success('Ticket raised', `${ticket.ticketNumber}: our team will reply within 24 hours.`)
      navigate(`${ticketBase(scope)}/${ticket.ticketNumber}`)
    } catch (err) {
      toast.error('Could not raise the ticket', ticketError(err, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (loadError) return <ErrorState message={loadError} onRetry={load} />
  if (!categories) return <PageLoader label="Loading…" />

  return (
    <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-8">
      <Field label="What is it about?" htmlFor="ticket-category" error={errors.category}>
        <select id="ticket-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-invalid={errors.category ? true : undefined}>
          <option value="">Choose a topic</option>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={scope === 'seller' ? 'Seller order (optional)' : 'Order (optional)'} htmlFor="ticket-order" hint="Link the order this is about so we can help faster.">
        <select id="ticket-order" className="input" value={order} onChange={(e) => setOrder(e.target.value)}>
          <option value="">Not about a specific order</option>
          {orderChoices.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Subject" htmlFor="ticket-subject" error={errors.subject}>
        <input id="ticket-subject" className="input" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Parcel not delivered yet" />
      </Field>
      <Field label="Describe the problem" htmlFor="ticket-message" error={errors.message}>
        <textarea
          id="ticket-message"
          className="input min-h-36"
          rows={6}
          maxLength={4000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us what happened and what you would like us to do. Attach photos if something arrived damaged."
        />
      </Field>
      <AttachmentPicker files={files} onChange={setFiles} disabled={busy} />
      <div className="flex justify-end gap-3">
        <Link to={ticketBase(scope)} className="btn btn-outline">
          Cancel
        </Link>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" aria-hidden />} Raise ticket
        </button>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------- Requester: detail */

export function RequesterTicketView({ scope, ticketNumber }: { scope: 'me' | 'seller'; ticketNumber: string }) {
  const toast = useToast()
  const [ticket, setTicket] = useState<TicketDetail | null>(null)
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null)
  const [closing, setClosing] = useState(false)
  const base = ticketBase(scope)

  const load = useCallback(async () => {
    setError(null)
    try {
      setTicket(await ticketService(scope).get(ticketNumber))
    } catch (e) {
      setError({ message: ticketError(e, 'Could not load the ticket.'), notFound: isApiError(e) && e.status === 404 })
    }
  }, [scope, ticketNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (error?.notFound)
    return (
      <EmptyState
        icon={<LifeBuoy className="h-8 w-8" />}
        title="Ticket not found"
        description="This ticket is not in your account."
        action={
          <Link to={base} className="btn btn-primary">
            My tickets
          </Link>
        }
      />
    )
  if (error) return <ErrorState message={error.message} onRetry={load} />
  if (!ticket) return <PageLoader label="Loading ticket…" />

  const orderLink = scope === 'me' ? (ticket.orderNumber ? `/orders/${ticket.orderNumber}` : null) : ticket.subOrderNumber ? `/seller/orders/${ticket.subOrderNumber}` : null

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-navy-900">{ticket.subject}</h2>
        <TicketThread ticket={ticket} />
        {ticket.actions.includes('reply') ? (
          <ReplyBox
            placeholder={ticket.status === 'resolved' ? 'Still need help? Reply and the ticket opens again.' : 'Add more details or reply to our team…'}
            onSend={async (message, files) => {
              try {
                setTicket(await ticketService(scope).reply(ticket.ticketNumber, message, files))
                toast.success('Reply sent')
                return true
              } catch (e) {
                toast.error('Reply not sent', ticketError(e, 'Please try again.'))
                return false
              }
            }}
          />
        ) : (
          <p className="card p-4 text-center text-sm text-slate-500">
            This ticket is closed.{' '}
            <Link to={`${base}/new`} className="font-semibold text-navy-700 hover:underline">
              Raise a new ticket
            </Link>{' '}
            if you still need help.
          </p>
        )}
      </div>
      <aside className="card h-fit space-y-3 p-5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Status</span>
          <TicketStatusBadge status={ticket.status} />
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Topic</span>
          <span className="font-semibold">{ticket.categoryLabel}</span>
        </div>
        {(ticket.subOrderNumber ?? ticket.orderNumber) && (
          <div className="flex justify-between">
            <span className="text-slate-500">Order</span>
            {orderLink ? (
              <Link to={orderLink} className="font-semibold text-navy-700 hover:underline">
                {ticket.subOrderNumber ?? ticket.orderNumber}
              </Link>
            ) : (
              <span className="font-semibold">{ticket.subOrderNumber ?? ticket.orderNumber}</span>
            )}
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-slate-500">Raised</span>
          <span>{formatDateTime(ticket.createdAt)}</span>
        </div>
        {ticket.resolvedAt && (
          <div className="flex justify-between">
            <span className="text-slate-500">Resolved</span>
            <span>{formatDateTime(ticket.resolvedAt)}</span>
          </div>
        )}
        {ticket.status === 'resolved' && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">Resolved tickets close automatically after 7 days without a reply.</p>}
        {ticket.actions.includes('close') && (
          <button
            type="button"
            className="btn btn-outline btn-sm w-full"
            disabled={closing}
            onClick={async () => {
              if (!window.confirm('Close this ticket? You will not be able to reply to it again.')) return
              setClosing(true)
              try {
                setTicket(await ticketService(scope).close(ticket.ticketNumber))
                toast.success('Ticket closed', 'Thanks for letting us know.')
              } catch (e) {
                toast.error('Not closed', ticketError(e, 'Please try again.'))
              } finally {
                setClosing(false)
              }
            }}
          >
            {closing && <Spinner className="h-4 w-4" />} My problem is solved, close ticket
          </button>
        )}
      </aside>
    </div>
  )
}

/** Small helper used by pages: the scope string for the API. */
export type RequesterScope = Extract<TicketScope, 'me' | 'seller'>
