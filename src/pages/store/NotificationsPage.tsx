import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, Mail, MessageCircle, MessageSquare, Settings2 } from 'lucide-react'
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/ui'
import { timeAgo } from '@/components/notifications/NotificationBell'
import { useToast } from '@/context/ToastContext'
import { cn } from '@/lib/format'
import { hasRole, useSession } from '@/lib/tokenStore'
import {
  notificationService,
  type AppNotification,
  type NotificationCategory,
  type NotificationList,
  type NotificationPreference,
} from '@/services/notificationService'

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const FILTERS: Array<{ id: 'all' | 'unread' | NotificationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'orders', label: 'Orders' },
  { id: 'returns', label: 'Returns & refunds' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'support', label: 'Support' },
  { id: 'account', label: 'Account' },
]

/** Full notifications page with filters and the SMS / email / WhatsApp preferences. Used by customers and sellers. */
export default function NotificationsPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useSession()
  const [tab, setTab] = useState<'inbox' | 'settings'>('inbox')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [list, setList] = useState<NotificationList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const load = useCallback(
    async (page = 1) => {
      setError(null)
      try {
        const r = await notificationService.list({
          pageNumber: page,
          pageSize: 20,
          unreadOnly: filter === 'unread' || undefined,
          category: filter !== 'all' && filter !== 'unread' ? filter : undefined,
        })
        setList((prev) => (page > 1 && prev ? { ...r, items: [...prev.items, ...r.items] } : r))
      } catch (e) {
        setError(errorText(e, 'Could not load your notifications.'))
      }
    },
    [filter],
  )

  useEffect(() => {
    setList(null)
    void load(1)
  }, [load])

  const open = async (n: AppNotification) => {
    if (!n.isRead) {
      setList((l) => (l ? { ...l, unreadCount: Math.max(0, l.unreadCount - 1), items: l.items.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) } : l))
      notificationService.markRead(n.id).catch(() => undefined)
    }
    if (n.link) navigate(n.link)
  }

  const readAll = async () => {
    try {
      await notificationService.markAllRead()
      setList((l) => (l ? { ...l, unreadCount: 0, items: l.items.map((x) => ({ ...x, isRead: true })) } : l))
      toast.success('All notifications marked as read')
    } catch (e) {
      toast.error('Could not mark them as read', errorText(e, ''))
    }
  }

  const more = async () => {
    if (!list) return
    setLoadingMore(true)
    await load(list.pageNumber + 1)
    setLoadingMore(false)
  }

  const isSeller = hasRole(user, 'Seller')
  const isAdmin = hasRole(user, 'Admin', 'SuperAdmin')

  return (
    <div className={isAdmin ? '' : 'container-page py-10 sm:py-12'}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Notifications</h1>
          <p className="mt-1 text-slate-600">
            {isAdmin
              ? 'New support tickets and Contact us messages. Each one is also emailed to the admin inbox.'
              : isSeller
                ? 'Orders, returns, reviews and account updates for your store.'
                : 'Updates about your orders, returns, reviews and support tickets.'}
          </p>
        </div>
        {!isAdmin && (
        <div className="flex gap-2" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'inbox'} onClick={() => setTab('inbox')} className={cn('btn btn-sm rounded-full', tab === 'inbox' ? 'btn-primary' : 'btn-outline')}>
            <Bell className="h-4 w-4" aria-hidden /> Inbox
          </button>
          <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')} className={cn('btn btn-sm rounded-full', tab === 'settings' ? 'btn-primary' : 'btn-outline')}>
            <Settings2 className="h-4 w-4" aria-hidden /> Preferences
          </button>
        </div>
        )}
      </div>

      {tab === 'settings' ? (
        <PreferencesPanel />
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" aria-label="Filter">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={cn('rounded-full border px-3.5 py-1.5 text-xs font-semibold transition', filter === f.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-navy-900 hover:border-navy-900')}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {!!list?.unreadCount && (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-900">
                <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read ({list.unreadCount})
              </button>
            )}
          </div>

          <div className="mt-6">
            {error ? (
              <ErrorState message={error} onRetry={() => load(1)} />
            ) : !list ? (
              <PageLoader />
            ) : !list.items.length ? (
              <EmptyState icon={<Bell className="h-7 w-7" />} title="No notifications" description="Updates about your orders and account will show up here." />
            ) : (
              <>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {list.items.map((n) => (
                    <li key={n.id}>
                      <button type="button" onClick={() => open(n)} className={cn('flex w-full gap-4 px-5 py-4 text-left transition hover:bg-slate-50', !n.isRead && 'bg-gold-50/60')}>
                        <span className={cn('mt-2 h-2.5 w-2.5 shrink-0 rounded-full', n.isRead ? 'bg-slate-200' : 'bg-red-600')} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className={cn('block', n.isRead ? 'font-medium' : 'font-bold')}>{n.title}</span>
                          <span className="mt-0.5 block text-sm text-slate-600">{n.body}</span>
                        </span>
                        <span className="shrink-0 text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {list.hasNextPage && (
                  <div className="mt-6 text-center">
                    <button type="button" onClick={more} disabled={loadingMore} className="btn btn-outline rounded-full">
                      {loadingMore ? <Spinner className="h-4 w-4" /> : 'Show more'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function PreferencesPanel() {
  const toast = useToast()
  const [prefs, setPrefs] = useState<NotificationPreference[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPrefs(await notificationService.preferences())
    } catch (e) {
      setError(errorText(e, 'Could not load your preferences.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const toggle = (category: NotificationCategory, channel: 'sms' | 'email' | 'whatsApp') =>
    setPrefs((p) => p?.map((x) => (x.category === category ? { ...x, [channel]: !x[channel] } : x)) ?? null)

  const save = async () => {
    if (!prefs) return
    setSaving(true)
    try {
      setPrefs(await notificationService.savePreferences(prefs.map((p) => ({ category: p.category, sms: p.sms, email: p.email, whatsApp: p.whatsApp }))))
      toast.success('Preferences saved')
    } catch (e) {
      toast.error('Could not save', errorText(e, ''))
    } finally {
      setSaving(false)
    }
  }

  if (error) return <div className="mt-8"><ErrorState message={error} onRetry={load} /></div>
  if (!prefs) return <PageLoader />

  return (
    <div className="mt-8 max-w-3xl">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-3">Category</th>
              <th className="px-3 py-3 text-center"><MessageSquare className="mx-auto h-4 w-4" aria-hidden /><span className="sr-only">SMS</span><span aria-hidden>SMS</span></th>
              <th className="px-3 py-3 text-center"><Mail className="mx-auto h-4 w-4" aria-hidden /><span className="sr-only">Email</span><span aria-hidden>Email</span></th>
              <th className="px-3 py-3 text-center"><MessageCircle className="mx-auto h-4 w-4" aria-hidden /><span className="sr-only">WhatsApp</span><span aria-hidden>WhatsApp</span></th>
              <th className="px-3 py-3 text-center"><Bell className="mx-auto h-4 w-4" aria-hidden /><span className="sr-only">In-app</span><span aria-hidden>In-app</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {prefs.map((p) => (
              <tr key={p.category}>
                <td className="px-5 py-4">
                  <p className="font-semibold text-navy-900">{p.label}</p>
                  <p className="text-xs text-slate-500">{p.description}</p>
                </td>
                <td className="px-3 py-4 text-center">
                  <input type="checkbox" className="h-4 w-4" checked={p.sms} onChange={() => toggle(p.category, 'sms')} aria-label={`${p.label} by SMS`} />
                </td>
                <td className="px-3 py-4 text-center">
                  <input type="checkbox" className="h-4 w-4" checked={p.email} onChange={() => toggle(p.category, 'email')} aria-label={`${p.label} by email`} />
                </td>
                <td className="px-3 py-4 text-center">
                  <input type="checkbox" className="h-4 w-4" checked={p.whatsApp} onChange={() => toggle(p.category, 'whatsApp')} aria-label={`${p.label} on WhatsApp`} />
                </td>
                <td className="px-3 py-4 text-center">
                  <input type="checkbox" className="h-4 w-4" checked disabled aria-label={`${p.label} in the app (always on)`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Essential messages (order confirmation, cancellations, refunds and seller account decisions) are always sent so you never miss something important.
      </p>
      <button type="button" onClick={save} disabled={saving} className="btn btn-primary mt-5 rounded-full">
        {saving ? <Spinner className="h-4 w-4" /> : 'Save preferences'}
      </button>
    </div>
  )
}
