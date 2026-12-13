import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { Spinner } from '@/components/ui'
import { cn } from '@/lib/format'
import { hasRole, useSession } from '@/lib/tokenStore'
import { notificationService, type AppNotification } from '@/services/notificationService'

/** Poll interval for the badge. The unread-count call is cheap; the list is fetched only when the panel opens. */
const POLL_MS = 60_000

/** "5 min ago", "2 h ago", "3 Dec". */
export function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/**
 * The bell in the header: unread badge, a dropdown with the latest notifications, and a link to the full page.
 * Renders nothing for signed-out visitors. Admins see new tickets and Contact us messages here. `allLink` defaults to the
 * customer or seller notifications page.
 */
export default function NotificationBell({ allLink, light = false }: { allLink?: string; light?: boolean }) {
  const { user: sessionUser } = useSession()
  const user = sessionUser && hasRole(sessionUser, 'Customer', 'Seller', 'Admin', 'SuperAdmin') ? sessionUser : null
  const fullPage =
    allLink ??
    (user && hasRole(user, 'Admin', 'SuperAdmin') ? '/admin/inbox' : user && hasRole(user, 'Seller') ? '/seller/notifications' : '/account/notifications')
  const navigate = useNavigate()
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<AppNotification[] | null>(null)
  const [loading, setLoading] = useState(false)
  const latestId = useRef<number | undefined>(undefined)
  const box = useRef<HTMLDivElement>(null)

  const refreshCount = useCallback(async () => {
    try {
      const r = await notificationService.unreadCount()
      setUnread(r.unreadCount)
      if (r.latestId !== latestId.current) {
        latestId.current = r.latestId
        setItems(null) // something new: reload the list next time it opens
      }
    } catch {
      /* the badge is best effort */
    }
  }, [])

  useEffect(() => {
    if (!user) return
    void refreshCount()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshCount()
    }, POLL_MS)
    const onFocus = () => void refreshCount()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [user, refreshCount])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open || items) return
    setLoading(true)
    notificationService
      .list({ pageSize: 8 })
      .then((r) => {
        setItems(r.items)
        setUnread(r.unreadCount)
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [open, items])

  if (!user) return null

  const openItem = async (n: AppNotification) => {
    setOpen(false)
    if (!n.isRead) {
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) ?? null)
      try {
        const r = await notificationService.markRead(n.id)
        setUnread(r.unreadCount)
      } catch {
        /* ignore */
      }
    }
    if (n.link) navigate(n.link)
  }

  const readAll = async () => {
    try {
      const r = await notificationService.markAllRead()
      setUnread(r.unreadCount)
      setItems((list) => list?.map((x) => ({ ...x, isRead: true })) ?? null)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('relative rounded-full p-2 transition', light ? 'text-white hover:bg-white/10' : 'text-navy-900 hover:bg-navy-50')}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white text-left text-navy-900 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:text-navy-900">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading && !items ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : !items?.length ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">You are all caught up.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={cn('flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50', !n.isRead && 'bg-gold-50/60')}
                    >
                      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.isRead ? 'bg-transparent' : 'bg-red-600')} aria-hidden />
                      <span className="min-w-0">
                        <span className={cn('block text-sm', n.isRead ? 'font-medium' : 'font-bold')}>{n.title}</span>
                        <span className="mt-0.5 line-clamp-2 block text-xs text-slate-600">{n.body}</span>
                        <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link to={fullPage} onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-3 text-center text-sm font-semibold text-navy-700 hover:bg-slate-50">
            See all notifications
          </Link>
        </div>
      )}
    </div>
  )
}
