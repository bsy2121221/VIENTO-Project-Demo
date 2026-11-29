import { hasRole, type SessionUser } from './tokenStore'

/**
 * One login for everyone: where a signed-in user belongs, decided by the roles their number is registered with.
 *   Admin / SuperAdmin → /admin (admins only get a session from the admin login: email + password + OTP)
 *   Seller             → /seller/dashboard once approved, otherwise /seller/onboarding
 *   Customer           → null (stay on the store / go back to the page they came from)
 */
export function homeFor(user: SessionUser | null): string | null {
  if (!user) return null
  if (hasRole(user, 'Admin', 'SuperAdmin')) return '/admin'
  if (hasRole(user, 'Seller')) return sellerHome(user)
  return null
}

export const sellerHome = (user: SessionUser) => (user.sellerStatus === 'approved' ? '/seller/dashboard' : '/seller/onboarding')

/** Error code the API returns when an admin's number is used on a mobile-OTP page. */
export const USE_ADMIN_LOGIN = 'Identity.UseAdminLogin'
