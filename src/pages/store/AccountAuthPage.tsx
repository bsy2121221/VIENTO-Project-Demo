import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, Mail, MailCheck, MessageSquareText, Smartphone, UserPlus, UserRound } from 'lucide-react'
import { Field, Spinner } from '@/components/ui'
import { OtpInput, useCountdown } from '@/components/auth/OtpInput'
import { useCustomerAuth } from '@/context/CustomerAuthContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { cn } from '@/lib/format'
import { USE_ADMIN_LOGIN, homeFor } from '@/lib/sessionHome'
import { useSiteSettings } from '@/lib/siteSettings'
import { facebookLogin, prepareFacebook, renderGoogleButton } from '@/lib/socialLogin'
import { useSession, type SessionUser } from '@/lib/tokenStore'
import { authService, type OtpChallenge } from '@/services/authService'
import { profileService } from '@/services/profileService'

type Step = 'start' | 'otp' | 'register' | 'checkEmail' | 'name'
type Method = 'otp' | 'password'

const normaliseMobile = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, '')
const isValidMobile = (v: string) => /^[6-9]\d{9}$/.test(normaliseMobile(v))
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EMAIL_NOT_VERIFIED = 'Identity.EmailNotVerified'

/** Customers: at least 8 characters with a letter and a number (the API checks the same). */
export const passwordProblem = (p: string) =>
  p.length < 8 ? 'Use at least 8 characters.' : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? 'Use at least one letter and one number.' : null

/** The sign-in options the admin has switched on (Admin > Settings > Login & sign-in options). */
export function useSignInOptions() {
  const s = useSiteSettings()
  const googleClientId = s.get('auth.googleClientId').trim()
  const facebookAppId = s.get('auth.facebookAppId').trim()
  return {
    password: s.get('auth.passwordEnabled') === '' ? true : s.flag('auth.passwordEnabled'),
    google: s.flag('auth.googleEnabled') && googleClientId ? googleClientId : null,
    facebook: s.flag('auth.facebookEnabled') && facebookAppId ? facebookAppId : null,
  }
}

/**
 * One screen for sign-in and sign-up: mobile + OTP (always), password (email or mobile), email sign-up with a
 * verification link, Google and Facebook. New accounts are asked for their name once.
 */
