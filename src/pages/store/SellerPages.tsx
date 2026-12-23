import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BadgeCheck, FileCheck2, IndianRupee, KeyRound, MapPin, MessageSquareText, Rocket, ShieldCheck, Smartphone, Store, Truck, Users } from 'lucide-react'
import ProductBrowser from '@/components/product/ProductBrowser'
import { SellerAvatar, tint } from '@/components/marketplace'
import { Breadcrumbs, EmptyState, ErrorState, Field, PageLoader, Spinner } from '@/components/ui'
import { OtpInput, useCountdown } from '@/components/auth/OtpInput'
import { DevOtpHint } from '@/pages/store/AccountAuthPage'
import { toShop, useCatalog, useLookups } from '@/context/StoreContext'
import { catalogService } from '@/services/catalogService'
import type { Shop } from '@/types'
import { useToast } from '@/context/ToastContext'
import { hasRole, useSession } from '@/lib/tokenStore'
import { isApiError } from '@/lib/apiError'
import { useSeo } from '@/lib/seo'
import { USE_ADMIN_LOGIN, sellerHome } from '@/lib/sessionHome'
import { authService, type OtpChallenge } from '@/services/authService'
import { SELLER_STATUS_TEXT } from '@/services/sellerOnboardingService'
import { formatDate } from '@/lib/format'

/* ======================================================================
   /sell: marketing page + OTP-first seller sign-up (then the onboarding wizard)
   ====================================================================== */

/** Standard commission shown on the marketing page (category rates are set by the admin). */
const DEFAULT_COMMISSION = 10

const STEPS = [
  { icon: Smartphone, title: 'Verify your mobile', text: 'Sign up with a one-time password. No password to remember.' },
  { icon: FileCheck2, title: 'Complete KYC', text: 'Business, GST/PAN, pickup address, bank and documents. Save and continue any time.' },
  { icon: BadgeCheck, title: 'Get approved', text: 'Our team reviews your application, usually within 2 working days.' },
  { icon: Rocket, title: 'Start selling', text: 'List your products, receive orders and get paid to your bank.' },
]

const PERKS = [
  { icon: Users, title: 'Customers across India', color: '#db2777' },
  { icon: IndianRupee, title: `${DEFAULT_COMMISSION}% standard commission`, color: '#9333ea' },
  { icon: Truck, title: 'Shipping support', color: '#2563eb' },
  { icon: Store, title: 'Your own shop page', color: '#ea580c' },
]

const normaliseMobile = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, '')
const isValidMobile = (v: string) => /^[6-9]\d{9}$/.test(normaliseMobile(v))

