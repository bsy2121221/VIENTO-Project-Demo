import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Mail, Phone, RotateCcw, Search } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDateTime } from '@/lib/format'
import { adminContactService, type ContactMessage, type ContactMessageStatus } from '@/services/supportService'

const TABS: Array<{ key: ContactMessageStatus | 'all'; label: string }> = [
  { key: 'new', label: 'New' },
  { key: 'handled', label: 'Handled' },
  { key: 'all', label: 'All' },
]

/** Messages from the storefront Contact us form. Each one was also emailed to the admin inbox (Settings > support.adminInboxEmail). */
export default function ContactMessagesAdminPage() {
  const toast = useToast()
  const [tab, setTab] = useState<ContactMessageStatus | 'all'>('new')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [page, setPage] = useState<PagedResult<ContactMessage> | null>(null)
  const [newCount, setNewCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const r = await adminContactService.list({ status: tab === 'all' ? undefined : tab, search: query || undefined, pageNumber, pageSize: 20 })
      setPage(r.page)
      setNewCount(r.newCount)
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Could not load the messages.')
    }
  }, [tab, query, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const setStatus = async (m: ContactMessage, status: ContactMessageStatus) => {
    setBusyId(m.id)
    try {
      await adminContactService.setStatus(m.id, status)
      toast.success(status === 'handled' ? 'Marked as handled' : 'Moved back to new')
      await load()
    } catch (e) {
      toast.error('Could not update', isApiError(e) ? e.message : 'Please try again.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <AdminPageHeader title="Contact messages" description="Sent from the Contact us page. Reply by email, then mark the message as handled." />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-2" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key)
                setPageNumber(1)
              }}
              className={cn('btn btn-sm rounded-full', tab === t.key ? 'btn-primary' : 'btn-outline')}
            >
              {t.label}
              {t.key === 'new' && newCount > 0 && <span className="ml-1 rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-navy-950">{newCount}</span>}
            </button>
          ))}
        </div>
        <form
          className="relative ml-auto w-full max-w-xs"
          onSubmit={(e) => {
            e.preventDefault()
            setPageNumber(1)
            setQuery(search.trim())
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Name, email, phone or subject" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search messages" />
        </form>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader label="Loading messages…" />
      ) : page.items.length === 0 ? (
        <EmptyState icon={<Mail className="h-7 w-7" />} title="No messages" description={tab === 'new' ? 'You are all caught up.' : 'Nothing here yet.'} />
      ) : (
        <div className="space-y-4">
          {page.items.map((m) => (
            <article key={m.id} className={cn('card p-5', m.status === 'new' && 'border-l-4 border-l-gold-400')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-navy-900">{m.subject}</h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {m.name} · {formatDateTime(m.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + m.subject)}`} className="btn btn-outline btn-sm">
                    <Mail className="h-4 w-4" aria-hidden /> {m.email}
                  </a>
                  {m.phone && (
                    <a href={`tel:${m.phone}`} className="btn btn-outline btn-sm">
                      <Phone className="h-4 w-4" aria-hidden /> {m.phone}
                    </a>
                  )}
                  {m.status === 'new' ? (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void setStatus(m, 'handled')} disabled={busyId === m.id}>
                      {busyId === m.id ? <Spinner className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" aria-hidden />} Mark handled
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setStatus(m, 'new')} disabled={busyId === m.id}>
                      {busyId === m.id ? <Spinner className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" aria-hidden />} Move to new
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm whitespace-pre-line text-slate-700">{m.message}</p>
              {m.handledAt && <p className="mt-3 text-xs text-slate-400">Handled {formatDateTime(m.handledAt)}</p>}
            </article>
          ))}
          {page.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button type="button" className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((p) => p - 1)}>
                Previous
              </button>
              <span className="text-sm text-slate-500">
                Page {page.pageNumber} of {page.totalPages}
              </span>
              <button type="button" className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setPageNumber((p) => p + 1)}>
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
