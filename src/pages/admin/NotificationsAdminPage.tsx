import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell, Mail, MessageCircle, MessageSquare, Pencil, Search } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { formatDateTime, cn } from '@/lib/format'
import type { PagedResult } from '@/lib/apiClient'
import {
  notificationAdminService,
  type DeliveryLog,
  type DeliveryLogChannel,
  type DeliveryStatus,
  type NotificationAudience,
  type NotificationChannel,
  type NotificationTemplate,
} from '@/services/notificationService'

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const CHANNEL: Record<NotificationChannel, { label: string; icon: typeof Bell }> = {
  sms: { label: 'SMS', icon: MessageSquare },
  email: { label: 'Email', icon: Mail },
  inApp: { label: 'In-app', icon: Bell },
  whatsApp: { label: 'WhatsApp', icon: MessageCircle },
}

const LOG_TABS: Record<DeliveryLogChannel, string> = { sms: 'SMS log', email: 'Email log', whatsApp: 'WhatsApp log' }

const AUDIENCE: Record<NotificationAudience, string> = { buyer: 'Buyer', seller: 'Seller', admin: 'Admin' }

const STATUS_STYLE: Record<DeliveryStatus, string> = {
  sending: 'bg-amber-50 text-amber-700',
  sent: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  skipped: 'bg-slate-100 text-slate-600',
}