export function SellPage() {
  useSeo({ title: 'Sell on Vientobazar', description: 'Start selling to customers across India. Simple OTP sign-up, weekly payouts and shipping support.' })
  const { categories } = useCatalog()
  const session = useSession()
  const seller = hasRole(session.user, 'Seller') && session.user?.sellerCode ? session.user : null

  return (
    <div>
      {/* Hero */}
      <section className="bg-rainbow relative overflow-hidden text-white">
        <div className="absolute -top-32 -left-20 h-96 w-96 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -right-24 -bottom-40 h-96 w-96 rounded-full bg-white/10" aria-hidden />
        <div className="container-page relative py-14 lg:py-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-bold tracking-wider uppercase">
            <Store className="h-3.5 w-3.5" aria-hidden /> VIENTo for sellers
          </p>
          <h1 className="mt-5 max-w-2xl text-4xl leading-[1.1] font-extrabold text-white sm:text-5xl">Grow your business on India's colourful marketplace</h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">List your products in {categories.length}+ categories and reach new customers. No setup fee. Pay a small commission only when you sell.</p>
          <ul className="mt-8 flex flex-wrap gap-3">
            {PERKS.map(({ icon: Icon, title }) => (
              <li key={title} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur">
                <Icon className="h-4 w-4" aria-hidden /> {title}
              </li>
            ))}
          </ul>
          {seller ? (
            <Link to={sellerHome(seller)} className="btn btn-lg mt-8 rounded-full bg-white font-bold text-navy-900 hover:bg-white/90">
              {seller.sellerStatus === 'approved' ? 'Go to seller dashboard' : 'Continue your application'} <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          ) : (
            <a href="#apply" className="btn btn-lg mt-8 rounded-full bg-white font-bold text-navy-900 hover:bg-white/90">
              Start selling
            </a>
          )}
        </div>
      </section>

      {/* Steps */}
      <section className="container-page py-14" aria-labelledby="steps-heading">
        <h2 id="steps-heading" className="text-center text-2xl font-extrabold sm:text-3xl">
          Start selling in 4 simple steps
        </h2>
        <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text: body }, i) => (
            <li key={title} className="card relative p-6">
              <span className="absolute top-5 right-5 text-4xl font-extrabold text-slate-100">{i + 1}</span>
              <span className="flex h-12 w-12 items-center justify-center rounded-xl text-white" style={{ backgroundColor: PERKS[i].color }}>
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Start / continue */}
      <section id="apply" className="scroll-mt-32 bg-slate-50 py-14" aria-labelledby="apply-heading">
        <div className="container-page max-w-xl">
          {seller ? (
            <div className="card p-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-8 w-8" aria-hidden />
              </span>
              <h2 id="apply-heading" className="mt-4 text-2xl font-extrabold">
                Welcome back{seller.firstName ? `, ${seller.firstName}` : ''}
              </h2>
              <p className="mt-2 text-slate-600">
                Seller ID <span className="font-mono font-semibold text-navy-900">{seller.sellerCode}</span>
                {seller.sellerStatus && (
                  <>
                    {' '}
                    · Status <strong>{SELLER_STATUS_TEXT[seller.sellerStatus]}</strong>
                  </>
                )}
              </p>
              <Link to={sellerHome(seller)} className="btn btn-primary btn-lg mt-6 rounded-full">
                {seller.sellerStatus === 'approved' ? 'Go to seller dashboard' : seller.sellerStatus === 'draft' || seller.sellerStatus === 'actionRequired' ? 'Continue your application' : 'View application status'}
                <ArrowRight className="h-5 w-5" aria-hidden />
              </Link>
            </div>
          ) : (
            <SellerOtpCard />
          )}
        </div>
      </section>
    </div>
  )
}

/** OTP-first seller sign-up. The same form also signs an existing seller back in. */
function SellerOtpCard() {
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState<'mobile' | 'otp'>('mobile')
  const [mobile, setMobile] = useState('')
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resendIn = useCountdown(challenge?.resendAfterSeconds ?? 0, challenge?.requestId)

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
      setChallenge(await authService.sendOtp(normaliseMobile(mobile), 'sellerSignup'))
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
      const user = await authService.verifyOtp(normaliseMobile(mobile), challenge.requestId, code, 'sellerSignup')
      toast.success(user.sellerStatus === 'draft' && user.isNewUser ? 'Mobile verified' : 'Welcome back', `Seller ID ${user.sellerCode ?? ''}`)
      navigate(sellerHome(user))
    } catch (err) {
      setOtp('')
      if (isApiError(err) && err.code === USE_ADMIN_LOGIN) {
        toast.info('Admin account', 'Please sign in with your admin email and password.')
        navigate('/admin/login', { state: { notice: err.message } })
        return
      }
      fail(err, 'Could not verify the OTP.')
    }
  }

  return (
    <div className="card p-6 sm:p-10">
      {step === 'mobile' ? (
        <>
          <h2 id="apply-heading" className="text-2xl font-extrabold">
            Register as a seller
          </h2>
          <p className="mt-1 text-sm text-slate-500">Start with your mobile number. Already started? Use the same number to continue where you left off.</p>
          <form onSubmit={requestOtp} noValidate className="mt-7 space-y-5">
            <Field label="Mobile number" htmlFor="sell-mobile" error={fieldError ?? undefined}>
              <div className="flex">
                <span className="flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-600">+91</span>
                <input
                  id="sell-mobile"
                  className="input rounded-l-none"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? 'sell-mobile-error' : undefined}
                />
              </div>
            </Field>
            {error && <ErrorBox message={error} />}
            <button type="submit" className="bg-rainbow btn btn-lg w-full rounded-full font-bold text-white" disabled={busy}>
              {busy ? <Spinner className="h-5 w-5" /> : <MessageSquareText className="h-5 w-5" aria-hidden />} Get OTP
            </button>
          </form>
          <p className="mt-4 text-center text-xs text-slate-500">Keep your GSTIN (or enrolment ID), PAN, bank details and a cancelled cheque handy.</p>
        </>
      ) : (
        challenge && (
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
            <h2 id="apply-heading" className="mt-5 text-2xl font-extrabold">
              Enter the OTP
            </h2>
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
              <OtpInput value={otp} onChange={setOtp} onComplete={(c) => void submitOtp(c)} disabled={busy} invalid={!!error} idPrefix="sell-otp" />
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
        )
      )}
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

