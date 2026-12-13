// Real API (Phase 6): support tickets.
//   Buyer:  /me/tickets (list, create [multipart], categories), /me/tickets/{no} (get), /{no}/replies [multipart],
//           /{no}/close, /{no}/attachments/{id}
//   Seller: /seller/tickets (the same; subOrderNumber links a seller order)
//   Admin:  /admin/tickets (list, counts), /admin/tickets/{no} (get, PATCH status/priority/assignment),
//           /{no}/replies, /{no}/notes [multipart], /{no}/attachments/{id}
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type {
  AdminTicketListParams,
  CreateTicketInput,
  TicketCategory,
  TicketCounts,
  TicketDetail,
  TicketListItem,
  TicketListParams,
  TicketStatus,
  UpdateTicketInput,
} from '@/types/support'

const enc = encodeURIComponent

const form = (fields: Record<string, string | boolean | undefined>, files: File[] = []) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) if (value !== undefined && value !== '') data.append(key, String(value))
  files.forEach((f) => data.append('files', f, f.name))
  return data
}

/** The signed-in buyer ('me') or seller ('seller'): their own tickets. */
export const ticketService = (scope: 'me' | 'seller') => {
  const base = `/${scope}/tickets`
  return {
    categories: () => apiClient.get<TicketCategory[]>(`${base}/categories`),
    list: (params: TicketListParams = {}) => apiClient.get<PagedResult<TicketListItem>>(base, { query: { ...params } }),
    get: (ticketNumber: string) => apiClient.get<TicketDetail>(`${base}/${enc(ticketNumber)}`),
    create: (input: CreateTicketInput) =>
      apiClient.post<TicketDetail>(
        base,
        form(
          {
            category: input.category,
            subject: input.subject,
            message: input.message,
            orderNumber: input.orderNumber,
            subOrderNumber: input.subOrderNumber,
          },
          input.files,
        ),
      ),
    reply: (ticketNumber: string, message: string, files: File[] = []) =>
      apiClient.post<TicketDetail>(`${base}/${enc(ticketNumber)}/replies`, form({ message }, files)),
    close: (ticketNumber: string) => apiClient.post<TicketDetail>(`${base}/${enc(ticketNumber)}/close`),
  }
}

/** The support team (needs support.manage). */
export const adminTicketService = {
  list: (params: AdminTicketListParams = {}) => apiClient.get<PagedResult<TicketListItem>>('/admin/tickets', { query: { ...params } }),
  counts: () => apiClient.get<TicketCounts>('/admin/tickets/counts'),
  get: (ticketNumber: string) => apiClient.get<TicketDetail>(`/admin/tickets/${enc(ticketNumber)}`),
  reply: (ticketNumber: string, message: string, options: { status?: TicketStatus; internal?: boolean; files?: File[] } = {}) =>
    apiClient.post<TicketDetail>(
      `/admin/tickets/${enc(ticketNumber)}/replies`,
      form({ message, status: options.status, internal: options.internal ? true : undefined }, options.files),
    ),
  update: (ticketNumber: string, input: UpdateTicketInput) => apiClient.patch<TicketDetail>(`/admin/tickets/${enc(ticketNumber)}`, input),
}

/** Opens a ticket attachment (private file) in a new tab, or downloads it when the browser blocks the tab. */
export async function openTicketAttachment(url: string, fileName: string) {
  const blob = await apiClient.getBlob(url)
  const objectUrl = URL.createObjectURL(blob)
  // No 'noopener' here: with it window.open always returns null. The blob URL is same-origin anyway.
  const tab = window.open(objectUrl, '_blank')
  if (!tab) {
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = fileName
    a.click()
  }
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
}

/** The "Contact us" form (POST /contact). Emailed to the admin inbox and shown in the admins' bell. */
export const contactService = {
  send: (body: { name: string; email: string; phone?: string; subject?: string; message: string; website?: string }) =>
    apiClient.post<{ message: string }>('/contact', body),
}

export type ContactMessageStatus = 'new' | 'handled'

export interface ContactMessage {
  id: number
  name: string
  email: string
  phone?: string
  subject: string
  message: string
  userId?: number
  status: ContactMessageStatus
  createdAt: string
  handledAt?: string
}

/** Admin: Contact us messages (support.manage). */
export const adminContactService = {
  list: (params: { status?: ContactMessageStatus; search?: string; pageNumber?: number; pageSize?: number } = {}) =>
    apiClient.get<{ page: PagedResult<ContactMessage>; newCount: number }>('/admin/contact-messages', { query: { ...params } }),
  setStatus: (id: number, status: ContactMessageStatus) => apiClient.put<void>(`/admin/contact-messages/${id}/status`, { status }),
}
