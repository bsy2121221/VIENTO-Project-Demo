// Reviews, ratings and product Q&A (Phase 6). Shapes match Viento.Models.Reviews in the API (enums are camelCase strings).

export type ReviewStatus = 'pending' | 'published' | 'rejected' | 'hidden'
export type QuestionStatus = 'published' | 'hidden'
export type AnswerAuthorType = 'seller' | 'viento'

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: 'Waiting for approval',
  published: 'Published',
  rejected: 'Not published',
  hidden: 'Hidden',
}

export type ReviewSort = 'recent' | 'helpful' | 'rating_high' | 'rating_low'

export interface ReviewImage {
  id: number
  url: string
  /** Author views only: send back in imageKeys to keep the photo. */
  key?: string
}

/** A review as its author, the seller or an admin sees it. */
export interface Review {
  id: number
  productId: number
  productName: string
  productSlug?: string
  imageUrl?: string
  variantText?: string
  orderItemId: number
  rating: number
  title?: string
  body?: string
  reviewerName: string
  isVerifiedPurchase: boolean
  status: ReviewStatus
  rejectReason?: string
  helpfulCount: number
  images: ReviewImage[]
  publishedAt?: string
  createdAt: string
  updatedAt?: string
  rowVersion?: string
}

/** A published review on the product page. */
export interface PublicReview {
  id: number
  rating: number
  title?: string
  body?: string
  reviewerName: string
  variantText?: string
  isVerifiedPurchase: boolean
  helpfulCount: number
  votedByMe: boolean
  isMine: boolean
  images: ReviewImage[]
  publishedAt?: string
  isEdited: boolean
}

export interface ReviewSummary {
  avgRating: number
  ratingCount: number
  /** 5 stars first. */
  distribution: Array<{ stars: number; count: number }>
  withPhotosCount: number
  withTextCount: number
}

export interface ReviewableItem {
  orderItemId: number
  orderNumber: string
  subOrderNumber: string
  productId: number
  productName: string
  productSlug?: string
  variantText?: string
  imageUrl?: string
  deliveredAt?: string
}

export interface SellerToRate {
  subOrderNumber: string
  orderNumber: string
  sellerId: number
  deliveredAt?: string
  rating?: number
  comment?: string
}

export interface PendingReviews {
  items: ReviewableItem[]
  sellers: SellerToRate[]
}

export interface SaveReviewInput {
  orderItemId: number
  rating: number
  title?: string
  body?: string
  imageKeys?: string[]
  rowVersion?: string
}

export interface ReviewPhotoUpload {
  key: string
  url: string
  contentType: string
  sizeBytes: number
}

export interface Answer {
  id: number
  authorType: AnswerAuthorType
  authorName: string
  answer: string
  status: QuestionStatus
  createdAt: string
}

export interface Question {
  id: number
  productId: number
  productName: string
  productSlug?: string
  askerName: string
  question: string
  status: QuestionStatus
  answerCount: number
  createdAt: string
  answers: Answer[]
}

export interface PublicReviewParams {
  rating?: number
  withPhotos?: boolean
  sortBy?: ReviewSort
  pageNumber?: number
  pageSize?: number
}

export interface ReviewListParams {
  status?: string
  rating?: number
  search?: string
  productId?: number
  sortBy?: 'createdAt' | 'rating' | 'helpful'
  sortDir?: 'asc' | 'desc'
  pageNumber?: number
  pageSize?: number
}

export interface QuestionListParams {
  unanswered?: boolean
  status?: QuestionStatus
  search?: string
  productId?: number
  pageNumber?: number
  pageSize?: number
}
