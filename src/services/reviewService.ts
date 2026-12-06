// Real API (Phase 6): reviews, ratings and product questions.
//   Public:  GET /products/{id}/reviews, /products/{id}/reviews/summary, /products/{id}/questions
//   Signed in: POST /reviews/{id}/vote, POST /products/{id}/questions (customer)
//   Buyer:   /me/reviews (list, create), /me/reviews/{id} (get, PUT, DELETE), /me/reviews/pending, POST /me/reviews/images,
//            PUT /me/orders/{subOrderNumber}/seller-rating
//   Seller:  GET /seller/reviews, GET /seller/questions, POST /seller/questions/{id}/answers
//   Admin:   /admin/reviews (+ /{id}/publish|reject|hide), /admin/questions (+ /{id}/hide|unhide|answers, /answers/{id}/hide|unhide)
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type {
  PendingReviews,
  PublicReview,
  PublicReviewParams,
  Question,
  QuestionListParams,
  Review,
  ReviewListParams,
  ReviewPhotoUpload,
  ReviewSummary,
  SaveReviewInput,
} from '@/types/reviews'

const enc = encodeURIComponent

export const productReviewService = {
  summary: (productId: number) => apiClient.get<ReviewSummary>(`/products/${productId}/reviews/summary`),
  list: (productId: number, params: PublicReviewParams = {}) =>
    apiClient.get<PagedResult<PublicReview>>(`/products/${productId}/reviews`, { query: { ...params } }),
  questions: (productId: number, pageNumber = 1, pageSize = 5) =>
    apiClient.get<PagedResult<Question>>(`/products/${productId}/questions`, { query: { pageNumber, pageSize } }),
  ask: (productId: number, question: string) => apiClient.post<Question>(`/products/${productId}/questions`, { question }),
  vote: (reviewId: number, helpful: boolean) => apiClient.post<{ helpfulCount: number; votedByMe: boolean }>(`/reviews/${reviewId}/vote`, { helpful }),
}

export const myReviewService = {
  list: (params: ReviewListParams = {}) => apiClient.get<PagedResult<Review>>('/me/reviews', { query: { ...params } }),
  get: (id: number) => apiClient.get<Review>(`/me/reviews/${id}`),
  pending: () => apiClient.get<PendingReviews>('/me/reviews/pending'),
  create: (input: SaveReviewInput) => apiClient.post<Review>('/me/reviews', input),
  update: (id: number, input: SaveReviewInput) => apiClient.put<Review>(`/me/reviews/${id}`, input),
  remove: (id: number) => apiClient.delete(`/me/reviews/${id}`),
  uploadPhoto: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post<ReviewPhotoUpload>('/me/reviews/images', form)
  },
  rateSeller: (subOrderNumber: string, rating: number, comment?: string) =>
    apiClient.put<{ subOrderNumber: string; rating: number; comment?: string }>(`/me/orders/${enc(subOrderNumber)}/seller-rating`, { rating, comment }),
}

export const sellerReviewService = {
  reviews: (params: ReviewListParams = {}) => apiClient.get<PagedResult<Review>>('/seller/reviews', { query: { ...params } }),
  questions: (params: QuestionListParams = {}) => apiClient.get<PagedResult<Question>>('/seller/questions', { query: { ...params } }),
  answer: (questionId: number, answer: string) => apiClient.post<Question>(`/seller/questions/${questionId}/answers`, { answer }),
}

export const adminReviewService = {
  reviews: (params: ReviewListParams = {}) => apiClient.get<PagedResult<Review>>('/admin/reviews', { query: { ...params } }),
  publish: (id: number) => apiClient.post<Review>(`/admin/reviews/${id}/publish`),
  reject: (id: number, reason: string) => apiClient.post<Review>(`/admin/reviews/${id}/reject`, { reason }),
  hide: (id: number, reason?: string) => apiClient.post<Review>(`/admin/reviews/${id}/hide`, { reason }),
  questions: (params: QuestionListParams = {}) => apiClient.get<PagedResult<Question>>('/admin/questions', { query: { ...params } }),
  hideQuestion: (id: number) => apiClient.post(`/admin/questions/${id}/hide`),
  unhideQuestion: (id: number) => apiClient.post(`/admin/questions/${id}/unhide`),
  answer: (questionId: number, answer: string) => apiClient.post<Question>(`/admin/questions/${questionId}/answers`, { answer }),
  hideAnswer: (id: number) => apiClient.post(`/admin/questions/answers/${id}/hide`),
  unhideAnswer: (id: number) => apiClient.post(`/admin/questions/answers/${id}/unhide`),
}
