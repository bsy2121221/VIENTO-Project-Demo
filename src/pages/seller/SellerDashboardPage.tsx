import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BadgeCheck, ClipboardList, LogOut, PackagePlus, Receipt, Store, Wallet } from 'lucide-react'
import { ErrorState, PageLoader } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { apiClient } from '@/lib/apiClient'
import { isApiError } from '@/lib/apiError'
import { formatDate } from '@/lib/format'
import { authService } from '@/services/authService'
import type { SellerStatus } from '@/services/sellerOnboardingService'

interface SellerDashboard {
  sellerCode: string
  storeName?: string
  slug?: string
  logoUrl?: string
  status: SellerStatus
  approvedAt?: string
}

/* ======================================================================
   /seller/dashboard: home of an approved seller. The API lets only approved
   sellers in (checked in the database), so anyone else goes to onboarding.
   ====================================================================== */

const COMING = [
  { icon: PackagePlus, title: 'Products', text: 'Add products, variants, photos and stock.', phase: 'Phase 3' },
  { icon: Receipt, title: 'Orders', text: 'Accept, pack and ship your orders.', phase: 'Phase 5' },
  { icon: Wallet, title: 'Payouts', text: 'Settlements and your ledger.', phase: 'Phase 7' },
]

export default function SellerDashboardPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<SellerDashboard | null>(null)
  const [notApproved, setNotApproved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setError(null)
    try {
      setData(await apiClient.get<SellerDashboard>('/seller/dashboard'))
    } catch (e) {
      if (isApiError(e) && e.status === 403) setNotApproved(true)
      else setError(isApiError(e) ? e.message : 'Could not load your dashboard.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  if (notApproved) return <Navigate to="/seller/onboarding" replace />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <PageLoader label="Loading your dashboard…" />

  const signOut = async () => {
    await authService.logout()
    toast.success('Signed out', 'See you again soon.')
    navigate('/')
  }

  return (
    <div className="container-page py-8 lg:py-10">
      <div className="card flex flex-wrap items-center gap-5 p-6">
        <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
          {data.logoUrl ? <img src={data.logoUrl} alt="" className="h-full w-full object-cover" /> : <Store className="h-8 w-8 text-slate-400" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-fuchsia-700 uppercase">Seller dashboard</p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{data.storeName ?? 'Your store'}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <BadgeCheck className="h-4 w-4" aria-hidden /> Approved{data.approvedAt ? ` on ${formatDate(data.approvedAt)}` : ''}
            </span>
            · Seller ID <span className="font-mono font-semibold text-navy-900">{data.sellerCode}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/seller/onboarding" className="btn btn-outline">
            <ClipboardList className="h-4 w-4" aria-hidden /> My application
          </Link>
          <button type="button" className="btn btn-outline text-red-600" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        {COMING.map(({ icon: Icon, title, text, phase }) => (
          <div key={title} className="card p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-900">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
            <p className="mt-3 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Coming in {phase}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
