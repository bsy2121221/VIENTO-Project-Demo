// Support tickets (Phase 6). Mirrors Viento.Models.Support (enums are camelCase strings in JSON).

export type TicketStatus = 'open' | 'inProgress' | 'awaitingRequester' | 'resolved' | 'closed'
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent'
export type TicketRequesterType = 'customer' | 'seller'
export type TicketAuthorRole = 'requester' | 'agent' | 'system'

/** Who is looking at a ticket: the buyer, the seller, or the support team. */
export type TicketScope = 'me' | 'seller' | 'admin'

export interface TicketCategory {
  code: string
  label: string
}

export interface TicketAttachment {
  id: number
  fileName: string
  contentType: string
  sizeBytes: number
  /** API path (relative to /api/v1) to download with the access token. */
  url: string
}

export interface TicketMessage {
  id: number
  authorRole: TicketAuthorRole
  authorName: string
  isMine: boolean
  body: string
  isInternal: boolean
  createdAt: string
  attachments: TicketAttachment[]
}

export interface TicketListItem {
  ticketNumber: string
  requesterType: TicketRequesterType
  requesterName?: string
  requesterMobile?: string
  sellerName?: string
  orderNumber?: string
  subOrderNumber?: string
  category: string
  categoryLabel: string
  subject: string
  status: TicketStatus
  priority: TicketPriority
  assignedToName?: string
  assignedToMe: boolean
  messageCount: number
  lastMessageAt: string
  lastReplyBy: TicketAuthorRole
  createdAt: string
}

export interface TicketDetail {
  ticketNumber: string
  requesterType: TicketRequesterType
  requesterName: string
  requesterMobile?: string
  requesterEmail?: string
  sellerName?: string
  orderNumber?: string
  subOrderNumber?: string
  category: string
  categoryLabel: string
  subject: string
  status: TicketStatus
  priority: TicketPriority
  assignedToName?: string
  assignedToMe: boolean
  createdAt: string
  lastMessageAt: string
  firstResponseAt?: string
  resolvedAt?: string
  closedAt?: string
  rowVersion: string
  messages: TicketMessage[]
  /** reply, close (requester); reply, note, assign, priority, status (admin). */
  actions: string[]
}

export interface TicketCounts {
  open: number
  inProgress: number
  awaitingRequester: number
  resolved: number
  closed: number
  unassigned: number
  assignedToMe: number
}

export interface TicketListParams {
  statuses?: string
  search?: string
  pageNumber?: number
  pageSize?: number
  sortBy?: string
  sortDir?: 'asc' | 'desc'
}

export interface AdminTicketListParams extends TicketListParams {
  category?: string
  priority?: TicketPriority
  requesterType?: TicketRequesterType
  /** "me" or "unassigned". */
  assigned?: string
}

export interface CreateTicketInput {
  category: string
  subject: string
  message: string
  orderNumber?: string
  subOrderNumber?: string
  files?: File[]
}

export interface UpdateTicketInput {
  status?: TicketStatus
  priority?: TicketPriority
  assignToMe?: boolean
  unassign?: boolean
  note?: string
  rowVersion?: string
}

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  inProgress: 'In progress',
  awaitingRequester: 'Waiting for your reply',
  resolved: 'Resolved',
  closed: 'Closed',
}

/** The support team sees "Waiting for requester" instead of "Waiting for your reply". */
export const ADMIN_TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  ...TICKET_STATUS_LABELS,
  awaitingRequester: 'Waiting for requester',
}

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
}

/** Files per message and size limit (match Support:MaxAttachments / MaxAttachmentBytes in the API). */
export const TICKET_MAX_FILES = 3
export const TICKET_MAX_FILE_BYTES = 5 * 1024 * 1024
export const TICKET_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
