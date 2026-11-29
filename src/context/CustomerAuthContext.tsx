import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { PageLoader } from '@/components/ui'
import { hasRole, useSession, type SessionUser } from '@/lib/tokenStore'
import { authService, type OtpChallenge } from '@/services/authService'

/** The signed-in customer, in the shape the existing pages use. */
export interface CustomerUser {
  id: number
  /** Full name, or the masked mobile number until a name is saved. */
  name: string
  email: string
  /** 10-digit mobile number. */
  phone: string
  isProfileComplete: boolean
}

interface CustomerAuthState {
  user: CustomerUser | null
  /** True until the session has been restored from the refresh cookie on page load. */
  loading: boolean
  sendOtp: (mobile: string) => Promise<OtpChallenge>
  verifyOtp: (mobile: string, requestId: string, otp: string) => Promise<SessionUser>
  logout: () => Promise<void>
}

const CustomerAuthContext = createContext<CustomerAuthState | null>(null)

const toCustomer = (u: SessionUser): CustomerUser => ({
  id: u.id,
  name: u.displayName,
  email: u.email ?? '',
  phone: u.mobile,
  isProfileComplete: u.isProfileComplete,
})

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const customer = hasRole(session.user, 'Customer') ? session.user : null

  const value = useMemo<CustomerAuthState>(
    () => ({
      user: customer ? toCustomer(customer) : null,
      loading: session.status === 'loading',
      sendOtp: authService.sendOtp,
      verifyOtp: authService.verifyOtp,
      logout: () => authService.logout(),
    }),
    [customer, session.status],
  )

  return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>
}

export const useCustomerAuth = () => {
  const ctx = useContext(CustomerAuthContext)
  if (!ctx) throw new Error('useCustomerAuth must be used inside CustomerAuthProvider')
  return ctx
}

/** Sends signed-out visitors to /login and brings them back afterwards. Waits while the session is restoring. */
export function RequireCustomer({ children }: { children: ReactNode }) {
  const { user, loading } = useCustomerAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}