/* ======================================================================
   /sellers/:slug: public shop page for an approved seller
   ====================================================================== */

export function SellerShopPage() {
  const { slug = '' } = useParams()
  const lookups = useLookups()
  const [shop, setShop] = useState<Shop | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setNotFound(false)
    catalogService
      .shop(slug)
      .then((s) => !cancelled && setShop(toShop(s)))
      .catch((e) => {
        if (cancelled) return
        if (isApiError(e) && e.status === 404) setNotFound(true)
        else setError(isApiError(e) ? e.message : 'Unable to load this shop.')
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [slug, attempt])

  useSeo(
    loading
      ? null
      : shop
        ? {
            title: shop.shopName,
            description: shop.description || `Shop products from ${shop.shopName} on Vientobazar.`,
            canonicalPath: `/sellers/${shop.slug}`,
            image: shop.logoUrl,
          }
        : notFound
          ? { title: 'Shop not found', noindex: true }
          : null,
  )

  if (loading) return <PageLoader label="Loading shop…" />
  if (error) return <ErrorState message={error} onRetry={() => setAttempt((a) => a + 1)} />
  if (notFound || !shop)
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<Store className="h-8 w-8" />}
          title="Shop not found"
          description="This seller may not be active on VIENTo right now."
          action={
            <Link to="/products" className="btn btn-primary">
              Browse all products
            </Link>
          }
        />
      </div>
    )

  const productCount = lookups.shop(shop.slug)?.liveProductCount
  const place = [shop.city, shop.state].filter(Boolean).join(', ')

  return (
    <div>
      <div className="border-b border-slate-200" style={{ background: `linear-gradient(120deg, ${tint(shop.color, 0.16)} 0%, ${tint(shop.color, 0.04)} 55%, #fff 100%)` }}>
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Sellers' }, { label: shop.shopName }]} />
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <SellerAvatar seller={shop} size="lg" />
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-2 text-3xl font-extrabold">
                {shop.shopName}
                {shop.isOfficial && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700 ring-1 ring-sky-200">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Official store
                  </span>
                )}
              </h1>
              {shop.description && <p className="mt-1 max-w-2xl text-slate-600">{shop.description}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                {place && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" aria-hidden /> {place}
                  </span>
                )}
                {productCount !== undefined && (
                  <span>
                    {productCount} product{productCount === 1 ? '' : 's'}
                  </span>
                )}
                {shop.approvedAt && <span>Selling since {formatDate(shop.approvedAt)}</span>}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        <ProductBrowser key={shop.slug} seller={shop.slug} searchBox />
      </div>
    </div>
  )
}
