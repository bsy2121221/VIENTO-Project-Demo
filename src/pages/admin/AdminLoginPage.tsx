import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, ShieldCheck } from 'lucide-react'
import { Field, Logo, Spinner } from '@/components/ui'
import { OtpInput, useCountdown } from '@/components/auth/OtpInput'
import { useAdminAuth } from '@/context/AdminAuthContext'
import { useToast } from '@/context/ToastContext'
import { DevOtpHint } from '@/pages/store/AccountAuthPage'
import type { OtpChallenge } from '@/services/authService'

/** Admin sign-in: email + password, then an OTP sent to the admin's registered mobile. */
export default function AdminLoginPage() {
  const { session, loading, login, verifyOtp } = useAdminAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/admin'
  const notice = (location.state as { notice?: string } | null)?.notice
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const resendIn = useCountdown(challenge?.resendAfterSeconds ?? 0, challenge?.requestId)

  if (loading) return null
  if (session) return <Navigate to={from} replace />

  const submitPassword = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const errs: typeof fieldErrors = {}
    if (!email.trim()) errs.email = 'Enter the admin email.'
    if (!password) errs.password = 'Enter the password.'
    setFieldErrors(errs)
    setError(null)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      setChallenge(await login(email.trim(), password))
      setOtp('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.')
    } finally {
      setBusy(false)
    }
  }

  const submitOtp = async (code = otp) => {
    if (!challenge || code.length !== 6 || busy) return
    setError(null)
    setBusy(true)
    try {
      const user = await verifyOtp(challenge.requestId, code)
      toast.success('Welcome back', `Signed in as ${user.displayName}.`)
      navigate(from, { replace: true })
    } catch (err) {
      setOtp('')
      setError(err instanceof Error ? err.message : 'Could not verify the OTP.')
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-950 lg:block">
        <img src="/images/products/sealer-blue-features.jpeg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/70 to-navy-950/30" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo light />
          <div>
            <h2 className="max-w-md text-4xl font-extrabold text-white">Manage products, inventory and orders in one place.</h2>
            <p className="mt-4 max-w-md text-navy-200">Admin access is protected with a password and a one-time code sent to your registered mobile.</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy-900">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to store
          </Link>
          <div className="mt-8 lg:hidden">
            <Logo />
          </div>

          {!challenge ? (
            <>
              <h1 className="mt-6 text-3xl font-extrabold">Admin sign in</h1>
              <p className="mt-2 text-sm text-slate-500">Step 1 of 2: your email and password.</p>
              {notice && (
                <p className="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-800" role="status">
                  {notice}
                </p>
              )}

              <form onSubmit={submitPassword} noValidate className="mt-8 space-y-5">
                <Field label="Email" htmlFor="admin-email" error={fieldErrors.email}>
                  <input id="admin-email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={fieldErrors.email ? true : undefined} autoFocus />
                </Field>
                <Field label="Password" htmlFor="admin-password" error={fieldErrors.password}>
                  <div className="relative">
                    <input id="admin-password" type={show ? 'text' : 'password'} autoComplete="current-password" className="input pr-11" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={fieldErrors.password ? true : undefined} />
                    <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:text-navy-900" aria-label={show ? 'Hide password' : 'Show password'}>
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
                <div className="-mt-2 text-right">
                  <Link to="/forgot-password" state={{ email: email.trim() || undefined }} className="text-sm font-semibold text-navy-700 hover:underline">
                    Forgot password?
                  </Link>
                </div>
                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                  {busy ? <Spinner className="h-5 w-5" /> : <LogIn className="h-5 w-5" aria-hidden />} Continue
                </button>
              </form>

              {import.meta.env.DEV && (
                <div className="mt-8 rounded-xl border border-gold-200 bg-gold-50 p-4 text-xs text-gold-700">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <KeyRound className="h-4 w-4" aria-hidden /> Development
                  </p>
                  <p className="mt-1">
                    The first SuperAdmin is created from <span className="font-mono">Bootstrap:SuperAdmin</span> in the API's <span className="font-mono">appsettings.Development.json</span>.
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <h1 className="mt-6 flex items-center gap-2 text-3xl font-extrabold">
                <ShieldCheck className="h-7 w-7 text-navy-700" aria-hidden /> Verify it is you
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Step 2 of 2: enter the code sent to <span className="font-semibold text-navy-900">{challenge.maskedMobile}</span>{challenge.channel === 'whatsapp' ? ' on WhatsApp' : ''}.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitOtp()
                }}
                noValidate
                className="mt-8 space-y-5"
              >
                <OtpInput value={otp} onChange={setOtp} onComplete={(c) => void submitOtp(c)} disabled={busy} invalid={!!error} idPrefix="admin-otp" />
                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy || otp.length !== 6}>
                  {busy ? <Spinner className="h-5 w-5" /> : <KeyRound className="h-5 w-5" aria-hidden />} Sign in
                </button>
              </form>

              <div className="mt-5 flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="text-slate-500 hover:text-navy-900"
                  onClick={() => {
                    setChallenge(null)
                    setError(null)
                  }}
                >
                  Use a different account
                </button>
                {resendIn > 0 ? (
                  <span className="text-slate-400">Resend in {resendIn}s</span>
                ) : (
                  <button type="button" className="font-semibold text-navy-700 hover:underline" onClick={() => void submitPassword()} disabled={busy}>
                    Resend code
                  </button>
                )}
              </div>

              {challenge.devOtp && <DevOtpHint otp={challenge.devOtp} onUse={() => void submitOtp(challenge.devOtp)} />}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
