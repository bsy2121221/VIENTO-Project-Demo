// Real API (Phase 6): the in-app bell, notification preferences and (admin) notification templates and delivery logs.
//   Me:    GET /me/notifications, GET /me/notifications/unread-count, POST /me/notifications/{id}/read,
//          POST /me/notifications/read-all, GET/PUT /me/notifications/preferences
//   Admin: GET /admin/notifications/templates, PUT /admin/notifications/templates/{id},
//          POST /admin/notifications/templates/preview, GET /admin/notifications/logs (channel sms | email | whatsApp)
import { apiClient, type PagedResult } from '@/lib/apiClient'

export type NotificationCategory = 'orders' | 'returns' | 'reviews' | 'support' | 'account' | 'offers'
export type NotificationChannel = 'sms' | 'email' | 'inApp' | 'whatsApp'
/** Channels with a delivery log (in-app has none: the bell itself is the record). */
export type DeliveryLogChannel = 'sms' | 'email' | 'whatsApp'
export type NotificationAudience = 'buyer' | 'seller' | 'admin'
export type DeliveryStatus = 'sending' | 'sent' | 'failed' | 'skipped'

export interface AppNotification {
  id: number
  type: string
  category: NotificationCategory
  title: string
  body: string
  link?: string
  isRead: boolean
  createdAt: string
}

export interface NotificationList {
  items: AppNotification[]
  pageNumber: number
  pageSize: number
  totalCount: number
  totalPages: number
  hasNextPage: boolean
  unreadCount: number
}

export interface UnreadCount {
  unreadCount: number
  latestId?: number
}

export interface NotificationPreference {
  category: NotificationCategory
  label: string
  description: string
  sms: boolean
  email: boolean
  whatsApp: boolean
  inApp: boolean
}

export interface NotificationTemplate {
  id: number
  code: string
  channel: NotificationChannel
  audience: NotificationAudience
  category: NotificationCategory
  isTransactional: boolean
  name: string
  subject?: string
  body: string
  dltTemplateId?: string
  isActive: boolean
  /** WhatsApp rows only: the Meta template configured in appsettings (WhatsApp:Meta:NotificationTemplates). Missing = not sent on WhatsApp. */
  whatsApp?: WhatsAppTemplateInfo
  placeholders: string[]
  updatedAt?: string
  rowVersion: string
}

export interface WhatsAppTemplateInfo {
  name: string
  language: string
  bodyParameters: string[]
  buttonUrlParameter?: string
}

export interface DeliveryLog {
  id: number
  channel: NotificationChannel
  userId?: number
  templateCode: string
  recipient: string
  subject?: string
  body?: string
  dltTemplateId?: string
  metaTemplateName?: string
  status: DeliveryStatus
  error?: string
  createdAt: string
  completedAt?: string
}

export const notificationService = {
  list: (params: { pageNumber?: number; pageSize?: number; unreadOnly?: boolean; category?: NotificationCategory } = {}) =>
    apiClient.get<NotificationList>('/me/notifications', { query: { ...params } }),
  unreadCount: () => apiClient.get<UnreadCount>('/me/notifications/unread-count'),
  markRead: (id: number) => apiClient.post<UnreadCount>(`/me/notifications/${id}/read`),
  markAllRead: () => apiClient.post<UnreadCount>('/me/notifications/read-all'),
  preferences: () => apiClient.get<NotificationPreference[]>('/me/notifications/preferences'),
  savePreferences: (items: Array<{ category: NotificationCategory; sms: boolean; email: boolean; whatsApp: boolean }>) =>
    apiClient.put<NotificationPreference[]>('/me/notifications/preferences', { items }),
}

export const notificationAdminService = {
  templates: (params: { channel?: NotificationChannel; audience?: NotificationAudience; category?: string; search?: string } = {}) =>
    apiClient.get<NotificationTemplate[]>('/admin/notifications/templates', { query: { ...params } }),
  updateTemplate: (id: number, body: { subject?: string; body: string; dltTemplateId?: string; isActive: boolean; rowVersion: string }) =>
    apiClient.put<NotificationTemplate>(`/admin/notifications/templates/${id}`, body),
  preview: (body: { subject?: string; body: string; data?: Record<string, string> }) =>
    apiClient.post<{ subject?: string; body: string; missingPlaceholders: string[] }>('/admin/notifications/templates/preview', body),
  logs: (params: { channel: DeliveryLogChannel; status?: DeliveryStatus; templateCode?: string; search?: string; pageNumber?: number; pageSize?: number }) =>
    apiClient.get<PagedResult<DeliveryLog>>('/admin/notifications/logs', { query: { ...params } }),
}
