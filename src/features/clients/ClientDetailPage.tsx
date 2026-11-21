import { useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft, LayoutDashboard, MessageSquare, FolderOpen, Upload,
  AlertTriangle, FileText, Bell,
} from 'lucide-react'
import { toast } from 'sonner'
import { clientsApi } from '@/shared/api/clients'
import { useAuthStore } from '@/shared/hooks/useAuthStore'
import { SkeletonCard } from '@/shared/components/Skeleton'
import { G, DarkBtn, OutlineBtn } from '@/shared/components/GrayKpi'
import { DocEmpty, DocPrimaryTabs, DocSubTabs, StatusPill } from '@/features/documents/docsUi'
import { CommunicationPage } from '@/features/communication/CommunicationPage'
import { useCommOutbox } from '@/shared/hooks/useCommOutbox'
import type { Client } from '@/shared/types'
import {
  clientAlerts,
  clientFileRequests,
  clientFilingDocs,
  clientFilings,
  clientLabel,
  filingTone,
  matchesClientHay,
} from './clientProfileData'

type ProfileTab = 'overview' | 'communication' | 'documents'
type DocSub = 'filing' | 'requests'

function StatusLabel({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ')
  return <StatusPill label={label} tone={filingTone(status)} />
}

function OverviewTab({ client, onOpenDocs, onOpenComm }: {
  client: Client
  onOpenDocs: () => void
  onOpenComm: () => void
}) {
  const filings = useMemo(() => clientFilings(client), [client])
  const requests = useMemo(() => clientFileRequests(client), [client])
  const alerts = useMemo(() => clientAlerts(client), [client])
  const outbox = useCommOutbox(s => s.items.filter(i =>
    i.kind === 'doc_request' && matchesClientHay(i.client, client),
  ))

  const overdue = filings.filter(f => f.status === 'overdue').length
  const pending = filings.filter(f => ['pending', 'in_review', 'todo', 'in_progress'].includes(f.status) || f.status.includes('review') || f.status.includes('preparation')).length
  const openReqs = requests.filter(r => r.status !== 'received').length

  const requestAlerts = [
    ...requests.map(r => ({
      id: r.key,
      title: r.status === 'overdue' ? 'Overdue document request' : 'Document requested',
      body: `${r.name} — ${r.related}`,
      by: `${r.requestedBy} · ${r.role}`,
      tone: r.status === 'overdue' ? 'warn' as const : 'muted' as const,
    })),
    ...outbox.map(o => ({
      id: `ob-${o.id}`,
      title: 'Request sent via Communication',
      body: o.subject || o.content.slice(0, 80),
      by: 'CA team',
      tone: 'muted' as const,
    })),
    ...alerts.filter(a => /document|missing|upload|challan|balance|p&l/i.test(`${a.title} ${a.message}`)).map(a => ({
      id: `al-${a.id}`,
      title: a.title,
      body: a.message,
      by: a.severity === 'danger' ? 'Urgent' : 'Alert',
      tone: a.severity === 'danger' || a.severity === 'warning' ? 'warn' as const : 'muted' as const,
    })),
  ]

  return (
    <div className="flex-1 min-h-0 overflow-auto p-4 md:p-5 space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Filings tracked', value: filings.length },
          { label: 'Pending / in review', value: pending },
          { label: 'Overdue', value: overdue },
          { label: 'Open doc requests', value: openReqs },
        ].map(k => (
          <div key={k.label} className="rounded-xl px-4 py-3" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
            <p className="text-lg font-bold tabular-nums" style={{ color: G.primary }}>{k.value}</p>
            <p className="text-[11px]" style={{ color: G.secondary }}>{k.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 rounded-xl overflow-hidden" style={{ border: `1px solid ${G.border}` }}>
          <div className="flex items-center justify-between px-4 py-2.5" style={{ background: G.canvas, borderBottom: `1px solid ${G.border}` }}>
            <p className="text-xs font-bold uppercase tracking-wide" style={{ color: G.secondary }}>Filing status</p>
          </div>
          {filings.length === 0 ? (
            <DocEmpty title="No filings on file" hint="GST, TDS, audit, and notice work for this client will appear here." />
          ) : (
            <table className="w-full">
              <thead>
                <tr style={{ color: G.secondary, borderBottom: `1px solid ${G.border}` }}>
                  {['Module', 'Return / matter', 'Period', 'Due', 'Status'].map(h => (
                    <th key={h} className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filings.map(f => (
                  <tr key={f.id} className="hover:bg-[var(--color-bg)]" style={{ borderBottom: `1px solid ${G.border}` }}>
                    <td className="px-4 py-2.5"><StatusPill label={f.module} tone="muted" /></td>
                    <td className="px-4 py-2.5 text-[13px] font-semibold" style={{ color: G.primary }}>{f.title}</td>
                    <td className="px-4 py-2.5 text-[12px]" style={{ color: G.secondary }}>{f.period}</td>
                    <td className="px-4 py-2.5 text-[12px] tabular-nums" style={{ color: G.secondary }}>{f.due ?? '—'}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={f.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl overflow-hidden flex flex-col" style={{ border: `1px solid ${G.border}` }}>
          <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: G.canvas, borderBottom: `1px solid ${G.border}` }}>
            <Bell className="h-3.5 w-3.5" style={{ color: G.icon }} />
            <p className="text-xs font-bold uppercase tracking-wide" style={{ color: G.secondary }}>Document request alerts</p>
          </div>
          {requestAlerts.length === 0 ? (
            <DocEmpty title="No document alerts" hint="Requests raised by CA Admin or Article will show here." />
          ) : (
            <ul className="divide-y flex-1 overflow-auto" style={{ borderColor: G.border }}>
              {requestAlerts.map(a => (
                <li key={a.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: a.tone === 'warn' ? '#92400E' : G.icon }} />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold" style={{ color: G.primary }}>{a.title}</p>
                      <p className="text-xs mt-0.5" style={{ color: G.secondary }}>{a.body}</p>
                      <p className="text-[10px] mt-1 font-semibold" style={{ color: G.icon }}>{a.by}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2 px-4 py-3" style={{ borderTop: `1px solid ${G.border}` }}>
            <OutlineBtn onClick={onOpenDocs}>Open requests</OutlineBtn>
            <OutlineBtn onClick={onOpenComm}>Message client</OutlineBtn>
          </div>
        </div>
      </div>
    </div>
  )
}

export function DocumentsTab({ client }: { client: Client }) {
  const [sub, setSub] = useState<DocSub>('requests')
  const [uploads, setUploads] = useState<Record<string, { name: string; at: string }>>({})
  const pendingKey = useRef<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const docs = useMemo(() => clientFilingDocs(client), [client])
  const requests = useMemo(() => clientFileRequests(client), [client])

  function pickFile(key: string) {
    pendingKey.current = key
    fileRef.current?.click()
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    const key = pendingKey.current
    e.target.value = ''
    if (!file || !key) return
    setUploads(u => ({ ...u, [key]: { name: file.name, at: new Date().toISOString().slice(0, 10) } }))
    toast.success(`Uploaded “${file.name}” against this request (demo — not stored).`)
  }

  const openCount = requests.filter(r => !uploads[r.key]).length

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <input ref={fileRef} type="file" className="hidden" onChange={onFile} />
      <DocSubTabs
        active={sub}
        onChange={setSub}
        tabs={[
          { id: 'requests', label: `File requests · ${openCount}` },
          { id: 'filing', label: `Filing documents · ${docs.length}` },
        ]}
      />

      {sub === 'requests' && (
        <div className="flex-1 min-h-0 overflow-auto">
          {requests.length === 0 ? (
            <DocEmpty title="No file requests" hint="When CA Admin or Article request papers for a filing, upload slots appear here." />
          ) : (
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: G.white }}>
                <tr style={{ color: G.secondary, borderBottom: `1px solid ${G.border}` }}>
                  {['Document requested', 'Related filing', 'Requested by', 'Status', ''].map(h => (
                    <th key={h || 'act'} className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {requests.map(r => {
                  const done = uploads[r.key]
                  return (
                    <tr key={r.key} className="hover:bg-[var(--color-bg)]" style={{ borderBottom: `1px solid ${G.border}` }}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                            style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                            <FileText className="h-3.5 w-3.5" style={{ color: G.icon }} />
                          </span>
                          <div>
                            <p className="text-[13px] font-semibold" style={{ color: G.primary }}>{r.name}</p>
                            {done && <p className="text-[11px]" style={{ color: G.secondary }}>File: {done.name}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[12px]" style={{ color: G.secondary }}>{r.related}</td>
                      <td className="px-4 py-3">
                        <p className="text-[13px]" style={{ color: G.primary }}>{r.requestedBy}</p>
                        <p className="text-[10px] font-semibold uppercase" style={{ color: G.icon }}>{r.role}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={done ? 'Uploaded' : r.status}
                          tone={done ? 'ok' : r.status === 'overdue' ? 'warn' : 'muted'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <DarkBtn className="!text-xs !py-1.5" onClick={() => pickFile(r.key)}>
                          <Upload className="h-3.5 w-3.5" />{done ? 'Replace' : 'Upload'}
                        </DarkBtn>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {sub === 'filing' && (
        <div className="flex-1 min-h-0 overflow-auto">
          {docs.length === 0 ? (
            <DocEmpty title="No filing documents yet" hint="Acknowledgements, workings, and papers tagged to this client’s filings appear here." />
          ) : (
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: G.white }}>
                <tr style={{ color: G.secondary, borderBottom: `1px solid ${G.border}` }}>
                  {['Document', 'Category', 'Related filing', 'Date', 'Source'].map(h => (
                    <th key={h} className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {docs.map(d => (
                  <tr key={d.id} className="hover:bg-[var(--color-bg)]" style={{ borderBottom: `1px solid ${G.border}` }}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                          style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                          <FileText className="h-3.5 w-3.5" style={{ color: G.brand }} />
                        </span>
                        <span className="text-[13px] font-semibold" style={{ color: G.primary }}>{d.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusPill label={d.category} tone="muted" /></td>
                    <td className="px-4 py-3 text-[12px]" style={{ color: G.secondary }}>{d.related || d.fy || '—'}</td>
                    <td className="px-4 py-3 text-[12px] tabular-nums" style={{ color: G.secondary }}>{d.date}</td>
                    <td className="px-4 py-3 text-[12px]" style={{ color: G.secondary }}>{d.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const authUser = useAuthStore(s => s.user)
  const isClientUser = authUser?.role === 'client'
  const [params, setParams] = useSearchParams()
  const tab = (['overview', 'communication', 'documents'].includes(params.get('tab') || '')
    ? params.get('tab')
    : 'overview') as ProfileTab

  const { data: client, isLoading } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsApi.get(Number(id)).then(r => r.data),
  })

  const requests = client ? clientFileRequests(client) : []

  function setTab(next: ProfileTab) {
    const nextParams = new URLSearchParams(params)
    if (next === 'overview') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setParams(nextParams, { replace: true })
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
    )
  }

  if (!client) return <p className="p-6" style={{ color: '#B42318' }}>Client not found</p>

  if (isClientUser) {
    const t = params.get('tab')
    if (t === 'communication') return <Navigate to="/communication" replace />
    if (t === 'documents') return <Navigate to="/documents" replace />
  }

  return (
    <div className="h-full min-h-0 flex flex-col p-3 md:p-4" style={{ background: G.canvas }}>
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden"
        style={{ background: G.white, border: `1px solid ${G.border}`, boxShadow: '0 1px 2px rgba(43,47,51,0.04)' }}>
        <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            {!isClientUser && (
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-lg mt-0.5 shrink-0"
              style={{ background: G.canvas, border: `1px solid ${G.border}` }}
              onClick={() => navigate('/clients')}
              aria-label="Back to clients"
            >
              <ArrowLeft className="h-4 w-4" style={{ color: G.secondary }} />
            </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold leading-tight" style={{ color: G.primary }}>{client.legal_name}</h1>
                <span className="rounded-full text-[10px] font-bold px-2 py-0.5"
                  style={{
                    background: client.is_active ? '#F0FDF4' : G.canvas,
                    border: `1px solid ${client.is_active ? '#BBF7D0' : G.border}`,
                    color: client.is_active ? '#166534' : G.icon,
                  }}>
                  {client.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: G.secondary }}>
                {clientLabel(client)}
                {client.gstin ? ` · ${client.gstin}` : ''}
                {client.assigned_admin ? ` · CA ${client.assigned_admin.full_name}` : ''}
                {client.assigned_article ? ` · Article ${client.assigned_article.full_name}` : ''}
              </p>
            </div>
          </div>
        </div>

        {!isClientUser && (
        <DocPrimaryTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'communication', label: 'Communication', icon: MessageSquare },
            { id: 'documents', label: 'Documents', icon: FolderOpen, count: requests.length },
          ]}
        />
        )}

        {(isClientUser || tab === 'overview') && (
          <OverviewTab
            client={client}
            onOpenDocs={() => isClientUser ? navigate('/documents') : setTab('documents')}
            onOpenComm={() => isClientUser ? navigate('/communication') : setTab('communication')}
          />
        )}
        {!isClientUser && tab === 'communication' && (
          <div className="flex-1 min-h-0">
            <CommunicationPage scopedClient={clientLabel(client)} />
          </div>
        )}
        {!isClientUser && tab === 'documents' && <DocumentsTab client={client} />}
      </div>
    </div>
  )
}

export function ClientDocumentsPage() {
  const user = useAuthStore(s => s.user)
  const { data: client, isLoading } = useQuery({
    queryKey: ['client', user?.client_id],
    queryFn: () => clientsApi.get(Number(user?.client_id)).then(r => r.data),
    enabled: Boolean(user?.client_id),
  })

  if (isLoading || !client) {
    return (
      <div className="p-6 space-y-4">
        <SkeletonCard /><SkeletonCard />
      </div>
    )
  }

  return (
    <div className="h-full min-h-0 flex flex-col p-3 md:p-4" style={{ background: G.canvas }}>
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden"
        style={{ background: G.white, border: `1px solid ${G.border}`, boxShadow: '0 1px 2px rgba(43,47,51,0.04)' }}>
        <div className="px-4 pt-3.5 pb-2 shrink-0">
          <h1 className="text-lg font-bold leading-tight" style={{ color: G.primary }}>Documents</h1>
          <p className="text-[11px] mt-0.5" style={{ color: G.secondary }}>
            Filing papers and requests for {clientLabel(client)}
          </p>
        </div>
        <DocumentsTab client={client} />
      </div>
    </div>
  )
}
