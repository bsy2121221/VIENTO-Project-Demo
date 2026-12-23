import { useState } from 'react'
import { useSeo } from '@/lib/seo'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, LifeBuoy, Mail, MapPin, MessageSquarePlus, Phone, Send } from 'lucide-react'
import { Breadcrumbs, Field, Spinner } from '@/components/ui'
import { useCustomerAuth } from '@/context/CustomerAuthContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { telHref, useSiteSettings } from '@/lib/siteSettings'
import { contactService } from '@/services/supportService'

/* ---------- Contact Us ---------- */
type ContactForm = { name: string; email: string; phone: string; subject: string; message: string; website: string }
type ContactErrors = Partial<Record<keyof ContactForm, string>>

/**
 * Contact us: the form goes to the VIENTO team (email to the admin inbox + the admins' notification bell).
 * Signed-in customers also get a shortcut to raise a tracked support ticket.
 */
export function ContactPage() {
  useSeo({ title: 'Contact us', description: 'Questions about a product, a bulk order or an existing order? Contact the Vientobazar team.' })
  const { user } = useCustomerAuth()
  const settings = useSiteSettings()
  const toast = useToast()
  const blank = (): ContactForm => ({
    name: user && user.isProfileComplete ? user.name : '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    subject: '',
    message: '',
    website: '',
  })
  const [form, setForm] = useState<ContactForm>(blank)
  const [errors, setErrors] = useState<ContactErrors>({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: ContactErrors = {}
    if (form.name.trim().length < 2) errs.name = 'Enter your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) errs.email = 'Enter a valid email address.'
    if (form.phone.trim() && form.phone.replace(/\D/g, '').length < 10) errs.phone = 'Enter a valid mobile number or leave it empty.'
    if (form.message.trim().length < 10) errs.message = 'Tell us a little more (at least 10 characters).'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const r = await contactService.send({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        subject: form.subject.trim() || undefined,
        message: form.message.trim(),
        website: form.website || undefined,
      })
      setSent(r.message)
      setForm(blank())
    } catch (err) {
      toast.error('Message not sent', isApiError(err) ? err.message : 'Please try again in a minute.')
    } finally {
      setBusy(false)
    }
  }

  const input = (k: keyof ContactForm) => ({
    id: `contact-${k}`,
    className: 'input',
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value })),
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `contact-${k}-error` : undefined,
  })

  const phone = settings.get('support.phone').trim()
  const email = settings.get('support.email').trim()
  const details = [
    { icon: MapPin, label: 'Address', value: settings.get('company.address').trim(), href: null },
    { icon: Phone, label: 'Phone', value: phone, href: phone ? telHref(phone) : null },
    { icon: Mail, label: 'Email', value: email, href: email ? `mailto:${email}` : null },
    { icon: Clock, label: 'Support hours', value: settings.get('support.hours').trim(), href: null },
  ].filter((d) => d.value)

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Contact Us' }]} />
      <div className="mt-6 mb-8">
        <h1 className="text-3xl font-extrabold">Contact us</h1>
        <p className="mt-1 text-slate-600">Questions about a product, a bulk order or an existing order? We are happy to help.</p>
      </div>
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {user && (
            // Signed-in customers can raise a tracked ticket (replies, SMS / email updates, attachments).
            <div className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-navy-900 text-gold-300">
                <LifeBuoy className="h-6 w-6" aria-hidden />
              </span>
              <div className="flex-1">
                <h2 className="text-lg font-extrabold">Need help with an order?</h2>
                <p className="text-sm text-slate-600">Raise a support ticket to track our replies in My tickets and attach photos if something arrived damaged.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/account/tickets/new" className="btn btn-primary btn-sm">
                  <MessageSquarePlus className="h-4 w-4" aria-hidden /> Raise a ticket
                </Link>
                <Link to="/account/tickets" className="btn btn-outline btn-sm">
                  My tickets
                </Link>
              </div>
            </div>
          )}

          {sent ? (
            <div className="card flex flex-col items-start gap-4 p-6 sm:p-8" role="status">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" aria-hidden />
              </span>
              <h2 className="text-xl font-extrabold">Message sent</h2>
              <p className="text-sm text-slate-600">{sent}</p>
              <button type="button" className="btn btn-outline" onClick={() => setSent(null)}>
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-8">
              {!user && (
                <p className="rounded-lg bg-navy-50 px-4 py-3 text-sm text-navy-800">
                  Have an order with us?{' '}
                  <Link to="/login" state={{ from: '/account/tickets/new' }} className="font-semibold underline">
                    Sign in
                  </Link>{' '}
                  to raise a support ticket and track our replies, or visit the{' '}
                  <Link to="/help" className="font-semibold underline">
                    help centre
                  </Link>
                  .
                </p>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Name" htmlFor="contact-name" error={errors.name}>
                  <input {...input('name')} autoComplete="name" />
                </Field>
                <Field label="Email address" htmlFor="contact-email" error={errors.email}>
                  <input {...input('email')} type="email" autoComplete="email" />
                </Field>
                <Field label="Mobile number (optional)" htmlFor="contact-phone" error={errors.phone}>
                  <input {...input('phone')} type="tel" autoComplete="tel" />
                </Field>
                <Field label="Subject (optional)" htmlFor="contact-subject">
                  <input {...input('subject')} maxLength={200} placeholder="e.g. Bulk order" />
                </Field>
              </div>
              <Field label="Message" htmlFor="contact-message" error={errors.message}>
                <textarea {...input('message')} rows={5} maxLength={4000} placeholder="How can we help?" />
              </Field>
              {/* Spam trap: hidden from people, filled in by bots. */}
              <div className="hidden" aria-hidden>
                <label htmlFor="contact-website">Website</label>
                <input id="contact-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" aria-hidden />} Send message
              </button>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          {details.map(({ icon: Icon, label, value, href }) => (
            <div key={label} className="card flex items-start gap-4 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-xs text-slate-500">{label}</p>
                {href ? (
                  <a href={href} className="mt-0.5 block text-sm font-semibold text-navy-900 hover:underline">
                    {value}
                  </a>
                ) : (
                  <p className="mt-0.5 text-sm font-semibold text-navy-900">{value}</p>
                )}
              </div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  )
}
