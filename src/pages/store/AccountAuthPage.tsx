import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, KeyRound, MessageSquareText, Smartphone, UserRound } from 'lucide-react'
import { Field, Spinner } from '@/components/ui'
import { OtpInput, useCountdown } from '@/components/auth/OtpInput'
import { useCustomerAuth } from '@/context/CustomerAuthContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { USE_ADMIN_LOGIN, homeFor } from '@/lib/sessionHome'
import { useSession } from '@/lib/tokenStore'
import { profileService } from '@/services/profileService'
import type { OtpChallenge } from '@/services/authService'

type Step = 'mobile' | 'otp' | 'name'

const normaliseMobile = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, '')
const isValidMobile = (v: string) => /^[6-9]\d{9}$/.test(normaliseMobile(v))
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * One screen for both sign-in and sign-up (mobile + OTP, no password).
 * A new number gets an account on verify; the user is then asked for their name once.
 */
export default function AccountAuthPage() {
  const { user, loading, sendOtp, verifyOtp } = useCustomerAuth()
  const session = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/orders'

  const [step, setStep] = useState<Step>('mobile')
  const [mobile, setMobile] = useState('')
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [otp, setOtp] = useState('')
  const [names, setNames] = useState({ firstName: '', lastName: '', email: '' })
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resendIn = useCountdown(challenge?.resendAfterSeconds ?? 0, challenge?.requestId)

  if (loading) return null
  // One login: admins and sellers who are already signed in go to their own home, not the store login.
  const home = homeFor(session.user)
  if (home && step !== 'name' && !busy) return <Navigate to={home} replace />
  if (user && step !== 'name' && !busy) return <Navigate to={from} replace />

  const fail = (err: unknown, fallback: string) => {
    setError(isApiError(err) || err instanceof Error ? err.message : fallback)
    setBusy(false)
  }

  const requestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setError(null)
    if (!isValidMobile(mobile)) {
      setFieldError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    setFieldError(null)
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
      const u = await verifyOtp(normaliseMobile(mobile), challenge.requestId, code)
      // A seller's number signs in as the seller: straight to the seller dashboard / application.
      const home = homeFor(u)
      if (home) {
        toast.success(`Welcome back${u.firstName ? `, ${u.firstName}` : ''}`, 'Signed in to your seller account.')
        navigate(home, { replace: true })
        return
      }
      if (!u.isProfileComplete) {
        setStep('name')
        setBusy(false)
        return
      }
      toast.success(`Welcome back, ${u.firstName ?? 'there'}`, 'You are signed in.')
      navigate(from, { replace: true })
    } catch (err) {
      setOtp('')
      if (isApiError(err) && err.code === USE_ADMIN_LOGIN) {
        toast.info('Admin account', 'Please sign in with your admin email and password.')
        navigate('/admin/login', { replace: true, state: { notice: err.message } })
        return
      }
      fail(err, 'Could not verify the OTP.')
    }
  }

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (names.firstName.trim().length < 1) {
      setFieldError('Enter your first name.')
      return
    }
    if (names.email && !EMAIL_RE.test(names.email.trim())) {
      setFieldError('Enter a valid email address or leave it empty.')
      return
    }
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

  return (
    <div className="container-page flex justify-center py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-8">
          {step === 'mobile' && (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-900">
                <Smartphone className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Sign in or create an account</h1>
              <p className="mt-2 text-sm text-slate-500">Enter your mobile number. We will send you a one-time password. No password to remember.</p>

              <form onSubmit={requestOtp} noValidate className="mt-7 space-y-5">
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
                      autoFocus
                    />
                  </div>
                </Field>
                {error && <ErrorBox message={error} />}
                <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
                  {busy ? <Spinner className="h-5 w-5" /> : <MessageSquareText className="h-5 w-5" aria-hidden />} Get OTP
                </button>
              </form>
              <p className="mt-6 text-center text-xs text-slate-500">By continuing you agree to the VIENTo Terms of Use and Privacy Policy.</p>
            </>
          )}

          {step === 'otp' && challenge && (
            <>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy-900"
                onClick={() => {
                  setStep('mobile')
                  setError(null)
                }}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Change number
              </button>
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
              <p className="mt-2 text-sm text-slate-500">Your number is verified. Add your name so sellers and delivery partners know who to look for.</p>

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

function ErrorBox({ message }: { message: string }) {
  return (
    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
      {message}
    </p>
  )
}

/** Shown only when the API runs in Development with Otp:ExposeOtpInResponse = true. */
export function DevOtpHint({ otp, onUse }: { otp: string; onUse: () => void }) {
  return (
    <div className="mt-6 rounded-xl border border-gold-200 bg-gold-50 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-gold-700">
        <span className="demo-badge">Dev</span> Test OTP: <span className="font-mono text-base tracking-widest text-navy-900">{otp}</span>
      </p>
      <p className="mt-1 text-xs text-gold-700">Shown because the API runs in Development. The SMS text is also in the API console.</p>
      <button type="button" className="btn btn-outline btn-sm mt-3" onClick={onUse}>
        Use this code
      </button>
    </div>
  )
}
