import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, KeyRound, Mail, MailCheck, XCircle } from 'lucide-react'
import { Field, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { homeFor } from '@/lib/sessionHome'
import { authService } from '@/services/authService'
import { EMAIL_RE, ErrorBox, PasswordInput, passwordProblem } from './AccountAuthPage'

const message = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

function Shell({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="container-page flex justify-center py-12 sm:py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-900">{icon}</span>
        <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {children}
      </div>
    </div>
  )
}

/** /forgot-password: emails a reset link to the account's login email. */
export function ForgotPasswordPage() {
  const location = useLocation()
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email address.')
    setBusy(true)
    try {
      setSent((await authService.forgotPassword(email.trim().toLowerCase())).message)
    } catch (err) {
      setError(message(err, 'Could not send the link. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (sent)
    return (
      <Shell icon={<Mail className="h-6 w-6" aria-hidden />} title="Check your email">
        <p className="mt-2 text-sm text-slate-600">{sent}</p>
        <div className="mt-6 space-y-3">
          <button type="button" className="btn btn-outline w-full" onClick={() => setSent(null)}>
            Use a different email
          </button>
          <Link to="/login" className="btn btn-ghost w-full">
            Back to sign in
          </Link>
        </div>
      </Shell>
    )

  return (
    <Shell icon={<KeyRound className="h-6 w-6" aria-hidden />} title="Forgot your password?">
      <p className="mt-2 text-sm text-slate-500">
        Enter the email you sign in with (your Gmail or any other address). We will send you a link to choose a new password.
      </p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        <Field label="Email" htmlFor="forgot-email">
          <input id="forgot-email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        {error && <ErrorBox message={error} />}
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? <Spinner className="h-5 w-5" /> : <MailCheck className="h-5 w-5" aria-hidden />} Send reset link
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Signed up with your mobile number?{' '}
        <Link to="/login" className="font-semibold text-navy-700 hover:underline">
          Sign in with OTP
        </Link>
      </p>
    </Shell>
  )
}

/** /reset-password?token=...: the link from the reset email. */
export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const toast = useToast()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!token)
    return (
      <Shell icon={<XCircle className="h-6 w-6" aria-hidden />} title="Link not valid">
        <p className="mt-2 text-sm text-slate-600">This reset link is incomplete. Please open the link from the email again, or ask for a new one.</p>
        <Link to="/forgot-password" className="btn btn-primary mt-6 w-full">
          Send a new link
        </Link>
      </Shell>
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const weak = passwordProblem(password)
    if (weak) return setError(weak)
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    try {
      const r = await authService.resetPassword(token, password)
      toast.success('Password changed', r.message)
      navigate('/login', { replace: true })
    } catch (err) {
      setError(message(err, 'Could not change the password.'))
      setBusy(false)
    }
  }

  return (
    <Shell icon={<KeyRound className="h-6 w-6" aria-hidden />} title="Choose a new password">
      <p className="mt-2 text-sm text-slate-500">After saving you will be signed out on all devices and can sign in with the new password.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        <Field label="New password" htmlFor="reset-password" hint="At least 8 characters with a letter and a number.">
          <PasswordInput id="reset-password" value={password} onChange={setPassword} show={show} onToggle={() => setShow((s) => !s)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" htmlFor="reset-confirm">
          <PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} show={show} onToggle={() => setShow((s) => !s)} autoComplete="new-password" />
        </Field>
        {error && <ErrorBox message={error} />}
        {error?.includes('expired') && (
          <Link to="/forgot-password" className="btn btn-outline w-full">
            Send a new link
          </Link>
        )}
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? <Spinner className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" aria-hidden />} Save new password
        </button>
      </form>
    </Shell>
  )
}

/** /verify-email?token=...: the link from the sign-up email. Confirms the email and signs the user in. */
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const toast = useToast()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(token ? null : 'This verification link is incomplete.')
  const started = useRef(false)

  useEffect(() => {
    // Strict mode runs effects twice; the link works only once.
    if (!token || started.current) return
    started.current = true
    authService
      .verifyEmail(token)
      .then((u) => {
        toast.success(`Welcome to VIENTo${u.firstName ? `, ${u.firstName}` : ''}`, 'Your email is confirmed and you are signed in.')
        navigate(homeFor(u) ?? '/', { replace: true })
      })
      .catch((e) => setError(message(e, 'Could not confirm your email.')))
  }, [token, toast, navigate])

  if (!error)
    return (
      <Shell icon={<Spinner className="h-6 w-6" />} title="Confirming your email…">
        <p className="mt-2 text-sm text-slate-500">One moment.</p>
      </Shell>
    )

  return (
    <Shell icon={<XCircle className="h-6 w-6" aria-hidden />} title="Could not confirm">
      <p className="mt-2 text-sm text-slate-600">{error}</p>
      <p className="mt-2 text-sm text-slate-600">If you already confirmed it, just sign in. Otherwise sign in with your email and password to get a new link.</p>
      <Link to="/login" className="btn btn-primary mt-6 w-full">
        Go to sign in
      </Link>
    </Shell>
  )
}
