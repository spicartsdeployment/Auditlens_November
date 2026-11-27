import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface OutgoingAttachment {
  name: string
  size: string
  url?: string
}

export interface OutgoingComm {
  id: number
  client: string
  content: string
  subject?: string
  attachments?: OutgoingAttachment[]
  created_at: string
  kind: 'doc_request' | 'template_share' | 'checklist_share'
}

interface CommOutbox {
  items: OutgoingComm[]
  enqueue: (item: Omit<OutgoingComm, 'id' | 'created_at'>) => OutgoingComm
}

export const useCommOutbox = create<CommOutbox>()(
  persist(
    (set, get) => ({
      items: [],
      enqueue: (item) => {
        const next: OutgoingComm = {
          ...item,
          id: Date.now(),
          created_at: new Date().toISOString(),
        }
        set({ items: [...get().items, next] })
        return next
      },
    }),
    { name: 'auditlens-comm-outbox', partialize: s => ({ items: s.items }) },
  ),
)
