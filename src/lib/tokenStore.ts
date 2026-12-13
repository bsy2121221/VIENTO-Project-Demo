import { useSyncExternalStore } from 'react'

/**
 * The signed-in session, kept in memory only (never localStorage), so an injected script cannot read a
 * long-lived credential from storage.
 *
 * The refresh token lives in an httpOnly cookie set by the API. After a page reload the access token is gone;
 * `authService.restore()` runs once at start-up and gets a new one from that cookie. Until it finishes,
 * `status` is "loading" so protected pages wait instead of redirecting to sign-in.
 */

/** The signed-in user as returned by the API (SessionUser). */
export interface SessionUser {
  id: number
  /** 10-digit mobile number; empty for Google / Facebook / email accounts that have not added one. */
  mobile: string
  firstName?: string
  lastName?: string
  displayName: string
  email?: string
  roles: string[]
  permissions: string[]
  isProfileComplete: boolean
  /** The account has a password (Account > Password shows "Change" instead of "Set"). */
  hasPassword?: boolean
  /** The account has a verified mobile number. */
  hasMobile?: boolean
  isNewUser: boolean
  /** Set when the user has a seller account (any status). */
  sellerCode?: string
  sellerStatus?: SellerStatus
}

/** Seller account status (SellerStatus in the API). */
export type SellerStatus = 'draft' | 'submitted' | 'underReview' | 'actionRequired' | 'approved' | 'rejected' | 'suspended'

export interface SessionState {
  status: 'loading' | 'ready'
  user: SessionUser | null
}

let accessToken: string | null = null
let expiresAt = 0
let state: SessionState = { status: 'loading', user: null }
const listeners = new Set<() => void>()

const emit = (next: SessionState) => {
  state = next
  listeners.forEach((l) => l())
}

export const tokenStore = {
  /** Current access token, or null if missing or about to expire (30 s early so no request leaves with a dying token). */
  get(): string | null {
    return accessToken && Date.now() < expiresAt - 30_000 ? accessToken : null
  },

  /** Stores a new access token and the user it belongs to. */
  setSession(token: string, expiresAtUtc: string, user: SessionUser) {
    accessToken = token
    expiresAt = new Date(expiresAtUtc).getTime()
    emit({ status: 'ready', user })
  },

  /** Updates the cached user (e.g. after the profile name changes) without touching the token. */
  updateUser(patch: Partial<SessionUser>) {
    if (state.user) emit({ ...state, user: { ...state.user, ...patch } })
  },

  /** Signed out (or the session could not be restored). */
  clear() {
    accessToken = null
    expiresAt = 0
    emit({ status: 'ready', user: null })
  },

  snapshot: (): SessionState => state,

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

/** React hook: re-renders when the user signs in, out, or the session finishes restoring. */
export const useSession = (): SessionState => useSyncExternalStore(tokenStore.subscribe, tokenStore.snapshot)

export const hasRole = (user: SessionUser | null, ...roles: string[]) => !!user && user.roles.some((r) => roles.includes(r))
