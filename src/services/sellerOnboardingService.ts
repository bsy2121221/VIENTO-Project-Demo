// Real API (Phase 2). The signed-in seller's own onboarding wizard.
// Endpoints: /api/v1/seller/onboarding (GET, PUT personal|business|addresses|bank|store|agreement,
//            POST documents|store/logo|submit, DELETE documents/{id}), /api/v1/seller/dashboard
import { apiClient } from '@/lib/apiClient'
import { tokenStore, type SellerStatus } from '@/lib/tokenStore'

export type { SellerStatus }
export type OnboardingStep =
  | 'mobileVerified'
  | 'personalDetails'
  | 'businessDetails'
  | 'pickupAddress'
  | 'bankAccount'
  | 'storeProfile'
  | 'documents'
  | 'agreement'
export type BusinessType = 'individual' | 'proprietorship' | 'partnership' | 'llp' | 'privateLimited' | 'publicLimited' | 'other'
export type SellerDocumentType = 'gstCertificate' | 'panCard' | 'cancelledCheque' | 'addressProof' | 'other'
export type DocumentStatus = 'pending' | 'approved' | 'rejected'
export type BankAccountType = 'savings' | 'current'

export const SELLER_STATUS_TEXT: Record<SellerStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  underReview: 'Under review',
  actionRequired: 'Action required',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

export const BUSINESS_TYPES: Array<{ value: BusinessType; label: string }> = [
  { value: 'individual', label: 'Individual' },
  { value: 'proprietorship', label: 'Sole proprietorship' },
  { value: 'partnership', label: 'Partnership firm' },
  { value: 'llp', label: 'LLP' },
  { value: 'privateLimited', label: 'Private limited company' },
  { value: 'publicLimited', label: 'Public limited company' },
  { value: 'other', label: 'Other' },
]

export const DOCUMENT_TYPES: Array<{ value: SellerDocumentType; label: string; hint: string }> = [
  { value: 'panCard', label: 'PAN card', hint: 'PAN of the business (or of the owner for individuals and proprietors).' },
  { value: 'cancelledCheque', label: 'Cancelled cheque', hint: 'Of the bank account you entered, showing the account number and IFSC.' },
  { value: 'gstCertificate', label: 'GST certificate', hint: 'Required when you enter a GSTIN.' },
  { value: 'addressProof', label: 'Address proof (optional)', hint: 'Electricity bill, rent agreement or similar for the pickup address.' },
]

export interface OnboardingStepInfo {
  step: OnboardingStep
  title: string
  isComplete: boolean
  completedAt?: string
}

export interface SellerAddress {
  type: 'registered' | 'pickup' | 'return'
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
}

export interface SellerAddressInput {
  contactName: string
  contactMobile: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  stateId: number
  pincode: string
}

export interface SellerDocument {
  id: number
  docType: SellerDocumentType
  fileName: string
  contentType: string
  sizeBytes: number
  status: DocumentStatus
  reviewNote?: string
  uploadedAt: string
}

export interface SellerHistoryEntry {
  fromStatus?: SellerStatus
  toStatus: SellerStatus
  reason?: string
  at: string
  by: string
}

/** SellerApplicationResponse in the API. Admin-only fields are present only for admin calls. */
export interface SellerApplication {
  sellerCode: string
  status: SellerStatus
  reviewNote?: string
  createdAt: string
  submittedAt?: string
  approvedAt?: string
  canEdit: boolean
  canSubmit: boolean
  completedSteps: number
  totalSteps: number
  steps: OnboardingStepInfo[]
  termsVersion: string
  personal: { firstName?: string; lastName?: string; email?: string; mobile: string }
  business?: { businessType: BusinessType; legalName: string; gstin?: string; pan: string; enrolmentId?: string }
  pickupAddress?: SellerAddress
  returnAddress?: SellerAddress
  returnSameAsPickup: boolean
  bank?: { holderName: string; accountNumberMasked: string; ifsc: string; bankName?: string; accountType: BankAccountType; isVerified: boolean }
  store: { storeName?: string; slug?: string; description?: string; supportEmail?: string; supportPhone?: string; logoUrl?: string; categorySlugs: string[] }
  documents: SellerDocument[]
  requiredDocuments: SellerDocumentType[]
  agreement?: { termsVersion: string; acceptedAt: string }
  history: SellerHistoryEntry[]
  // Admin only
  id?: number
  isOfficialStore?: boolean
  rowVersion?: string
}

const blank = (v?: string | null) => (v && v.trim() ? v.trim() : null)

/** Keeps the header / route guards in step with the latest status. */
const track = (app: SellerApplication): SellerApplication => {
  tokenStore.updateUser({ sellerCode: app.sellerCode, sellerStatus: app.status })
  return app
}

const put = async (path: string, body: unknown) => track(await apiClient.put<SellerApplication>(`/seller/onboarding/${path}`, body))

export const sellerOnboardingService = {
  get: async () => track(await apiClient.get<SellerApplication>('/seller/onboarding')),

  savePersonal: (input: { firstName: string; lastName?: string; email: string }) =>
    put('personal', { ...input, lastName: blank(input.lastName) }),

  saveBusiness: (input: { businessType: BusinessType; legalName: string; gstin?: string; pan: string; enrolmentId?: string }) =>
    put('business', { ...input, gstin: blank(input.gstin), enrolmentId: blank(input.enrolmentId) }),

  saveAddresses: (pickup: SellerAddressInput, returnSameAsPickup: boolean, returnAddress?: SellerAddressInput) =>
    put('addresses', { pickup, returnSameAsPickup, return: returnSameAsPickup ? null : returnAddress }),

  saveBank: (input: { holderName: string; accountNumber: string; confirmAccountNumber: string; ifsc: string; bankName?: string; accountType: BankAccountType }) =>
    put('bank', { ...input, bankName: blank(input.bankName) }),

  saveStore: (input: { storeName: string; slug?: string; description?: string; supportEmail?: string; supportPhone?: string; categorySlugs: string[] }) =>
    put('store', { ...input, slug: blank(input.slug), description: blank(input.description), supportEmail: blank(input.supportEmail), supportPhone: blank(input.supportPhone) }),

  async uploadLogo(file: File): Promise<SellerApplication> {
    const form = new FormData()
    form.append('file', file)
    return track(await apiClient.post<SellerApplication>('/seller/onboarding/store/logo', form))
  },

  async uploadDocument(docType: SellerDocumentType, file: File): Promise<SellerApplication> {
    const form = new FormData()
    form.append('docType', docType)
    form.append('file', file)
    return track(await apiClient.post<SellerApplication>('/seller/onboarding/documents', form))
  },

  deleteDocument: async (id: number) => track(await apiClient.delete<SellerApplication>(`/seller/onboarding/documents/${id}`)),

  /** The file as a Blob (private storage; never a public URL). */
  downloadDocument: (id: number) => apiClient.getBlob(`/seller/onboarding/documents/${id}/file`),

  acceptAgreement: (termsVersion: string) => put('agreement', { termsVersion, accept: true }),

  submit: async () => track(await apiClient.post<SellerApplication>('/seller/onboarding/submit')),

  checkSlug: (slug: string) => apiClient.get<{ slug: string; isAvailable: boolean }>('/seller/onboarding/slug-availability', { query: { slug } }),
}

/** Opens a downloaded Blob in a new tab (PDFs and images display inline). */
export const openBlob = (blob: Blob) => {
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
