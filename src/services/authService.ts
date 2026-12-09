// Real API (Phase 1). Customer sign-in is mobile + OTP; admin sign-in is email + password + OTP.
// Endpoints: POST /api/v1/auth/otp/send, /otp/verify, /refresh, /logout, /admin/login, /admin/login/verify-otp
import { apiClient, type AuthResponse } from '@/lib/apiClient'
import { tokenStore, type SessionUser } from '@/lib/tokenStore'

/** Returned after an OTP is sent (OtpChallengeResponse in the API). */
export interface OtpChallenge {
  requestId: string
  expiresAtUtc: string
  resendAfterSeconds: number
  /** e.g. "+91 98XXXXXX10" */
  maskedMobile: string
  /** Where the code was sent: "sms" or "whatsapp" (admin setting otp.whatsappEnabled). */
  channel?: "sms" | "whatsapp"
  /** Development only: the OTP itself, so the flow can be tested without SMS. */
  devOtp?: string
}

/** Why the OTP is sent (OtpPurpose in the API). */
export type OtpPurpose = 'customerLogin' | 'sellerSignup' | 'sellerLogin'

const noRetry = { retryOn401: false } as const

const signIn = (data: AuthResponse): SessionUser => {
  tokenStore.setSession(data.accessToken, data.expiresAtUtc, data.user)
  return data.user
}

export const authService = {
  /**
   * Step 1: sends an OTP. Works for both new and existing numbers.
   * purpose 'sellerSignup' starts (or continues) a seller application; 'sellerLogin' is for existing sellers only.
   */
  sendOtp: (mobile: string, purpose: OtpPurpose = 'customerLogin') =>
    apiClient.post<OtpChallenge>('/auth/otp/send', { mobile, purpose }, noRetry),

  /** Step 2: verifies the OTP. A new number gets an account automatically (user.isNewUser); seller purposes also create the seller account. */
  async verifyOtp(mobile: string, requestId: string, otp: string, purpose: OtpPurpose = 'customerLogin'): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/otp/verify', { mobile, purpose, requestId, otp }, noRetry))
  },

  /** Admin step 1: email + password. Sends an OTP to the admin's registered mobile. */
  adminLogin: (email: string, password: string) =>
    apiClient.post<OtpChallenge>('/auth/admin/login', { email, password }, noRetry),

  /** Admin step 2: the OTP from the registered mobile. */
  async adminVerifyOtp(requestId: string, otp: string): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/admin/login/verify-otp', { requestId, otp }, noRetry))
  },

  /** Signs out on the server (revokes the refresh cookie) and clears the in-memory session. */
  async logout(allDevices = false): Promise<void> {
    try {
      await apiClient.post<void>('/auth/logout', undefined, { ...noRetry, query: { allDevices } })
    } finally {
      tokenStore.clear()
    }
  },

  /** Called once at start-up: restores the session from the refresh cookie, if there is one. */
  async restore(): Promise<void> {
    if (!(await apiClient.refreshSession())) tokenStore.clear()
  },
}
