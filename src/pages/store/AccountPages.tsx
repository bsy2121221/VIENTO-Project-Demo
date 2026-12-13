import { useCallback, useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Briefcase, Home, KeyRound, MapPin, MapPinned, Pencil, Plus, Star, Trash2, UserRound } from 'lucide-react'
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { cn } from '@/lib/format'
import { useSession } from '@/lib/tokenStore'
import { authService } from '@/services/authService'
import { PasswordInput, passwordProblem } from '@/pages/store/AccountAuthPage'
import {
  profileService,
  type Address,
  type AddressInput,
  type AddressLabel,
  type Gender,
  type IndianState,
  type Profile,
} from '@/services/profileService'

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

function AccountShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const tab = ({ isActive }: { isActive: boolean }) =>
    cn('rounded-full px-4 py-2 text-sm font-semibold transition', isActive ? 'bg-navy-900 text-white' : 'text-navy-900 hover:bg-navy-50')
  return (
    <div className="container-page py-10 sm:py-12">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <p className="mt-1 text-slate-600">{description}</p>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Account">
        <NavLink to="/account/profile" className={tab}>
          My Profile
        </NavLink>
        <NavLink to="/account/addresses" className={tab}>
          My Addresses
        </NavLink>
        <NavLink to="/orders" className={tab}>
          My Orders
        </NavLink>
      </nav>
      <div className="mt-8">{children}</div>
    </div>
  )
}

/* ============================== Profile ============================== */

type ProfileForm = { firstName: string; lastName: string; email: string; gender: Gender | ''; dateOfBirth: string; alternateMobile: string }

const GENDERS: Array<{ value: Gender; label: string }> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'preferNotToSay', label: 'Prefer not to say' },
]

const toForm = (p: Profile): ProfileForm => ({
  firstName: p.firstName ?? '',
  lastName: p.lastName ?? '',
  email: p.email ?? '',
  gender: p.gender ?? '',
  dateOfBirth: p.dateOfBirth ?? '',
  alternateMobile: p.alternateMobile ?? '',
})

export function ProfilePage() {
  const toast = useToast()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [form, setForm] = useState<ProfileForm | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const p = await profileService.getProfile()
      setProfile(p)
      setForm(toForm(p))
    } catch (e) {
      setLoadError(errorText(e, 'Could not load your profile.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loadError) return <AccountShell title="My Profile" description="Your personal details."><ErrorState message={loadError} onRetry={load} /></AccountShell>
  if (!profile || !form) return <PageLoader label="Loading your profile…" />

  const set = (k: keyof ProfileForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!form.firstName.trim()) errs.firstName = 'Enter your first name.'
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) errs.email = 'Enter a valid email address.'
    if (form.alternateMobile && !/^[6-9]\d{9}$/.test(form.alternateMobile.replace(/\D/g, '').slice(-10))) errs.alternateMobile = 'Enter a valid 10-digit mobile number.'
    setFieldErrors(errs)
    setError(null)
    if (Object.keys(errs).length) return
    setSaving(true)
    try {
      const p = await profileService.updateProfile({ ...form, gender: form.gender || null, rowVersion: profile.rowVersion })
      setProfile(p)
      setForm(toForm(p))
      toast.success('Profile saved')
    } catch (err) {
      if (isApiError(err) && err.fieldErrors) setFieldErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0] ?? ''])))
      setError(errorText(err, 'Could not save your profile.'))
    } finally {
      setSaving(false)
    }
  }

  const input = (k: keyof ProfileForm) => ({
    id: `profile-${k}`,
    className: 'input',
    value: form[k],
    onChange: set(k),
    'aria-invalid': fieldErrors[k] ? true : undefined,
  })

  return (
    <AccountShell title="My Profile" description="Your personal details and how you sign in.">
      <form onSubmit={save} noValidate className="card max-w-2xl space-y-5 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-gold-300">
            <UserRound className="h-7 w-7" aria-hidden />
          </span>
          <div>
            <p className="font-bold text-navy-900">{profile.mobile ? `+91 ${profile.mobile}` : profile.email || "VIENTo customer"}</p>
            <p className="text-sm text-slate-500">Member since {new Date(profile.memberSince).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" htmlFor="profile-firstName" error={fieldErrors.firstName}>
            <input {...input('firstName')} autoComplete="given-name" />
          </Field>
          <Field label="Last name" htmlFor="profile-lastName" error={fieldErrors.lastName}>
            <input {...input('lastName')} autoComplete="family-name" />
          </Field>
          <Field label="Email" htmlFor="profile-email" error={fieldErrors.email} hint="For order receipts and invoices.">
            <input {...input('email')} type="email" autoComplete="email" />
          </Field>
          <Field label="Alternate mobile" htmlFor="profile-alternateMobile" error={fieldErrors.alternateMobile}>
            <input {...input('alternateMobile')} type="tel" inputMode="numeric" />
          </Field>
          <Field label="Gender" htmlFor="profile-gender" error={fieldErrors.gender}>
            <select {...input('gender')}>
              <option value="">Not specified</option>
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date of birth" htmlFor="profile-dateOfBirth" error={fieldErrors.dateOfBirth}>
            <input {...input('dateOfBirth')} type="date" max={new Date().toISOString().slice(0, 10)} />
          </Field>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button type="button" className="btn btn-outline" onClick={() => setForm(toForm(profile))} disabled={saving}>
            Reset
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Spinner className="h-4 w-4" />} Save changes
          </button>
        </div>
      </form>
      <PasswordCard />
    </AccountShell>
  )
}

