import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  FileText,
  Landmark,
  MapPin,
  ScrollText,
  Send,
  Smartphone,
  Store,
  Trash2,
  Upload,
  UserRound,
  XCircle,
} from 'lucide-react'
import { ErrorState, Field, PageLoader, Spinner } from '@/components/ui'
import { CategoryIcon, tint } from '@/components/marketplace'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import { hasRole, useSession } from '@/lib/tokenStore'
import { isApiError } from '@/lib/apiError'
import { cn, formatDate, formatDateTime, slugify } from '@/lib/format'
import { profileService, type IndianState } from '@/services/profileService'
import {
  BUSINESS_TYPES,
  DOCUMENT_TYPES,
  SELLER_STATUS_TEXT,
  openBlob,
  sellerOnboardingService as api,
  type BankAccountType,
  type BusinessType,
  type OnboardingStep,
  type SellerAddress,
  type SellerAddressInput,
  type SellerApplication,
  type SellerDocumentType,
  type SellerStatus,
} from '@/services/sellerOnboardingService'

/* ======================================================================
   /seller/onboarding: 8 resumable steps, then submit for review
   ====================================================================== */

const STEP_ICONS: Record<OnboardingStep, typeof Store> = {
  mobileVerified: Smartphone,
  personalDetails: UserRound,
  businessDetails: Building2,
  pickupAddress: MapPin,
  bankAccount: Landmark,
  storeProfile: Store,
  documents: FileText,
  agreement: ScrollText,
}

const message = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

/** Only users with a seller account get in; others are sent to the /sell sign-up. */
export function RequireSeller({ children }: { children: ReactNode }) {
  const session = useSession()
  if (session.status === 'loading') return <PageLoader label="Checking your session…" />
  if (!hasRole(session.user, 'Seller')) return <Navigate to="/sell#apply" replace />
  return <>{children}</>
}

