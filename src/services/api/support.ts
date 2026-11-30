import { apiClient } from '@/lib/axios/client'
import type {
  SupportAccount,
  SupportAccountSearchPage,
  SupportMessage,
  SupportQueue,
  SupportRatingSubmission,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportAgent,
  SupportTicketNote,
  SupportAiKnowledge,
} from '@/types/support'

export interface CreateSupportTicketInput {
  subject: string
  message: string
  category: SupportTicketCategory
}

export interface SupportQueueParams {
  status?: SupportTicketStatus
  archiveStatus?: 'ACTIVE' | 'ARCHIVED'
  category?: SupportTicketCategory
  priority?: SupportTicketPriority
  assignee?: string
  page: number
  limit: number
}

export const supportApi = {
  searchAccounts: async (params: { search: string; page: number; limit: number }): Promise<SupportAccountSearchPage> => {
    const { data } = await apiClient.get<SupportAccountSearchPage>('support/users', { params })
    return data
  },
  lookupAccount: async (email: string): Promise<SupportAccount | null> => {
    const { data } = await apiClient.post<SupportAccount | null>('support/users/lookup', { email })
    return data
  },
  createTicket: async (input: CreateSupportTicketInput): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>('help/tickets', input)
    return data
  },
  listMyTickets: async (): Promise<SupportTicket[]> => {
    const { data } = await apiClient.get<SupportTicket[]>('help/tickets')
    return data
  },
  getMyTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.get<SupportTicket>(`help/tickets/${ticketId}`)
    return data
  },
  listQueue: async (params: SupportQueueParams): Promise<SupportQueue> => {
    const { data } = await apiClient.get<SupportQueue>('support/tickets', { params })
    return data
  },
  listSupportAgents: async (): Promise<SupportAgent[]> => {
    const { data } = await apiClient.get<SupportAgent[]>('support/agents')
    return data
  },
  listInternalNotes: async (ticketId: string): Promise<SupportTicketNote[]> => {
    const { data } = await apiClient.get<SupportTicketNote[]>(`support/tickets/${ticketId}/notes`)
    return data
  },
  createInternalNote: async (ticketId: string, body: string): Promise<SupportTicketNote> => {
    const { data } = await apiClient.post<SupportTicketNote>(`support/tickets/${ticketId}/notes`, { body })
    return data
  },
  getQueueTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.get<SupportTicket>(`support/tickets/${ticketId}`)
    return data
  },
  acceptTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`support/tickets/${ticketId}/accept`)
    return data
  },
  updateTicketClassification: async (
    ticketId: string,
    input: { category?: SupportTicketCategory; priority?: SupportTicketPriority },
  ): Promise<SupportTicket> => {
    const { data } = await apiClient.patch<SupportTicket>(`support/tickets/${ticketId}/classification`, input)
    return data
  },
  transferTicket: async (ticketId: string, supportUserId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.patch<SupportTicket>(`support/tickets/${ticketId}/assignee`, { supportUserId })
    return data
  },
  finalizeTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`support/tickets/${ticketId}/finalize`)
    return data
  },
  archiveTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.patch<SupportTicket>(`support/tickets/${ticketId}/archive`)
    return data
  },
  restoreTicket: async (ticketId: string): Promise<SupportTicket> => {
    const { data } = await apiClient.patch<SupportTicket>(`support/tickets/${ticketId}/restore`)
    return data
  },
  rateTicket: async (ticketId: string, rating: number): Promise<SupportRatingSubmission> => {
    const { data } = await apiClient.post<SupportRatingSubmission>(`help/tickets/${ticketId}/rating`, { rating })
    return data
  },
  listMessages: async (ticketId: string, scope: 'help' | 'support'): Promise<SupportMessage[]> => {
    const { data } = await apiClient.get<SupportMessage[]>(`${scope === 'help' ? 'help' : 'support'}/tickets/${ticketId}/messages`)
    return data
  },
  sendMessage: async (
    ticketId: string,
    scope: 'help' | 'support',
    body: string,
    files: File[] = [],
  ): Promise<SupportMessage> => {
    const endpoint = `${scope === 'help' ? 'help' : 'support'}/tickets/${ticketId}/messages`
    if (files.length === 0) {
      const { data } = await apiClient.post<SupportMessage>(endpoint, { body })
      return data
    }
    const formData = new FormData()
    formData.append('body', body)
    files.forEach((file) => formData.append('attachments', file))
    const { data } = await apiClient.post<SupportMessage>(endpoint, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  downloadAttachment: async (
    ticketId: string,
    scope: 'help' | 'support',
    attachmentId: string,
  ): Promise<Blob> => {
    const { data } = await apiClient.get<Blob>(
      `${scope === 'help' ? 'help' : 'support'}/tickets/${ticketId}/attachments/${attachmentId}`,
      { responseType: 'blob' },
    )
    return data
  },
  listAiKnowledgeQuestions: async (): Promise<SupportAiKnowledge[]> => {
    const { data } = await apiClient.get<SupportAiKnowledge[]>('support/ai-knowledge')
    return data
  },
  approveAiKnowledgeQuestion: async (
    id: string,
    input: { question: string; answer: string },
  ): Promise<SupportAiKnowledge> => {
    const { data } = await apiClient.patch<SupportAiKnowledge>(`support/ai-knowledge/${id}/approve`, input)
    return data
  },
  dismissAiKnowledgeQuestion: async (id: string): Promise<SupportAiKnowledge> => {
    const { data } = await apiClient.patch<SupportAiKnowledge>(`support/ai-knowledge/${id}/dismiss`)
    return data
  },
}
