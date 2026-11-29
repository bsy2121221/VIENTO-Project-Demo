import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { hasRole, useSession, type SessionUser } from '@/lib/tokenStore'
import { authService, type OtpChallenge } from '@/services/authService'

export interface AdminSession {
  id: number
  name: string
  email: string
  roles: string[]
  permissions: string[]
}

interface AdminAuthState {
  session: AdminSession | null
  /** True until the session has been restored from the refresh cookie on page load. */
  loading: boolean
  /** Step 1: email + password. Resolves with the OTP challenge sent to the admin's mobile. */
  login: (email: string, password: string) => Promise<OtpChallenge>
  /** Step 2: the OTP. */
  verifyOtp: (requestId: string, otp: string) => Promise<SessionUser>
  logout: () => Promise<void>
}

const AdminAuthContext = createContext<AdminAuthState | null>(null)

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const state = useSession()
  const admin = hasRole(state.user, 'Admin', 'SuperAdmin') ? state.user : null

  const value = useMemo<AdminAuthState>(
    () => ({
      session: admin
        ? { id: admin.id, name: admin.displayName, email: admin.email ?? '', roles: admin.roles, permissions: admin.permissions }
        : null,
      loading: state.status === 'loading',
      login: authService.adminLogin,
      verifyOtp: authService.adminVerifyOtp,
      logout: () => authService.logout(),
    }),
    [admin, state.status],
  )

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider')
  return ctx
}
