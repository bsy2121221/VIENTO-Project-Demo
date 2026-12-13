// Customer sign-in: mobile + OTP, password (email or mobile), email sign-up, Google or Facebook. Admin: email + password + OTP.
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

/** A confirmation text from the API (e.g. "We have sent a link to ..."). */
export interface MessageResponse {
  message: string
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

  /** Customer / seller sign-in with a password. identifier = login email or 10-digit mobile number. */
  async passwordLogin(identifier: string, password: string): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/password/login', { identifier, password }, noRetry))
  },

  /** Email sign-up. The API emails a verification link; sign-in works once it is opened. */
  register: (body: { firstName: string; lastName?: string; email: string; password: string }) =>
    apiClient.post<MessageResponse>('/auth/register', body, noRetry),

  /** Opens the verification link (/verify-email?token=...) and signs the user in. */
  async verifyEmail(token: string): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/email/verify', { token }, noRetry))
  },

  resendVerification: (email: string) => apiClient.post<MessageResponse>('/auth/email/resend-verification', { email }, noRetry),

  /** Emails a reset link. The answer is the same whether or not the email is registered. */
  forgotPassword: (email: string) => apiClient.post<MessageResponse>('/auth/password/forgot', { email }, noRetry),

  resetPassword: (token: string, newPassword: string) =>
    apiClient.post<MessageResponse>('/auth/password/reset', { token, newPassword }, noRetry),

  /** Signed in: set a first password (no currentPassword) or change it. */
  async changePassword(newPassword: string, currentPassword?: string): Promise<MessageResponse> {
    const r = await apiClient.post<MessageResponse>('/auth/password/change', { currentPassword, newPassword })
    tokenStore.updateUser({ hasPassword: true })
    return r
  },

  /** Google Identity Services ID token ("credential"). */
  async google(idToken: string): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/google', { idToken }, noRetry))
  },

  /** Facebook SDK user access token. */
  async facebook(accessToken: string): Promise<SessionUser> {
    return signIn(await apiClient.post<AuthResponse>('/auth/facebook', { accessToken }, noRetry))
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