export default function SellerOnboardingPage() {
  const [app, setApp] = useState<SellerApplication | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<OnboardingStep>('personalDetails')

  const load = useCallback(async () => {
    setError(null)
    try {
      const a = await api.get()
      setApp(a)
      setActive(a.steps.find((s) => !s.isComplete)?.step ?? 'personalDetails')
    } catch (e) {
      setError(message(e, 'Could not load your application.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** After a save: show the new state and move to the next unfinished step. */
  const onSaved = (next: SellerApplication) => {
    setApp(next)
    const order = next.steps.map((s) => s.step)
    const after = order.slice(order.indexOf(active) + 1).concat(order)
    const pending = after.find((s) => !next.steps.find((x) => x.step === s)?.isComplete)
    if (pending) setActive(pending)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!app) return <PageLoader label="Loading your application…" />

  const percent = Math.round((app.completedSteps / app.totalSteps) * 100)

  return (
    <div className="container-page py-8 lg:py-10">
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-fuchsia-700 uppercase">Seller application</p>
            <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{app.store.storeName ?? 'Set up your store'}</h1>
            <p className="mt-1 text-sm text-slate-500">
              Seller ID <span className="font-mono font-semibold text-navy-900">{app.sellerCode}</span> · Started {formatDate(app.createdAt)}
            </p>
          </div>
          <StatusPill status={app.status} />
        </div>
        <div className="mt-5">
          <div className="flex justify-between text-xs font-semibold text-slate-500">
            <span>
              {app.completedSteps} of {app.totalSteps} steps complete
            </span>
            <span>{percent}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="bg-rainbow h-full rounded-full transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <StatusBanner app={app} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
        <nav aria-label="Onboarding steps" className="card h-fit p-2">
          <ol>
            {app.steps.map((s, i) => {
              const Icon = STEP_ICONS[s.step]
              const clickable = s.step !== 'mobileVerified'
              return (
                <li key={s.step}>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => setActive(s.step)}
                    aria-current={active === s.step ? 'step' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition',
                      active === s.step ? 'bg-navy-900 text-white' : 'text-slate-700 hover:bg-slate-50',
                      !clickable && 'cursor-default hover:bg-transparent',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="flex-1 font-semibold">
                      {i + 1}. {s.title}
                    </span>
                    {s.isComplete ? (
                      <CheckCircle2 className={cn('h-4 w-4', active === s.step ? 'text-emerald-300' : 'text-emerald-600')} aria-label="Complete" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-300" aria-label="Not complete" />
                    )}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <div className="space-y-6">
          <section className="card p-6 sm:p-8" aria-labelledby="step-heading">
            <fieldset disabled={!app.canEdit} className="min-w-0">
              {active === 'personalDetails' && <PersonalStep app={app} onSaved={onSaved} />}
              {active === 'businessDetails' && <BusinessStep app={app} onSaved={onSaved} />}
              {active === 'pickupAddress' && <AddressStep app={app} onSaved={onSaved} />}
              {active === 'bankAccount' && <BankStep app={app} onSaved={onSaved} />}
              {active === 'storeProfile' && <StoreStep app={app} onSaved={onSaved} />}
              {active === 'agreement' && <AgreementStep app={app} onSaved={onSaved} />}
              {active === 'mobileVerified' && <StepHeading title="Mobile verified" text={`Your mobile ${app.personal.mobile} is verified.`} />}
            </fieldset>
            {/* Outside the fieldset so documents can still be viewed after submission. */}
            {active === 'documents' && <DocumentsStep app={app} onSaved={onSaved} />}
          </section>

          {(app.status === 'draft' || app.status === 'actionRequired') && <SubmitCard app={app} onSaved={setApp} />}

          {app.history.length > 0 && <HistoryCard app={app} />}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------- status */

const STATUS_STYLE: Record<SellerStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  submitted: 'bg-sky-50 text-sky-700 ring-sky-200',
  underReview: 'bg-sky-50 text-sky-700 ring-sky-200',
  actionRequired: 'bg-amber-50 text-amber-800 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
  suspended: 'bg-red-50 text-red-700 ring-red-200',
}

export function StatusPill({ status }: { status: SellerStatus }) {
  return <span className={cn('inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ring-1', STATUS_STYLE[status])}>{SELLER_STATUS_TEXT[status]}</span>
}

function StatusBanner({ app }: { app: SellerApplication }) {
  const box = (cls: string, Icon: typeof Clock, title: string, body: ReactNode) => (
    <div className={cn('mt-4 flex gap-3 rounded-xl p-4 ring-1', cls)} role="status">
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div>
        <p className="font-bold">{title}</p>
        <div className="mt-0.5 text-sm">{body}</div>
      </div>
    </div>
  )
  switch (app.status) {
    case 'submitted':
    case 'underReview':
      return box('bg-sky-50 text-sky-800 ring-sky-200', Clock, app.status === 'submitted' ? 'Application submitted' : 'Under review', `Submitted on ${formatDateTime(app.submittedAt!)}. We usually review applications within 2 working days and will SMS you the result. Details are locked while we review.`)
    case 'actionRequired':
      return box('bg-amber-50 text-amber-900 ring-amber-200', AlertTriangle, 'Changes needed', <>
        <p>{app.reviewNote}</p>
        <p className="mt-1">Update the details below, then submit again.</p>
      </>)
    case 'approved':
      return box('bg-emerald-50 text-emerald-800 ring-emerald-200', BadgeCheck, 'Your seller account is approved', `Approved on ${formatDate(app.approvedAt!)}. Product listing opens in the seller panel.`)
    case 'rejected':
      return box('bg-red-50 text-red-800 ring-red-200', XCircle, 'Application not approved', app.reviewNote ?? 'Please contact seller support.')
    case 'suspended':
      return box('bg-red-50 text-red-800 ring-red-200', Ban, 'Seller account suspended', app.reviewNote ?? 'Please contact seller support.')
    default:
      return null
  }
}

function SubmitCard({ app, onSaved }: { app: SellerApplication; onSaved: (a: SellerApplication) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const missing = app.steps.filter((s) => !s.isComplete).map((s) => s.title)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      onSaved(await api.submit())
      toast.success('Application submitted', 'We will review it and SMS you the result.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setError(message(e, 'Could not submit.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card p-6">
      <h2 className="text-lg font-extrabold">{app.status === 'actionRequired' ? 'Submit again' : 'Submit for review'}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {app.canSubmit ? 'Everything is filled in. Our team checks your details and documents before you can start selling.' : `Still to do: ${missing.join(', ')}.`}
      </p>
      {error && <ErrorBox message={error} />}
      <button type="button" className="bg-rainbow btn btn-lg mt-4 rounded-full font-bold text-white" disabled={!app.canSubmit || busy} onClick={() => void submit()}>
        {busy ? <Spinner className="h-5 w-5" /> : <Send className="h-5 w-5" aria-hidden />} Submit application
      </button>
    </div>
  )
}

function HistoryCard({ app }: { app: SellerApplication }) {
  return (
    <div className="card p-6">
      <h2 className="text-lg font-extrabold">Activity</h2>
      <ol className="mt-3 space-y-3">
        {app.history.map((h, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-fuchsia-500" aria-hidden />
            <div>
              <p className="font-semibold text-navy-900">
                {SELLER_STATUS_TEXT[h.toStatus]} <span className="font-normal text-slate-500">· {h.by} · {formatDateTime(h.at)}</span>
              </p>
              {h.reason && <p className="text-slate-600">{h.reason}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ---------------------------------------------------------------------- shared bits */

interface StepProps {
  app: SellerApplication
  onSaved: (a: SellerApplication) => void
}

function StepHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-6">
      <h2 id="step-heading" className="text-xl font-extrabold">
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{text}</p>
    </div>
  )
}

function ErrorBox({ message: text }: { message: string }) {
  return (
    <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
      {text}
    </p>
  )
}

/** Runs a save, shows the API error message inline, and a toast on success. */
function useSave(onSaved: (a: SellerApplication) => void, successTitle: string) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (work: () => Promise<SellerApplication>) => {
    setBusy(true)
    setError(null)
    try {
      const next = await work()
      toast.success(successTitle)
      onSaved(next)
      return true
    } catch (e) {
      setError(message(e, 'Could not save. Please try again.'))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

function SaveButton({ busy, label = 'Save and continue' }: { busy: boolean; label?: string }) {
  return (
    <button type="submit" className="btn btn-primary btn-lg mt-6" disabled={busy}>
      {busy && <Spinner className="h-5 w-5" />} {label}
    </button>
  )
}

const input = (value: string, set: (v: string) => void, id: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
  <input id={id} className="input" value={value} onChange={(e) => set(e.target.value)} {...extra} />
)

/* ---------------------------------------------------------------------- 2. personal */

function PersonalStep({ app, onSaved }: StepProps) {
  const [v, setV] = useState({ firstName: app.personal.firstName ?? '', lastName: app.personal.lastName ?? '', email: app.personal.email ?? '' })
  const { busy, error, setError, run } = useSave(onSaved, 'Personal details saved')
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: value }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!v.firstName.trim()) return setError('Enter your first name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) return setError('Enter a valid email address.')
    void run(() => api.savePersonal(v))
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepHeading title="Personal details" text="The owner or main contact for this seller account. We send approval and payout emails here." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First name" htmlFor="p-first">
          {input(v.firstName, set('firstName'), 'p-first', { autoComplete: 'given-name' })}
        </Field>
        <Field label="Last name (optional)" htmlFor="p-last">
          {input(v.lastName, set('lastName'), 'p-last', { autoComplete: 'family-name' })}
        </Field>
        <Field label="Email" htmlFor="p-email">
          {input(v.email, set('email'), 'p-email', { type: 'email', autoComplete: 'email' })}
        </Field>
        <Field label="Mobile (verified)" htmlFor="p-mobile" hint="Your login number. It cannot be changed here.">
          <input id="p-mobile" className="input bg-slate-50" value={`+91 ${app.personal.mobile}`} readOnly disabled />
        </Field>
      </div>
      {error && <ErrorBox message={error} />}
      <SaveButton busy={busy} />
    </form>
  )
}

/* ---------------------------------------------------------------------- 3. business */

function BusinessStep({ app, onSaved }: StepProps) {
  const b = app.business
  const [hasGst, setHasGst] = useState(b ? !!b.gstin || !b.enrolmentId : true)
  const [v, setV] = useState({
    businessType: (b?.businessType ?? 'proprietorship') as BusinessType,
    legalName: b?.legalName ?? '',
    gstin: b?.gstin ?? '',
    pan: b?.pan ?? '',
    enrolmentId: b?.enrolmentId ?? '',
  })
  const { busy, error, setError, run } = useSave(onSaved, 'Business details saved')
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: k === 'legalName' ? value : value.toUpperCase() }))

  // The PAN is characters 3-12 of the GSTIN: fill it in for the seller.
  const onGstin = (value: string) => {
    const g = value.toUpperCase().replace(/\s/g, '')
    setV((x) => ({ ...x, gstin: g, pan: g.length >= 12 && !x.pan ? g.slice(2, 12) : x.pan }))
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (v.legalName.trim().length < 2) return setError('Enter the legal name of the business.')
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(v.pan.trim())) return setError('Enter a valid 10-character PAN, e.g. ABCDE1234F.')
    if (hasGst && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v.gstin.trim())) return setError('Enter a valid 15-character GSTIN.')
    if (!hasGst && v.enrolmentId.trim().length < 6) return setError('Enter your GST enrolment ID.')
    void run(() =>
      api.saveBusiness({
        businessType: v.businessType,
        legalName: v.legalName,
        pan: v.pan,
        gstin: hasGst ? v.gstin : undefined,
        enrolmentId: hasGst ? undefined : v.enrolmentId,
      }),
    )
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepHeading title="Business details" text="As registered with the tax department. The GSTIN and PAN are verified by our team." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Business type" htmlFor="b-type">
          <select id="b-type" className="input" value={v.businessType} onChange={(e) => setV((x) => ({ ...x, businessType: e.target.value as BusinessType }))}>
            {BUSINESS_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Legal name" htmlFor="b-legal" hint="Exactly as on your PAN / GST certificate.">
          {input(v.legalName, set('legalName'), 'b-legal', { autoComplete: 'organization' })}
        </Field>
      </div>

      <fieldset className="mt-6">
        <legend className="label">GST registration</legend>
        <div className="mt-1 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="gst" checked={hasGst} onChange={() => setHasGst(true)} className="accent-navy-900" /> I have a GSTIN
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="gst" checked={!hasGst} onChange={() => setHasGst(false)} className="accent-navy-900" /> Not registered for GST (enrolment ID)
          </label>
        </div>
      </fieldset>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {hasGst ? (
          <Field label="GSTIN" htmlFor="b-gstin" hint="15 characters, e.g. 08ABCDE1234F1Z0">
            <input id="b-gstin" className="input font-mono uppercase" maxLength={15} value={v.gstin} onChange={(e) => onGstin(e.target.value)} />
          </Field>
        ) : (
          <Field label="GST enrolment ID" htmlFor="b-enrol">
            <input id="b-enrol" className="input font-mono uppercase" maxLength={20} value={v.enrolmentId} onChange={(e) => set('enrolmentId')(e.target.value)} />
          </Field>
        )}
        <Field label="PAN" htmlFor="b-pan" hint={hasGst ? 'Must match characters 3 to 12 of the GSTIN.' : 'PAN of the business or owner.'}>
          <input id="b-pan" className="input font-mono uppercase" maxLength={10} value={v.pan} onChange={(e) => set('pan')(e.target.value)} />
        </Field>
      </div>
      {error && <ErrorBox message={error} />}
      <SaveButton busy={busy} />
    </form>
  )
}

/* ---------------------------------------------------------------------- 4. addresses */

const toInput = (a?: SellerAddress): SellerAddressInput => ({
  contactName: a?.contactName ?? '',
  contactMobile: a?.contactMobile ?? '',
  line1: a?.line1 ?? '',
  line2: a?.line2 ?? '',
  landmark: a?.landmark ?? '',
  city: a?.city ?? '',
  stateId: a?.stateId ?? 0,
  pincode: a?.pincode ?? '',
})

const addressError = (a: SellerAddressInput, label: string) => {
  if (a.contactName.trim().length < 2) return `Enter the ${label} contact name.`
  if (!/^[6-9]\d{9}$/.test(a.contactMobile.replace(/[\s-]/g, ''))) return `Enter a valid 10-digit ${label} contact mobile.`
  if (a.line1.trim().length < 3) return `Enter the ${label} address.`
  if (!/^[1-9]\d{5}$/.test(a.pincode)) return `Enter a valid 6-digit ${label} PIN code.`
  if (a.city.trim().length < 2) return `Enter the ${label} city.`
  if (!a.stateId) return `Select the ${label} state.`
  return null
}

function AddressStep({ app, onSaved }: StepProps) {
  const [states, setStates] = useState<IndianState[]>([])
  const [pickup, setPickup] = useState(() => {
    const p = toInput(app.pickupAddress)
    if (!app.pickupAddress) {
      p.contactName = [app.personal.firstName, app.personal.lastName].filter(Boolean).join(' ')
      p.contactMobile = app.personal.mobile
    }
    return p
  })
  const [same, setSame] = useState(app.returnSameAsPickup)
  const [ret, setRet] = useState(() => toInput(app.returnAddress))
  const { busy, error, setError, run } = useSave(onSaved, 'Addresses saved')

  useEffect(() => {
    profileService.states().then(setStates).catch(() => setError('Could not load the list of states.'))
  }, [setError])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const problem = addressError(pickup, 'pickup') ?? (same ? null : addressError(ret, 'return'))
    if (problem) return setError(problem)
    void run(() => api.saveAddresses(pickup, same, ret))
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepHeading title="Pickup address" text="Couriers collect your orders from here. Returns come back here unless you add a separate return address." />
      <AddressFields prefix="pick" value={pickup} onChange={setPickup} states={states} />
      <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} className="h-4 w-4 accent-navy-900" /> Return address is the same as pickup
      </label>
      {!same && (
        <div className="mt-5 border-t border-slate-100 pt-5">
          <h3 className="mb-4 font-bold">Return address</h3>
          <AddressFields prefix="ret" value={ret} onChange={setRet} states={states} />
        </div>
      )}
      {error && <ErrorBox message={error} />}
      <SaveButton busy={busy} />
    </form>
  )
}

function AddressFields({ prefix, value, onChange, states }: { prefix: string; value: SellerAddressInput; onChange: (v: SellerAddressInput) => void; states: IndianState[] }) {
  const set = (k: keyof SellerAddressInput) => (v: string) => onChange({ ...value, [k]: k === 'stateId' ? Number(v) : v })

  // Fill city and state from the PIN code master when the PIN is known.
  const onPin = async (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6)
    onChange({ ...value, pincode: clean })
    if (clean.length !== 6) return
    try {
      const info = await profileService.lookupPincode(clean)
      if (info) onChange({ ...value, pincode: clean, city: value.city || info.city, stateId: info.stateId })
    } catch {
      /* lookup is only a convenience */
    }
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Contact name" htmlFor={`${prefix}-name`}>
        {input(value.contactName, set('contactName'), `${prefix}-name`)}
      </Field>
      <Field label="Contact mobile" htmlFor={`${prefix}-mobile`}>
        {input(value.contactMobile, set('contactMobile'), `${prefix}-mobile`, { type: 'tel', inputMode: 'numeric' })}
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address (shop / warehouse, street)" htmlFor={`${prefix}-line1`}>
          {input(value.line1, set('line1'), `${prefix}-line1`, { autoComplete: 'address-line1' })}
        </Field>
      </div>
      <Field label="Area / locality (optional)" htmlFor={`${prefix}-line2`}>
        {input(value.line2 ?? '', set('line2'), `${prefix}-line2`)}
      </Field>
      <Field label="Landmark (optional)" htmlFor={`${prefix}-landmark`}>
        {input(value.landmark ?? '', set('landmark'), `${prefix}-landmark`)}
      </Field>
      <Field label="PIN code" htmlFor={`${prefix}-pin`}>
        <input id={`${prefix}-pin`} className="input" inputMode="numeric" maxLength={6} value={value.pincode} onChange={(e) => void onPin(e.target.value)} />
      </Field>
      <Field label="City" htmlFor={`${prefix}-city`}>
        {input(value.city, set('city'), `${prefix}-city`)}
      </Field>
      <Field label="State" htmlFor={`${prefix}-state`}>
        <select id={`${prefix}-state`} className="input" value={value.stateId || ''} onChange={(e) => set('stateId')(e.target.value)}>
          <option value="">Select state</option>
          {states.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

/* ---------------------------------------------------------------------- 5. bank */

function BankStep({ app, onSaved }: StepProps) {
  const [v, setV] = useState({
    holderName: app.bank?.holderName ?? '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifsc: app.bank?.ifsc ?? '',
    bankName: app.bank?.bankName ?? '',
    accountType: (app.bank?.accountType ?? 'current') as BankAccountType,
  })
  const { busy, error, setError, run } = useSave(onSaved, 'Bank account saved')
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: k === 'ifsc' ? value.toUpperCase() : value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.holderName.trim().length < 2) return setError('Enter the account holder name.')
    if (!/^\d{9,18}$/.test(v.accountNumber)) return setError('Enter a valid account number (9 to 18 digits).')
    if (v.accountNumber !== v.confirmAccountNumber) return setError('The account numbers do not match.')
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.ifsc)) return setError('Enter a valid 11-character IFSC, e.g. HDFC0001234.')
    if (await run(() => api.saveBank(v))) setV((x) => ({ ...x, accountNumber: '', confirmAccountNumber: '' }))
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <StepHeading title="Bank account" text="Your payouts are sent here. The account number is encrypted and only the last 4 digits are ever shown." />
      {app.bank && (
        <p className="mb-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Saved: <strong>{app.bank.accountNumberMasked}</strong> · {app.bank.ifsc} {app.bank.bankName && `· ${app.bank.bankName}`}. Enter the details again only to change the account.
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Account holder name" htmlFor="k-holder" hint="As printed on the cheque / passbook.">
            {input(v.holderName, set('holderName'), 'k-holder')}
          </Field>
        </div>
        <Field label="Account number" htmlFor="k-acc">
          {input(v.accountNumber, (x) => set('accountNumber')(x.replace(/\D/g, '')), 'k-acc', { inputMode: 'numeric', autoComplete: 'off', type: 'password' })}
        </Field>
        <Field label="Confirm account number" htmlFor="k-acc2">
          {input(v.confirmAccountNumber, (x) => set('confirmAccountNumber')(x.replace(/\D/g, '')), 'k-acc2', { inputMode: 'numeric', autoComplete: 'off', onPaste: (e) => e.preventDefault() })}
        </Field>
        <Field label="IFSC" htmlFor="k-ifsc">
          {input(v.ifsc, set('ifsc'), 'k-ifsc', { maxLength: 11, className: 'input font-mono uppercase' })}
        </Field>
        <Field label="Bank name (optional)" htmlFor="k-bank">
          {input(v.bankName, set('bankName'), 'k-bank')}
        </Field>
        <Field label="Account type" htmlFor="k-type">
          <select id="k-type" className="input" value={v.accountType} onChange={(e) => set('accountType')(e.target.value)}>
            <option value="current">Current</option>
            <option value="savings">Savings</option>
          </select>
        </Field>
      </div>
      {error && <ErrorBox message={error} />}
      <SaveButton busy={busy} />
    </form>
  )
}

/* ---------------------------------------------------------------------- 6. store */

function StoreStep({ app, onSaved }: StepProps) {
  const { categories } = useCatalog()
  const toast = useToast()
  const [v, setV] = useState({
    storeName: app.store.storeName ?? '',
    slug: app.store.slug ?? '',
    description: app.store.description ?? '',
    supportEmail: app.store.supportEmail ?? '',
    supportPhone: app.store.supportPhone ?? '',
  })
  const [cats, setCats] = useState<string[]>(app.store.categorySlugs)
  const [slugState, setSlugState] = useState<'idle' | 'checking' | 'free' | 'taken'>('idle')
  const [logoBusy, setLogoBusy] = useState(false)
  const { busy, error, setError, run } = useSave(onSaved, 'Store profile saved')
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: value }))
  const effectiveSlug = v.slug.trim() ? slugify(v.slug) : slugify(v.storeName)

  const checkSlug = async () => {
    if (effectiveSlug.length < 3) return
    setSlugState('checking')
    try {
      setSlugState((await api.checkSlug(effectiveSlug)).isAvailable ? 'free' : 'taken')
    } catch {
      setSlugState('idle')
    }
  }

  const toggle = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 10 ? c : [...c, id]))

  const onLogo = async (file?: File) => {
    if (!file) return
    setLogoBusy(true)
    try {
      onSaved(await api.uploadLogo(file))
      toast.success('Logo uploaded')
    } catch (e) {
      setError(message(e, 'Could not upload the logo.'))
    } finally {
      setLogoBusy(false)
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (v.storeName.trim().length < 3) return setError('Enter a store name of at least 3 characters.')
    if (cats.length === 0) return setError('Choose at least one category you want to sell in.')
    void run(() => api.saveStore({ ...v, slug: effectiveSlug, categorySlugs: cats }))
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepHeading title="Store profile" text="How customers see your shop on VIENTo." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Store name" htmlFor="s-name">
          {input(v.storeName, (x) => {
            set('storeName')(x)
            setSlugState('idle')
          }, 's-name', { placeholder: 'e.g. Jaipur Bandhej House' })}
        </Field>
        <Field label="Store link" htmlFor="s-slug" hint={`viento.in/sellers/${effectiveSlug || 'your-store'}`}>
          <div className="flex gap-2">
            {input(v.slug, (x) => {
              set('slug')(x)
              setSlugState('idle')
            }, 's-slug', { placeholder: slugify(v.storeName) || 'your-store' })}
            <button type="button" className="btn btn-outline shrink-0" onClick={() => void checkSlug()}>
              {slugState === 'checking' ? <Spinner className="h-4 w-4" /> : 'Check'}
            </button>
          </div>
          {slugState === 'free' && <p className="mt-1 text-xs font-semibold text-emerald-700">Available</p>}
          {slugState === 'taken' && <p className="mt-1 text-xs font-semibold text-red-600">Already taken. Try another.</p>}
        </Field>
        <div className="sm:col-span-2">
          <Field label="About your store (optional)" htmlFor="s-desc">
            <textarea id="s-desc" rows={4} className="input" value={v.description} onChange={(e) => set('description')(e.target.value)} maxLength={2000} placeholder="What do you make or sell? What makes it special?" />
          </Field>
        </div>
        <Field label="Support email (optional)" htmlFor="s-email">
          {input(v.supportEmail, set('supportEmail'), 's-email', { type: 'email' })}
        </Field>
        <Field label="Support phone (optional)" htmlFor="s-phone">
          {input(v.supportPhone, set('supportPhone'), 's-phone', { type: 'tel', inputMode: 'numeric' })}
        </Field>
      </div>

      <fieldset className="mt-6">
        <legend className="label">What will you sell? (up to 10)</legend>
        <div className="mt-1 flex flex-wrap gap-2" role="group">
          {categories.map((c) => {
            const on = cats.includes(c.id)
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(c.id)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition"
                style={on ? { backgroundColor: c.color, borderColor: c.color, color: '#fff' } : { borderColor: tint(c.color, 0.35), color: c.color, backgroundColor: tint(c.color, 0.05) }}
              >
                {on ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <CategoryIcon category={c} className="h-3.5 w-3.5" />}
                {c.name}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="mt-6 flex items-center gap-4">
        <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
          {app.store.logoUrl ? <img src={app.store.logoUrl} alt="Store logo" className="h-full w-full object-cover" /> : <Store className="h-7 w-7 text-slate-400" aria-hidden />}
        </span>
        <label className="btn btn-outline cursor-pointer">
          {logoBusy ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" aria-hidden />} {app.store.logoUrl ? 'Change logo' : 'Upload logo (optional)'}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onLogo(e.target.files?.[0])} disabled={logoBusy || !app.canEdit} />
        </label>
        <span className="text-xs text-slate-500">JPG, PNG or WebP, up to 2 MB.</span>
      </div>
      {error && <ErrorBox message={error} />}
      <SaveButton busy={busy} />
    </form>
  )
}

/* ---------------------------------------------------------------------- 7. documents */

const DOC_STATUS: Record<string, string> = { pending: 'bg-slate-100 text-slate-700', approved: 'bg-emerald-50 text-emerald-700', rejected: 'bg-red-50 text-red-700' }

function DocumentsStep({ app, onSaved }: StepProps) {
  const toast = useToast()
  const [busy, setBusy] = useState<SellerDocumentType | number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const required = useMemo(() => {
    const r: SellerDocumentType[] = ['panCard', 'cancelledCheque']
    if (app.business?.gstin) r.unshift('gstCertificate')
    return r
  }, [app.business?.gstin])

  const upload = async (type: SellerDocumentType, file?: File) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) return setError('The file is too large. The limit is 5 MB.')
    setBusy(type)
    setError(null)
    try {
      onSaved(await api.uploadDocument(type, file))
      toast.success('Document uploaded', file.name)
    } catch (e) {
      setError(message(e, 'Could not upload the file.'))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (id: number) => {
    setBusy(id)
    setError(null)
    try {
      onSaved(await api.deleteDocument(id))
    } catch (e) {
      setError(message(e, 'Could not remove the file.'))
    } finally {
      setBusy(null)
    }
  }

  const view = async (id: number) => {
    try {
      openBlob(await api.downloadDocument(id))
    } catch (e) {
      setError(message(e, 'Could not open the file.'))
    }
  }

  return (
    <div>
      <StepHeading title="Documents" text="Upload clear scans or photos (PDF, JPG or PNG, up to 5 MB each). Files are stored privately and seen only by our verification team." />
      <ul className="divide-y divide-slate-100">
        {DOCUMENT_TYPES.filter((t) => t.value !== 'gstCertificate' || required.includes('gstCertificate') || app.documents.some((d) => d.docType === 'gstCertificate')).map((t) => {
          const doc = app.documents.find((d) => d.docType === t.value)
          const isRequired = required.includes(t.value)
          return (
            <li key={t.value} className="flex flex-wrap items-center gap-4 py-4">
              <FileText className="h-8 w-8 shrink-0 text-slate-400" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-navy-900">
                  {t.label} {isRequired && <span className="ml-1 rounded bg-fuchsia-50 px-1.5 py-0.5 text-[11px] font-bold text-fuchsia-700">Required</span>}
                </p>
                <p className="text-xs text-slate-500">{t.hint}</p>
                {doc && (
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="truncate font-medium">{doc.fileName}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', DOC_STATUS[doc.status])}>{doc.status}</span>
                    {doc.reviewNote && <span className="text-red-700">{doc.reviewNote}</span>}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {doc && (
                  <>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => void view(doc.id)} aria-label={`View ${t.label}`}>
                      <Eye className="h-4 w-4" aria-hidden />
                    </button>
                    {app.canEdit && (
                      <button type="button" className="btn btn-sm btn-outline text-red-600" onClick={() => void remove(doc.id)} disabled={busy !== null} aria-label={`Remove ${t.label}`}>
                        {busy === doc.id ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" aria-hidden />}
                      </button>
                    )}
                  </>
                )}
                {app.canEdit && (
                  <label className={cn('btn btn-sm cursor-pointer', doc ? 'btn-outline' : 'btn-primary')}>
                    {busy === t.value ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" aria-hidden />} {doc ? 'Replace' : 'Upload'}
                    <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={busy !== null} onChange={(e) => void upload(t.value, e.target.files?.[0])} />
                  </label>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {error && <ErrorBox message={error} />}
    </div>
  )
}

/* ---------------------------------------------------------------------- 8. agreement */

function AgreementStep({ app, onSaved }: StepProps) {
  const [agree, setAgree] = useState(false)
  const { busy, error, setError, run } = useSave(onSaved, 'Seller agreement accepted')
  const accepted = app.agreement?.termsVersion === app.termsVersion

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!agree) return setError('Please tick the box to accept the seller agreement.')
    void run(() => api.acceptAgreement(app.termsVersion))
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepHeading title="Seller agreement" text={`Version ${app.termsVersion}. Please read it before you start selling.`} />
      <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
        <p>1. You sell only genuine products that you have the right to sell, described honestly with real photos.</p>
        <p>2. You ship accepted orders within the dispatch time shown, pack them safely and keep the courier label visible.</p>
        <p>3. VIENTo collects payment from the buyer and pays you after delivery and the return window, less commission, shipping fees and 1% TCS as required by GST law.</p>
        <p>4. You accept returns as per the category return policy and refund faulty or wrong items.</p>
        <p>5. You keep your GST, PAN and bank details correct. VIENTo may suspend accounts for fake products, repeated cancellations or late shipping.</p>
        <p className="text-xs text-slate-500">The final legal text will be provided by VIENTo before go-live.</p>
      </div>
      {accepted ? (
        <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-emerald-700">
          <CheckCircle2 className="h-5 w-5" aria-hidden /> Accepted on {formatDateTime(app.agreement!.acceptedAt)}
        </p>
      ) : (
        <>
          <label className="mt-5 flex items-start gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-navy-900" />
            <span>I have read and accept the VIENTo seller agreement (version {app.termsVersion}).</span>
          </label>
          {error && <ErrorBox message={error} />}
          <SaveButton busy={busy} label="Accept agreement" />
        </>
      )}
      {app.status === 'approved' && (
        <Link to="/" className="btn btn-outline mt-6">
          Back to store
        </Link>
      )}
    </form>
  )
}