export default function AccountAuthPage() {
  const { user, loading, sendOtp, verifyOtp } = useCustomerAuth()
  const session = useSession()
  const options = useSignInOptions()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/orders'
  const wantsRegister = location.pathname === '/register'

  const [step, setStep] = useState<Step>(wantsRegister ? 'register' : 'start')
  const [method, setMethod] = useState<Method>('otp')
  const [mobile, setMobile] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [reg, setReg] = useState({ firstName: '', lastName: '', email: '', password: '' })
  const [checkEmail, setCheckEmail] = useState<{ email: string; message: string } | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [otp, setOtp] = useState('')
  const [names, setNames] = useState({ firstName: '', lastName: '', email: '' })
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resendIn = useCountdown(challenge?.resendAfterSeconds ?? 0, challenge?.requestId)

  // Email sign-up needs the password option; fall back to the normal screen when it is off.
  useEffect(() => {
    if (step === 'register' && !options.password) setStep('start')
  }, [step, options.password])

  if (loading) return null
  // One login: admins and sellers who are already signed in go to their own home, not the store login.
  const home = homeFor(session.user)
  if (home && step !== 'name' && !busy) return <Navigate to={home} replace />
  if (user && step !== 'name' && !busy) return <Navigate to={from} replace />

  const reset = () => {
    setError(null)
    setFieldError(null)
    setUnverifiedEmail(null)
  }

  const fail = (err: unknown, fallback: string) => {
    setError(isApiError(err) || err instanceof Error ? err.message : fallback)
    setBusy(false)
  }

  /** Where to go after any successful sign-in (OTP, password, email link, Google, Facebook). */
  const afterSignIn = (u: SessionUser, how: string) => {
    const sellerHome = homeFor(u)
    if (sellerHome) {
      toast.success(`Welcome back${u.firstName ? `, ${u.firstName}` : ''}`, 'Signed in to your seller account.')
      navigate(sellerHome, { replace: true })
      return
    }
    if (!u.isProfileComplete) {
      setNames((n) => ({ ...n, email: u.email ?? n.email }))
      setStep('name')
      setBusy(false)
      return
    }
    toast.success(u.isNewUser ? `Welcome to VIENTo, ${u.firstName ?? 'there'}` : `Welcome back, ${u.firstName ?? 'there'}`, how)
    navigate(from, { replace: true })
  }

  const handleSignInError = (err: unknown, fallback: string) => {
    if (isApiError(err) && err.code === USE_ADMIN_LOGIN) {
      toast.info('Admin account', 'Please sign in with your admin email and password.')
      navigate('/admin/login', { replace: true, state: { notice: err.message } })
      return
    }
    fail(err, fallback)
  }

  // ------------------------------------------------------------ OTP

  const requestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    reset()
    if (!isValidMobile(mobile)) {
      setFieldError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    setBusy(true)
    try {
      const c = await sendOtp(normaliseMobile(mobile))
      setChallenge(c)
      setOtp('')
      setStep('otp')
      setBusy(false)
    } catch (err) {
      fail(err, 'Could not send the OTP. Please try again.')
    }
  }

  const submitOtp = async (code = otp) => {
    if (!challenge || code.length !== 6 || busy) return
    setError(null)
    setBusy(true)
    try {
      afterSignIn(await verifyOtp(normaliseMobile(mobile), challenge.requestId, code), 'You are signed in.')
    } catch (err) {
      setOtp('')
      handleSignInError(err, 'Could not verify the OTP.')
    }
  }

  // ------------------------------------------------------------ Password

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    reset()
    const id = identifier.trim()
    if (!id.includes('@') && !isValidMobile(id)) return setFieldError('Enter your email address or 10-digit mobile number.')
    if (id.includes('@') && !EMAIL_RE.test(id)) return setFieldError('Enter a valid email address.')
    if (!password) return setFieldError('Enter your password.')
    setBusy(true)
    try {
      afterSignIn(await authService.passwordLogin(id.includes('@') ? id : normaliseMobile(id), password), 'You are signed in.')
    } catch (err) {
      if (isApiError(err) && err.code === EMAIL_NOT_VERIFIED) setUnverifiedEmail(id)
      handleSignInError(err, 'Could not sign you in.')
    }
  }

  // ------------------------------------------------------------ Email sign-up

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    reset()
    if (!reg.firstName.trim()) return setFieldError('Enter your first name.')
    if (!EMAIL_RE.test(reg.email.trim())) return setFieldError('Enter a valid email address.')
    const weak = passwordProblem(reg.password)
    if (weak) return setFieldError(weak)
    setBusy(true)
    try {
      const email = reg.email.trim().toLowerCase()
      const r = await authService.register({ firstName: reg.firstName.trim(), lastName: reg.lastName.trim() || undefined, email, password: reg.password })
      setCheckEmail({ email, message: r.message })
      setStep('checkEmail')
      setBusy(false)
    } catch (err) {
      fail(err, 'Could not create your account.')
    }
  }

  const resendVerification = async (email: string) => {
    setBusy(true)
    try {
      const r = await authService.resendVerification(email)
      toast.success('Link sent', r.message)
    } catch (err) {
      toast.error('Could not send', isApiError(err) ? err.message : 'Please try again in a minute.')
    } finally {
      setBusy(false)
    }
  }

  // ------------------------------------------------------------ Social

  const onGoogle = async (credential: string) => {
    reset()
    setBusy(true)
    try {
      afterSignIn(await authService.google(credential), 'Signed in with Google.')
    } catch (err) {
      handleSignInError(err, 'Google sign-in failed.')
    }
  }

  const onFacebook = async () => {
    if (!options.facebook) return
    reset()
    try {
      const token = await facebookLogin(options.facebook)
      if (!token) return // closed the popup
      setBusy(true)
      afterSignIn(await authService.facebook(token), 'Signed in with Facebook.')
    } catch (err) {
      handleSignInError(err, 'Facebook sign-in failed.')
    }
  }

  // ------------------------------------------------------------ Name (first sign-in)

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (names.firstName.trim().length < 1) return setFieldError('Enter your first name.')
    if (names.email && !EMAIL_RE.test(names.email.trim())) return setFieldError('Enter a valid email address or leave it empty.')
    setFieldError(null)
    setBusy(true)
    try {
      await profileService.updateProfile({ firstName: names.firstName, lastName: names.lastName, email: names.email })
      toast.success(`Welcome to VIENTo, ${names.firstName.trim()}`, 'Your account is ready.')
      navigate(from, { replace: true })
    } catch (err) {
      fail(err, 'Could not save your name.')
    }
  }

  const hasSocial = !!options.google || !!options.facebook

  return (
    <div className="container-page flex justify-center py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-8">
          {step === 'start' && (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-900">
                <LogIn className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Sign in or create an account</h1>
              <p className="mt-2 text-sm text-slate-500">
                {hasSocial ? 'Continue with Google or Facebook, or use your mobile number.' : 'Use your mobile number to sign in or create an account.'}
              </p>

              {hasSocial && (
                <div className="mt-6 space-y-3">
                  {options.google && <GoogleButton clientId={options.google} onCredential={(c) => void onGoogle(c)} disabled={busy} />}
                  {options.facebook && <FacebookButton appId={options.facebook} onClick={() => void onFacebook()} disabled={busy} />}
                  <div className="flex items-center gap-3 pt-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                    <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
                  </div>
                </div>
              )}

              {options.password && (
                <div className="mt-6 grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-semibold" role="tablist" aria-label="Sign-in method">
                  {(
                    [
                      ['otp', 'Mobile OTP', Smartphone],
                      ['password', 'Password', KeyRound],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={method === id}
                      onClick={() => {
                        setMethod(id)
                        reset()
                      }}
                      className={cn('flex items-center justify-center gap-1.5 rounded-full px-3 py-2 transition', method === id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-900')}
                    >
                      <Icon className="h-4 w-4" aria-hidden /> {label}
                    </button>
                  ))}
                </div>
              )}

              {method === 'otp' || !options.password ? (
                <form onSubmit={requestOtp} noValidate className="mt-6 space-y-5">
                  <Field label="Mobile number" htmlFor="acct-mobile" error={fieldError ?? undefined}>
                    <div className="flex">
                      <span className="flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-600">+91</span>
                      <input
                        id="acct-mobile"
                        className="input rounded-l-none"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        placeholder="98765 43210"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        aria-invalid={fieldError ? true : undefined}
                        aria-describedby={fieldError ? 'acct-mobile-error' : undefined}
                      />
                    </div>
                  </Field>
                  {error && <ErrorBox message={error} />}
                  <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                    {busy ? <Spinner className="h-5 w-5" /> : <MessageSquareText className="h-5 w-5" aria-hidden />} Get OTP
                  </button>
                </form>
              ) : (
                <form onSubmit={submitPassword} noValidate className="mt-6 space-y-5">
                  <Field label="Email or mobile number" htmlFor="acct-identifier" error={fieldError && !fieldError.includes('password') ? fieldError : undefined}>
                    <input
                      id="acct-identifier"
                      className="input"
                      autoComplete="username"
                      placeholder="you@example.com or 98765 43210"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                  </Field>
                  <Field label="Password" htmlFor="acct-password" error={fieldError?.includes('password') ? fieldError : undefined}>
                    <PasswordInput id="acct-password" value={password} onChange={setPassword} show={showPassword} onToggle={() => setShowPassword((s) => !s)} autoComplete="current-password" />
                  </Field>
                  <div className="-mt-2 text-right">
                    <Link to="/forgot-password" state={{ email: identifier.includes('@') ? identifier.trim() : undefined }} className="text-sm font-semibold text-navy-700 hover:underline">
                      Forgot password?
                    </Link>
                  </div>
                  {error && <ErrorBox message={error} />}
                  {unverifiedEmail && (
                    <button type="button" className="btn btn-outline w-full" onClick={() => void resendVerification(unverifiedEmail)} disabled={busy}>
                      <MailCheck className="h-4 w-4" aria-hidden /> Send the verification link again
                    </button>
                  )}
                  <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                    {busy ? <Spinner className="h-5 w-5" /> : <LogIn className="h-5 w-5" aria-hidden />} Sign in
                  </button>
                </form>
              )}

              {options.password && (
                <p className="mt-6 text-center text-sm text-slate-600">
                  New to VIENTo?{' '}
                  <button
                    type="button"
                    className="font-semibold text-navy-700 hover:underline"
                    onClick={() => {
                      reset()
                      setStep('register')
                    }}
                  >
                    Create an account with email
                  </button>
                </p>
              )}
              <p className="mt-4 text-center text-xs text-slate-500">By continuing you agree to the VIENTo Terms of Use and Privacy Policy.</p>
            </>
          )}

          {step === 'register' && (
            <>
              <BackButton
                label="Back to sign in"
                onClick={() => {
                  reset()
                  setStep('start')
                }}
              />
              <span className="mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-900">
                <UserPlus className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Create your account</h1>
              <p className="mt-2 text-sm text-slate-500">We will email you a link to confirm your address.</p>
              <form onSubmit={submitRegister} noValidate className="mt-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="First name" htmlFor="reg-first" error={fieldError?.includes('first name') ? fieldError : undefined}>
                    <input id="reg-first" className="input" autoComplete="given-name" value={reg.firstName} onChange={(e) => setReg((r) => ({ ...r, firstName: e.target.value }))} />
                  </Field>
                  <Field label="Last name (optional)" htmlFor="reg-last">
                    <input id="reg-last" className="input" autoComplete="family-name" value={reg.lastName} onChange={(e) => setReg((r) => ({ ...r, lastName: e.target.value }))} />
                  </Field>
                </div>
                <Field label="Email" htmlFor="reg-email" error={fieldError?.includes('email') ? fieldError : undefined}>
                  <input id="reg-email" className="input" type="email" autoComplete="email" value={reg.email} onChange={(e) => setReg((r) => ({ ...r, email: e.target.value }))} />
                </Field>
                <Field
                  label="Password"
                  htmlFor="reg-password"
                  hint="At least 8 characters with a letter and a number."
                  error={fieldError && /characters|letter/.test(fieldError) ? fieldError : undefined}
                >
                  <PasswordInput id="reg-password" value={reg.password} onChange={(v) => setReg((r) => ({ ...r, password: v }))} show={showPassword} onToggle={() => setShowPassword((s) => !s)} autoComplete="new-password" />
                </Field>
                {error && <ErrorBox message={error} />}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                  {busy ? <Spinner className="h-5 w-5" /> : <UserPlus className="h-5 w-5" aria-hidden />} Create account
                </button>
              </form>
              {hasSocial && <p className="mt-5 text-center text-sm text-slate-500">You can also continue with Google or Facebook on the sign-in screen.</p>}
            </>
          )}

          {step === 'checkEmail' && checkEmail && (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <Mail className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Check your email</h1>
              <p className="mt-2 text-sm text-slate-600">{checkEmail.message}</p>
              <div className="mt-6 space-y-3">
                <button type="button" className="btn btn-outline w-full" onClick={() => void resendVerification(checkEmail.email)} disabled={busy}>
                  {busy ? <Spinner className="h-4 w-4" /> : <MailCheck className="h-4 w-4" aria-hidden />} Send the link again
                </button>
                <button
                  type="button"
                  className="btn btn-ghost w-full"
                  onClick={() => {
                    reset()
                    setMethod('password')
                    setIdentifier(checkEmail.email)
                    setStep('start')
                  }}
                >
                  Back to sign in
                </button>
              </div>
            </>
          )}

          {step === 'otp' && challenge && (
            <>
              <BackButton
                label="Change number"
                onClick={() => {
                  setStep('start')
                  setError(null)
                }}
              />
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Enter the OTP</h1>
              <p className="mt-2 text-sm text-slate-500">
                We sent a 6-digit code to <span className="font-semibold text-navy-900">{challenge.maskedMobile}</span>{challenge.channel === 'whatsapp' ? ' on WhatsApp' : ''}.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitOtp()
                }}
                noValidate
                className="mt-7 space-y-5"
              >
                <OtpInput value={otp} onChange={setOtp} onComplete={(c) => void submitOtp(c)} disabled={busy} invalid={!!error} />
                {error && <ErrorBox message={error} />}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy || otp.length !== 6}>
                  {busy ? <Spinner className="h-5 w-5" /> : <KeyRound className="h-5 w-5" aria-hidden />} Verify and continue
                </button>
              </form>

              <p className="mt-5 text-center text-sm text-slate-600">
                Did not get it?{' '}
                {resendIn > 0 ? (
                  <span className="text-slate-400">Resend in {resendIn}s</span>
                ) : (
                  <button type="button" className="font-semibold text-navy-700 hover:underline" onClick={() => void requestOtp()} disabled={busy}>
                    Resend OTP
                  </button>
                )}
              </p>

              {challenge.devOtp && <DevOtpHint otp={challenge.devOtp} onUse={() => void submitOtp(challenge.devOtp)} />}
            </>
          )}

          {step === 'name' && (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold-50 text-gold-700">
                <UserRound className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">What should we call you?</h1>
              <p className="mt-2 text-sm text-slate-500">You are signed in. Add your name so sellers and delivery partners know who to look for.</p>

              <form onSubmit={saveName} noValidate className="mt-7 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="First name" htmlFor="acct-first" error={fieldError?.includes('first name') ? fieldError : undefined}>
                    <input id="acct-first" className="input" autoComplete="given-name" value={names.firstName} onChange={(e) => setNames((n) => ({ ...n, firstName: e.target.value }))} autoFocus />
                  </Field>
                  <Field label="Last name (optional)" htmlFor="acct-last">
                    <input id="acct-last" className="input" autoComplete="family-name" value={names.lastName} onChange={(e) => setNames((n) => ({ ...n, lastName: e.target.value }))} />
                  </Field>
                </div>
                <Field label="Email (optional)" htmlFor="acct-email" error={fieldError?.includes('email') ? fieldError : undefined} hint="For order receipts and invoices.">
                  <input id="acct-email" className="input" type="email" autoComplete="email" value={names.email} onChange={(e) => setNames((n) => ({ ...n, email: e.target.value }))} />
                </Field>
                {error && <ErrorBox message={error} />}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                  {busy && <Spinner className="h-5 w-5" />} Continue
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={() => navigate(from, { replace: true })} disabled={busy}>
                  Skip for now
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Google's own button (required by Google), drawn into a div once the script has loaded. */
function GoogleButton({ clientId, onCredential, disabled }: { clientId: string; onCredential: (credential: string) => void; disabled?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  callback.current = onCredential
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    if (!box.current) return
    renderGoogleButton(box.current, clientId, (c) => callback.current(c)).catch((e: Error) => setFailed(e.message))
  }, [clientId])

  if (failed) return <p className="rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-500">{failed}</p>
  return <div ref={box} className={cn('flex min-h-[44px] justify-center', disabled && 'pointer-events-none opacity-60')} aria-label="Sign in with Google" />
}

function FacebookButton({ appId, onClick, disabled }: { appId: string; onClick: () => void; disabled?: boolean }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    prepareFacebook(appId).then(() => setReady(true), (e: Error) => setFailed(e.message))
  }, [appId])

  if (failed) return <p className="rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-500">{failed}</p>
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !ready}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#1877F2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-60"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="currentColor">
        <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07" />
      </svg>
      {ready ? 'Continue with Facebook' : 'Loading Facebook…'}
    </button>
  )
}

export function PasswordInput({
  id,
  value,
  onChange,
  show,
  onToggle,
  autoComplete,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  show: boolean
  onToggle: () => void
  autoComplete: string
}) {
  return (
    <div className="relative">
      <input id={id} className="input pr-11" type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 text-slate-500 hover:text-navy-900"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  )
}

function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy-900" onClick={onClick}>
      <ArrowLeft className="h-4 w-4" aria-hidden /> {label}
    </button>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
      {message}
    </p>
  )
}

/** Shown only while the API returns the code in the response (Otp:ExposeOtpInResponse = true, until SMS / WhatsApp delivery is live). */
export function DevOtpHint({ otp, onUse }: { otp: string; onUse: () => void }) {
  return (
    <div className="mt-6 rounded-xl border border-gold-200 bg-gold-50 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-gold-700">
        Your code: <span className="font-mono text-base tracking-widest text-navy-900">{otp}</span>
      </p>
      <p className="mt-1 text-xs text-gold-700">Shown here while SMS delivery is being set up.</p>
      <button type="button" className="btn btn-outline btn-sm mt-3" onClick={onUse}>
        Use this code
      </button>
    </div>
  )
}
