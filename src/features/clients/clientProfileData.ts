import type { Client } from '@/shared/types'
import {
  MOCK_ALERTS,
  MOCK_AUDITS,
  MOCK_DOCUMENTS,
  MOCK_GST_RETURNS,
  MOCK_MISSING_DOCS,
  MOCK_NOTICES,
  MOCK_TASKS,
  MOCK_TDS_RETURNS,
} from '@/mock/data'
import { MOCK_RECEIVED_DOCS, MOCK_SENT_DOCS, MOCK_WORKITEM_CHECKLISTS } from '@/mock/uxEnhancements'

export function clientLabel(c: Client) {
  return c.trade_name || c.legal_name
}

export function matchesClientHay(hay: string, client: Client) {
  const h = hay.toLowerCase()
  const keys = [client.legal_name, client.trade_name, clientLabel(client)].filter(Boolean) as string[]
  return keys.some(k => {
    const q = k.toLowerCase()
    return h.includes(q) || q.includes(h)
  })
}

export type ProfileFiling = {
  id: string
  module: 'GST' | 'TDS' | 'Audit' | 'Notice'
  title: string
  period: string
  due?: string
  status: string
  assignee?: string
}

export function clientFilings(client: Client): ProfileFiling[] {
  const gst = MOCK_GST_RETURNS.filter(r => r.client_id === client.id).map(r => ({
    id: `gst-${r.id}`,
    module: 'GST' as const,
    title: r.return_type,
    period: r.period,
    due: r.due_date,
    status: r.status,
    assignee: r.assigned_to,
  }))
  const tds = MOCK_TDS_RETURNS.filter(r => r.client_id === client.id).map(r => ({
    id: `tds-${r.id}`,
    module: 'TDS' as const,
    title: `Form ${r.return_type}`,
    period: r.quarter,
    due: r.due_date,
    status: r.status,
    assignee: r.assigned_to,
  }))
  const audits = MOCK_AUDITS.filter(a => a.client_id === client.id).map(a => ({
    id: `aud-${a.id}`,
    module: 'Audit' as const,
    title: `${a.type} audit`,
    period: a.fy,
    due: a.expected_completion,
    status: a.status === 'in_progress' ? a.phase.replace('_', ' ') : a.status,
    assignee: undefined,
  }))
  const notices = MOCK_NOTICES.filter(n => n.client_id === client.id).map(n => ({
    id: `ntc-${n.id}`,
    module: 'Notice' as const,
    title: n.sub_type,
    period: n.subject,
    due: n.due_date,
    status: n.status.replace('_', ' '),
    assignee: undefined,
  }))
  return [...gst, ...tds, ...audits, ...notices]
}

export type FileRequestRow = {
  key: string
  name: string
  related: string
  module: string
  requestedBy: string
  role: 'CA Admin' | 'Article'
  status: 'pending' | 'overdue' | 'requested' | 'received'
}

function requester(client: Client, module: string): { name: string; role: 'CA Admin' | 'Article' } {
  const isAudit = /audit|notice|legal/i.test(module)
  if (isAudit && client.assigned_admin) {
    return { name: client.assigned_admin.full_name, role: 'CA Admin' }
  }
  if (client.assigned_article) {
    return { name: client.assigned_article.full_name, role: 'Article' }
  }
  if (client.assigned_admin) {
    return { name: client.assigned_admin.full_name, role: 'CA Admin' }
  }
  return { name: 'Firm', role: 'CA Admin' }
}

export function clientFileRequests(client: Client): FileRequestRow[] {
  const rows: FileRequestRow[] = []
  const seen = new Set<string>()

  function push(row: FileRequestRow) {
    const k = row.name.toLowerCase()
    if (seen.has(k)) return
    seen.add(k)
    rows.push(row)
  }

  MOCK_MISSING_DOCS.filter(d => d.client_id === client.id).forEach(d => {
    const who = requester(client, d.module)
    push({
      key: `miss-${d.id}`,
      name: d.document,
      related: d.module.toUpperCase(),
      module: d.module,
      requestedBy: who.name,
      role: who.role,
      status: d.status === 'overdue' ? 'overdue' : d.status === 'requested' ? 'requested' : 'pending',
    })
  })

  MOCK_TASKS.filter(t => t.client_id === client.id).forEach(t => {
    t.document_requests.filter(d => !d.is_uploaded).forEach(d => {
      const who = requester(client, t.task_type)
      push({
        key: `task-${t.id}-${d.id}`,
        name: d.name,
        related: t.title,
        module: t.task_type,
        requestedBy: who.name,
        role: who.role,
        status: 'pending',
      })
    })
  })

  MOCK_WORKITEM_CHECKLISTS.filter(w => matchesClientHay(w.client, client)).forEach(w => {
    w.items.filter(i => i.status === 'missing').forEach((i, idx) => {
      const who = requester(client, w.title)
      push({
        key: `wi-${w.id}-${idx}`,
        name: i.name,
        related: w.title,
        module: 'workitem',
        requestedBy: who.name,
        role: who.role,
        status: 'pending',
      })
    })
  })

  return rows
}

export function clientFilingDocs(client: Client) {
  const fromRepo = MOCK_DOCUMENTS.filter(d => d.client_id === client.id).map(d => ({
    id: `repo-${d.id}`,
    name: d.name,
    category: d.category,
    fy: d.fy,
    related: d.category,
    date: d.uploaded_at.slice(0, 10),
    source: 'Repository',
  }))
  const received = MOCK_RECEIVED_DOCS.filter(d => matchesClientHay(d.client, client)).map(d => ({
    id: `recv-${d.id}`,
    name: d.name,
    category: d.category,
    fy: d.fy,
    related: d.related,
    date: d.uploaded_at,
    source: 'Received',
  }))
  const sent = MOCK_SENT_DOCS.filter(d => matchesClientHay(d.client, client)).map(d => ({
    id: `sent-${d.id}`,
    name: d.name,
    category: d.category,
    fy: '',
    related: d.related,
    date: d.sent_at,
    source: 'Sent',
  }))
  const seen = new Set<string>()
  return [...fromRepo, ...received, ...sent].filter(d => {
    if (seen.has(d.name)) return false
    seen.add(d.name)
    return true
  })
}

export function clientAlerts(client: Client) {
  return MOCK_ALERTS.filter(a => matchesClientHay(`${a.message} ${a.title}`, client))
}

export function filingTone(status: string): 'ok' | 'warn' | 'muted' {
  const s = status.toLowerCase()
  if (['filed', 'done', 'completed', 'closed', 'resolved'].includes(s)) return 'ok'
  if (['overdue', 'danger', 'critical'].some(x => s.includes(x))) return 'warn'
  return 'muted'
}
