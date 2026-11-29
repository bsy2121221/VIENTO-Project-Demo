// Real API (Phase 1). The signed-in user's profile and address book, plus the masters used by address forms.
// Endpoints: /api/v1/me/profile, /api/v1/me/addresses, /api/v1/masters/states, /api/v1/pincodes/{pin}
import { apiClient } from '@/lib/apiClient'
import { tokenStore } from '@/lib/tokenStore'

export type Gender = 'male' | 'female' | 'other' | 'preferNotToSay'
export type AddressLabel = 'home' | 'work' | 'other'

export interface Profile {
  userId: number
  mobile: string
  firstName?: string
  lastName?: string
  gender?: Gender
  /** yyyy-MM-dd */
  dateOfBirth?: string
  email?: string
  alternateMobile?: string
  profileImageUrl?: string
  isProfileComplete: boolean
  memberSince: string
  rowVersion?: string
}

export interface ProfileInput {
  firstName: string
  lastName?: string
  gender?: Gender | null
  dateOfBirth?: string | null
  email?: string | null
  alternateMobile?: string | null
  rowVersion?: string
}

export interface Address {
  id: number
  label: AddressLabel
  contactName: string
  contactMobile: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  stateId: number
  stateName: string
  stateCode: string
  pincode: string
  countryCode: string
  isDefault: boolean
  rowVersion: string
}

export interface AddressInput {
  label: AddressLabel
  contactName: string
  contactMobile: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  stateId: number
  pincode: string
  isDefault: boolean
  rowVersion?: string
}

export interface IndianState {
  id: number
  code: string
  name: string
  gstStateCode?: string
  isUnionTerritory: boolean
}

export interface PincodeInfo {
  pincode: string
  city: string
  district: string
  stateId: number
  stateName: string
  stateCode: string
  isServiceable: boolean
  isCodAvailable: boolean
}

let statesCache: Promise<IndianState[]> | null = null

const blankToNull = (v?: string | null) => (v && v.trim() ? v.trim() : null)

export const profileService = {
  getProfile: () => apiClient.get<Profile>('/me/profile'),

  /** Saves the profile and updates the name shown in the header. */
  async updateProfile(input: ProfileInput): Promise<Profile> {
    const profile = await apiClient.put<Profile>('/me/profile', {
      ...input,
      lastName: blankToNull(input.lastName),
      email: blankToNull(input.email),
      alternateMobile: blankToNull(input.alternateMobile),
      dateOfBirth: blankToNull(input.dateOfBirth),
      gender: input.gender || null,
    })
    const displayName = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
    tokenStore.updateUser({
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      displayName: displayName || tokenStore.snapshot().user?.displayName,
      isProfileComplete: profile.isProfileComplete,
    })
    return profile
  },

  listAddresses: () => apiClient.get<Address[]>('/me/addresses'),
  createAddress: (input: AddressInput) => apiClient.post<Address>('/me/addresses', input),
  updateAddress: (id: number, input: AddressInput) => apiClient.put<Address>(`/me/addresses/${id}`, input),
  deleteAddress: (id: number) => apiClient.delete(`/me/addresses/${id}`),
  /** Returns the updated list. */
  setDefaultAddress: (id: number) => apiClient.post<Address[]>(`/me/addresses/${id}/default`),

  /** States and union territories of India. Cached for the page lifetime. */
  states(): Promise<IndianState[]> {
    statesCache ??= apiClient.get<IndianState[]>('/masters/states').catch((e) => {
      statesCache = null
      throw e
    })
    return statesCache
  },

  /** City/state for a PIN code, or null if the PIN is not in the master yet. */
  async lookupPincode(pincode: string): Promise<PincodeInfo | null> {
    try {
      return await apiClient.get<PincodeInfo>(`/pincodes/${pincode}`)
    } catch (e) {
      if (e instanceof Error && 'status' in e && (e as { status: number }).status === 404) return null
      throw e
    }
  },
}