/* ============================== Addresses ============================== */

const LABELS: Array<{ value: AddressLabel; label: string; icon: typeof Home }> = [
  { value: 'home', label: 'Home', icon: Home },
  { value: 'work', label: 'Work', icon: Briefcase },
  { value: 'other', label: 'Other', icon: MapPin },
]

export function AddressesPage() {
  const toast = useToast()
  const [addresses, setAddresses] = useState<Address[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Address | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Address | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setAddresses(await profileService.listAddresses())
    } catch (e) {
      setLoadError(errorText(e, 'Could not load your addresses.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const makeDefault = async (a: Address) => {
    setBusyId(a.id)
    try {
      setAddresses(await profileService.setDefaultAddress(a.id))
      toast.success('Default address updated')
    } catch (e) {
      toast.error('Could not update', errorText(e, ''))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusyId(deleting.id)
    try {
      await profileService.deleteAddress(deleting.id)
      await load()
      toast.success('Address removed')
      setDeleting(null)
    } catch (e) {
      toast.error('Could not remove', errorText(e, ''))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AccountShell title="My Addresses" description="Saved delivery addresses. The default one is selected first at checkout.">
      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : !addresses ? (
        <PageLoader label="Loading addresses…" />
      ) : (
        <>
          <div className="mb-5 flex justify-end">
            <button className="btn btn-primary" onClick={() => setEditing('new')} disabled={addresses.length >= 20}>
              <Plus className="h-4 w-4" aria-hidden /> Add address
            </button>
          </div>
          {addresses.length === 0 ? (
            <EmptyState
              icon={<MapPinned className="h-8 w-8" />}
              title="No saved addresses"
              description="Add an address to check out faster."
              action={
                <button className="btn btn-primary" onClick={() => setEditing('new')}>
                  <Plus className="h-4 w-4" aria-hidden /> Add address
                </button>
              }
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {addresses.map((a) => {
                const meta = LABELS.find((l) => l.value === a.label) ?? LABELS[2]!
                return (
                  <li key={a.id} className={cn('card flex flex-col p-5', a.isDefault && 'border-navy-900 ring-1 ring-navy-900')}>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-navy-900">
                        <meta.icon className="h-3.5 w-3.5" aria-hidden /> {meta.label}
                      </span>
                      {a.isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2.5 py-1 text-xs font-bold text-gold-700">
                          <Star className="h-3.5 w-3.5" aria-hidden /> Default
                        </span>
                      )}
                    </div>
                    <p className="mt-3 font-bold text-navy-900">{a.contactName}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {[a.line1, a.line2, a.landmark].filter(Boolean).join(', ')}
                      <br />
                      {a.city}, {a.stateName} {a.pincode}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">Phone: +91 {a.contactMobile}</p>
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <button className="btn btn-outline btn-sm" onClick={() => setEditing(a)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                      </button>
                      <button className="btn btn-ghost btn-sm text-red-600" onClick={() => setDeleting(a)}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                      </button>
                      {!a.isDefault && (
                        <button className="btn btn-ghost btn-sm ml-auto" onClick={() => void makeDefault(a)} disabled={busyId === a.id}>
                          {busyId === a.id && <Spinner className="h-3.5 w-3.5" />} Set as default
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {editing && (
        <AddressFormModal
          address={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Remove this address?"
        message={deleting ? `${deleting.contactName}, ${deleting.line1}, ${deleting.city} will be removed from your address book. Past orders are not affected.` : ''}
        confirmLabel="Remove"
        danger
        busy={busyId === deleting?.id}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </AccountShell>
  )
}

type AddressForm = Omit<AddressInput, 'stateId'> & { stateId: string }

/** Add/edit an address. Typing a known PIN code fills in the city and state. Reusable at checkout (Phase 4). */
export function AddressFormModal({ address, onClose, onSaved }: { address: Address | null; onClose: () => void; onSaved: (a: Address) => void | Promise<void> }) {
  const toast = useToast()
  const [states, setStates] = useState<IndianState[]>([])
  const [form, setForm] = useState<AddressForm>(() =>
    address
      ? { ...address, line2: address.line2 ?? '', landmark: address.landmark ?? '', stateId: String(address.stateId) }
      : { label: 'home', contactName: '', contactMobile: '', line1: '', line2: '', landmark: '', city: '', stateId: '', pincode: '', isDefault: false },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [pinHint, setPinHint] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    profileService.states().then(setStates, () => setError('Could not load the list of states.'))
  }, [])

  const set = (k: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const onPincode = async (value: string) => {
    const pin = value.replace(/\D/g, '').slice(0, 6)
    setForm((f) => ({ ...f, pincode: pin }))
    setPinHint(null)
    if (pin.length !== 6) return
    try {
      const info = await profileService.lookupPincode(pin)
      if (info) {
        setForm((f) => ({ ...f, city: f.city || info.city, stateId: String(info.stateId) }))
        setPinHint(`${info.district}, ${info.stateName}`)
      } else setPinHint('PIN code not in our list yet. Please enter the city and state.')
    } catch {
      /* lookup is only a convenience */
    }
  }

  const save = async () => {
    const e: Record<string, string> = {}
    if (form.contactName.trim().length < 2) e.contactName = 'Enter the full name.'
    if (!/^[6-9]\d{9}$/.test(form.contactMobile.replace(/\D/g, '').slice(-10))) e.contactMobile = 'Enter a valid 10-digit mobile number.'
    if (form.line1.trim().length < 3) e.line1 = 'Enter the house number and street.'
    if (form.city.trim().length < 2) e.city = 'Enter the city.'
    if (!form.stateId) e.stateId = 'Select the state.'
    if (!/^[1-9]\d{5}$/.test(form.pincode)) e.pincode = 'Enter a valid 6-digit PIN code.'
    setErrors(e)
    setError(null)
    if (Object.keys(e).length) return

    setSaving(true)
    try {
      const input: AddressInput = { ...form, stateId: Number(form.stateId), rowVersion: address?.rowVersion }
      const saved = address ? await profileService.updateAddress(address.id, input) : await profileService.createAddress(input)
      toast.success(address ? 'Address updated' : 'Address added')
      await onSaved(saved)
    } catch (err) {
      if (isApiError(err) && err.fieldErrors) setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0] ?? ''])))
      setError(errorText(err, 'Could not save the address.'))
      setSaving(false)
    }
  }

  const input = (k: keyof AddressForm) => ({
    id: `addr-${k}`,
    className: 'input',
    value: String(form[k] ?? ''),
    onChange: set(k),
    'aria-invalid': errors[k] ? true : undefined,
  })

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title={address ? 'Edit address' : 'Add a new address'}
      size="lg"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            {saving && <Spinner className="h-4 w-4" />} Save address
          </button>
        </>
      }
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" htmlFor="addr-contactName" error={errors.contactName}>
            <input {...input('contactName')} autoComplete="name" data-autofocus />
          </Field>
          <Field label="Mobile number" htmlFor="addr-contactMobile" error={errors.contactMobile} hint="For delivery updates.">
            <input {...input('contactMobile')} type="tel" inputMode="numeric" autoComplete="tel-national" />
          </Field>
          <Field label="PIN code" htmlFor="addr-pincode" error={errors.pincode} hint={pinHint ?? undefined}>
            <input {...input('pincode')} inputMode="numeric" autoComplete="postal-code" onChange={(e) => void onPincode(e.target.value)} />
          </Field>
          <Field label="City / Town" htmlFor="addr-city" error={errors.city}>
            <input {...input('city')} autoComplete="address-level2" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="House no., building, street" htmlFor="addr-line1" error={errors.line1}>
              <input {...input('line1')} autoComplete="address-line1" />
            </Field>
          </div>
          <Field label="Area, colony (optional)" htmlFor="addr-line2" error={errors.line2}>
            <input {...input('line2')} autoComplete="address-line2" />
          </Field>
          <Field label="Landmark (optional)" htmlFor="addr-landmark" error={errors.landmark}>
            <input {...input('landmark')} />
          </Field>
          <Field label="State" htmlFor="addr-stateId" error={errors.stateId}>
            <select {...input('stateId')} autoComplete="address-level1">
              <option value="">Select state</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <fieldset>
            <legend className="label">Address type</legend>
            <div className="flex gap-2">
              {LABELS.map((l) => (
                <label key={l.value} className={cn('btn btn-sm cursor-pointer', form.label === l.value ? 'btn-primary' : 'btn-outline')}>
                  <input type="radio" name="addr-label" className="sr-only" checked={form.label === l.value} onChange={() => setForm((f) => ({ ...f, label: l.value }))} />
                  <l.icon className="h-3.5 w-3.5" aria-hidden /> {l.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {!address?.isDefault && (
          <label className="flex items-center gap-2 text-sm text-navy-900">
            <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} className="h-4 w-4 rounded border-slate-300" />
            Make this my default address
          </label>
        )}
        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}

/** Set a first password (OTP / Google / Facebook accounts) or change it. Sign-in with it works by email or mobile. */
function PasswordCard() {
  const toast = useToast()
  const { user } = useSession()
  const hasPassword = !!user?.hasPassword
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (hasPassword && !current) return setError('Enter your current password.')
    const weak = passwordProblem(next)
    if (weak) return setError(weak)
    setBusy(true)
    try {
      const r = await authService.changePassword(next, hasPassword ? current : undefined)
      toast.success(hasPassword ? 'Password changed' : 'Password set', r.message)
      setCurrent('')
      setNext('')
    } catch (err) {
      setError(isApiError(err) ? err.message : 'Could not save the password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card mt-6 max-w-2xl space-y-5 p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-900">
          <KeyRound className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-bold text-navy-900">{hasPassword ? 'Change password' : 'Set a password'}</h2>
          <p className="text-sm text-slate-500">
            {hasPassword
              ? 'Use it to sign in with your email or mobile number.'
              : 'Optional. With a password you can also sign in with your email or mobile number without waiting for an OTP.'}
          </p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {hasPassword && (
          <Field label="Current password" htmlFor="pw-current">
            <PasswordInput id="pw-current" value={current} onChange={setCurrent} show={show} onToggle={() => setShow((s) => !s)} autoComplete="current-password" />
          </Field>
        )}
        <Field label="New password" htmlFor="pw-new" hint="At least 8 characters with a letter and a number.">
          <PasswordInput id="pw-new" value={next} onChange={setNext} show={show} onToggle={() => setShow((s) => !s)} autoComplete="new-password" />
        </Field>
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />} {hasPassword ? 'Change password' : 'Set password'}
        </button>
      </div>
    </form>
  )
}