/** Admin > Notifications: message templates (SMS DLT ids, email, in-app and WhatsApp text) and the SMS / email / WhatsApp delivery logs. Needs content.manage. */
export default function NotificationsAdminPage() {
  const [tab, setTab] = useState<'templates' | DeliveryLogChannel>('templates')
  return (
    <>
      <AdminPageHeader
        title="Notifications"
        description="Every customer and seller message is sent from these templates. SMS text must match the DLT-approved template; paste its id here before go-live. WhatsApp uses the approved Meta template set in the API configuration."
        actions={
          <div className="flex flex-wrap gap-2">
            {(['templates', 'sms', 'email', 'whatsApp'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={cn('btn btn-sm rounded-full', tab === t ? 'btn-primary' : 'btn-outline')}>
                {t === 'templates' ? 'Templates' : LOG_TABS[t]}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'templates' ? <TemplatesPanel /> : <LogPanel key={tab} channel={tab} />}
    </>
  )
}

function TemplatesPanel() {
  const [templates, setTemplates] = useState<NotificationTemplate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [audience, setAudience] = useState<NotificationAudience | ''>('')
  const [channel, setChannel] = useState<NotificationChannel | ''>('')
  const [editing, setEditing] = useState<NotificationTemplate | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setTemplates(await notificationAdminService.templates())
    } catch (e) {
      setError(errorText(e, 'Could not load the templates.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = (templates ?? []).filter(
      (t) =>
        (!audience || t.audience === audience) &&
        (!channel || t.channel === channel) &&
        (!q || t.code.includes(q) || t.name.toLowerCase().includes(q) || t.body.toLowerCase().includes(q)),
    )
    const map = new Map<string, NotificationTemplate[]>()
    rows.forEach((t) => map.set(t.code, [...(map.get(t.code) ?? []), t]))
    return [...map.entries()]
  }, [templates, search, audience, channel])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!templates) return <PageLoader />

  return (
    <>
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search</span>
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Search code, name or text" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="input w-auto" value={audience} onChange={(e) => setAudience(e.target.value as NotificationAudience | '')} aria-label="Audience">
          <option value="">All audiences</option>
          <option value="buyer">Buyer</option>
          <option value="seller">Seller</option>
        </select>
        <select className="input w-auto" value={channel} onChange={(e) => setChannel(e.target.value as NotificationChannel | '')} aria-label="Channel">
          <option value="">All channels</option>
          <option value="sms">SMS</option>
          <option value="email">Email</option>
          <option value="inApp">In-app</option>
          <option value="whatsApp">WhatsApp</option>
        </select>
      </div>

      {!groups.length ? (
        <EmptyState icon={<Bell className="h-7 w-7" />} title="No templates match" description="Change the filters to see more templates." />
      ) : (
        <div className="space-y-4">
          {groups.map(([code, rows]) => (
            <section key={code} className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-sm font-bold text-navy-900">{code}</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{AUDIENCE[rows[0].audience]}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{rows[0].category}</span>
                {rows[0].isTransactional && (
                  <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[11px] font-semibold text-navy-700" title="Sent even when the user has switched this category off">
                    Essential
                  </span>
                )}
              </div>
              <ul className="mt-3 grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
                {rows.map((t) => {
                  const Icon = CHANNEL[t.channel].icon
                  return (
                    <li key={t.id} className={cn('rounded-xl border p-4', t.isActive ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-60')}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
                          <Icon className="h-3.5 w-3.5" aria-hidden /> {CHANNEL[t.channel].label}
                          {!t.isActive && <span className="text-red-600">· off</span>}
                        </p>
                        <button type="button" onClick={() => setEditing(t)} className="btn btn-ghost btn-sm" aria-label={`Edit ${t.name}`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                      {t.subject && <p className="mt-2 text-sm font-semibold text-navy-900">{t.subject}</p>}
                      <p className="mt-1 line-clamp-4 text-sm whitespace-pre-line text-slate-600">{t.body}</p>
                      {t.channel === 'sms' && (
                        <p className={cn('mt-2 text-[11px]', t.dltTemplateId ? 'text-slate-500' : 'text-amber-700')}>
                          DLT: {t.dltTemplateId ?? 'not set'}
                        </p>
                      )}
                      {t.channel === 'whatsApp' && <WhatsAppMapping template={t} className="mt-2 text-[11px]" />}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <TemplateEditor
          template={editing}
          onClose={() => setEditing(null)}
          onSaved={(t) => {
            setTemplates((list) => list?.map((x) => (x.id === t.id ? t : x)) ?? null)
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

/** The Meta template behind a WhatsApp row (from the API configuration), or a warning that it is not set up yet. */
function WhatsAppMapping({ template, className }: { template: NotificationTemplate; className?: string }) {
  const wa = template.whatsApp
  if (!wa) return <p className={cn('text-amber-700', className)}>Meta template: not configured, so not sent on WhatsApp</p>
  return (
    <p className={cn('text-slate-500', className)}>
      Meta: <span className="font-mono">{wa.name}</span> ({wa.language})
      {wa.bodyParameters.length > 0 && <> · variables {wa.bodyParameters.map((p, i) => `{{${i + 1}}}=${p}`).join(', ')}</>}
      {wa.buttonUrlParameter && <> · button {wa.buttonUrlParameter}</>}
    </p>
  )
}

function TemplateEditor({ template, onClose, onSaved }: { template: NotificationTemplate; onClose: () => void; onSaved: (t: NotificationTemplate) => void }) {
  const toast = useToast()
  const [subject, setSubject] = useState(template.subject ?? '')
  const [body, setBody] = useState(template.body)
  const [dlt, setDlt] = useState(template.dltTemplateId ?? '')
  const [active, setActive] = useState(template.isActive)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ subject?: string; body: string; missingPlaceholders: string[] } | null>(null)

  const isSms = template.channel === 'sms'
  const isWhatsApp = template.channel === 'whatsApp'
  const noSubject = isSms || isWhatsApp

  useEffect(() => {
    const timer = window.setTimeout(() => {
      notificationAdminService
        .preview({ subject: noSubject ? undefined : subject, body })
        .then(setPreview)
        .catch(() => setPreview(null))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [subject, body, noSubject])

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const saved = await notificationAdminService.updateTemplate(template.id, {
        subject: noSubject ? undefined : subject,
        body,
        dltTemplateId: isSms ? dlt || undefined : undefined,
        isActive: active,
        rowVersion: template.rowVersion,
      })
      toast.success('Template saved')
      onSaved(saved)
    } catch (e) {
      setError(errorText(e, 'Could not save the template.'))
    } finally {
      setSaving(false)
    }
  }

  const unknown = preview?.missingPlaceholders.filter((p) => !template.placeholders.includes(p) && p !== 'name' && p !== 'link') ?? []

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${template.name}`}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-outline">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={saving || !body.trim()} className="btn btn-primary">
            {saving ? <Spinner className="h-4 w-4" /> : 'Save'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          Code <span className="font-mono">{template.code}</span> · {CHANNEL[template.channel].label} · {AUDIENCE[template.audience]}. Placeholders available:{' '}
          {[...new Set([...template.placeholders, 'name', 'link'])].map((p) => (
            <code key={p} className="mr-1 rounded bg-slate-100 px-1">{`{{${p}}}`}</code>
          ))}
        </p>
        {!noSubject && (
          <Field label={template.channel === 'email' ? 'Email subject' : 'Title'} htmlFor="tpl-subject">
            <input id="tpl-subject" className="input" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
          </Field>
        )}
        <Field
          label={isWhatsApp ? 'Preview text' : 'Message'}
          htmlFor="tpl-body"
          hint={
            isSms
              ? `${body.length} characters (one SMS is 160; Unicode 70)`
              : isWhatsApp
                ? 'Shown here and in the WhatsApp log only. WhatsApp sends the approved Meta template below, filled with its variables.'
                : undefined
          }
        >
          <textarea id="tpl-body" className="input min-h-36 font-mono text-sm" value={body} maxLength={noSubject ? 1000 : 4000} onChange={(e) => setBody(e.target.value)} />
        </Field>
        {isSms && (
          <Field label="DLT template id" htmlFor="tpl-dlt" hint="From the DLT portal. Required by Indian SMS gateways in production.">
            <input id="tpl-dlt" className="input" value={dlt} maxLength={30} onChange={(e) => setDlt(e.target.value)} />
          </Field>
        )}
        {isWhatsApp && (
          <div className="rounded-xl border border-slate-200 p-3 text-xs">
            <p className="font-semibold text-slate-700">Meta template (API configuration)</p>
            <WhatsAppMapping template={template} className="mt-1" />
            <p className="mt-1 text-slate-500">
              Set in appsettings <code>WhatsApp:Meta:NotificationTemplates</code> under <code>{template.code}</code>: an approved Utility template name,
              language and the ordered body variables. Changing it needs no code change.
            </p>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4" /> Send this message
        </label>
        {unknown.length > 0 && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Not filled by this event (will be blank): {unknown.map((p) => `{{${p}}}`).join(', ')}
          </p>
        )}
        {preview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">Preview</p>
            {preview.subject && <p className="mt-2 font-semibold">{preview.subject}</p>}
            <p className="mt-1 text-sm whitespace-pre-line text-slate-700">{preview.body}</p>
          </div>
        )}
        {error && <p className="field-error">{error}</p>}
      </div>
    </Modal>
  )
}

function LogPanel({ channel }: { channel: DeliveryLogChannel }) {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<DeliveryStatus | ''>('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [data, setData] = useState<PagedResult<DeliveryLog> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await notificationAdminService.logs({ channel, status: status || undefined, search: query || undefined, pageNumber: page, pageSize: 25 }))
    } catch (e) {
      setError(errorText(e, 'Could not load the log.'))
    }
  }, [channel, status, query, page])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => setPage(1), [channel, status, query])

  return (
    <>
      <form
        className="card mb-5 flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          setQuery(search.trim())
        }}
      >
        <input className="input min-w-56 flex-1" placeholder={channel === 'email' ? 'Search masked email or subject' : channel === 'whatsApp' ? 'Search masked mobile, text or Meta template' : 'Search masked mobile or text'} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as DeliveryStatus | '')} aria-label="Status">
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="skipped">Skipped (preferences)</option>
          <option value="sending">Sending</option>
        </select>
        <button type="submit" className="btn btn-outline">
          Search
        </button>
      </form>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <PageLoader />
      ) : !data.items.length ? (
        <EmptyState icon={channel === 'email' ? <Mail className="h-7 w-7" /> : channel === 'whatsApp' ? <MessageCircle className="h-7 w-7" /> : <MessageSquare className="h-7 w-7" />} title="Nothing sent yet" description="Messages appear here as customers and sellers are notified." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Template</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3">{channel === 'email' ? 'Subject' : 'Text'}</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{l.templateCode}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{l.recipient}</td>
                  <td className="max-w-md px-4 py-3 whitespace-pre-line text-slate-700">
                    {channel === 'email' ? l.subject : l.body}
                    {l.metaTemplateName && <p className="mt-1 font-mono text-[11px] text-slate-500">Meta: {l.metaTemplateName}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold capitalize', STATUS_STYLE[l.status])}>{l.status}</span>
                    {l.error && <p className="mt-1 text-xs text-red-600">{l.error}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
              <span className="text-slate-500">
                Page {data.pageNumber} of {data.totalPages}
              </span>
              <div className="flex gap-2">
                <button type="button" className="btn btn-outline btn-sm" disabled={!data.hasPreviousPage} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!data.hasNextPage} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
