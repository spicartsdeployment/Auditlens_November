import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Upload, FileText, Share2, CheckCircle2, Eye, Sparkles, Printer, X,
  Inbox, Send, ClipboardList, LayoutTemplate,
} from 'lucide-react'
import { toast } from 'sonner'
import { G, DarkBtn, OutlineBtn } from '@/shared/components/GrayKpi'
import { MOCK_RECEIVED_DOCS, MOCK_SENT_DOCS, MOCK_DOC_TEMPLATES } from '@/mock/uxEnhancements'
import { MOCK_CLIENTS } from '@/mock/data'
import { ChecklistsPanel } from './ChecklistsPanel'
import { useCommOutbox } from '@/shared/hooks/useCommOutbox'
import { DocEmpty, DocPrimaryTabs, DocSearch, DocSelect, StatusPill } from './docsUi'
import { usePermission } from '@/shared/hooks/usePermission'
import { ClientDocumentsPage } from '@/features/clients/ClientDetailPage'

type MainTab = 'received' | 'sent' | 'checklists' | 'templates'
type ShareDraft = { ids: number[]; client: string }
type FilePreview = {
  title: string
  body?: string
  demo?: boolean
  file?: string
  kind?: 'pdf' | 'xlsx' | 'text'
}

function clientLabel(c: typeof MOCK_CLIENTS[number]) {
  return c.trade_name ?? c.legal_name
}

export function DocumentsPage() {
  const { isClient } = usePermission()
  if (isClient()) return <ClientDocumentsPage />
  return <FirmDocumentsPage />
}

function FirmDocumentsPage() {
  const navigate = useNavigate()
  const enqueue = useCommOutbox(s => s.enqueue)
  const [tab, setTab] = useState<MainTab>('received')
  const [search, setSearch] = useState('')
  const [client, setClient] = useState('all')
  const [category, setCategory] = useState('all')
  const [fy, setFy] = useState('all')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<number[]>([])
  const [share, setShare] = useState<ShareDraft | null>(null)
  const [shareHistory, setShareHistory] = useState(MOCK_SENT_DOCS)
  const [preview, setPreview] = useState<FilePreview | null>(null)
  const [generating, setGenerating] = useState<string | null>(null)
  const [lastShareKey, setLastShareKey] = useState('')
  const [shareTpl, setShareTpl] = useState<{ name: string; file?: string; kind?: string } | null>(null)
  const [shareClient, setShareClient] = useState('')
  const [templateCategory, setTemplateCategory] = useState('all')
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const clients = ['Sunrise Textiles', 'BlueSky Software', 'Redwood Constructions', 'Green Pharma', 'Apex Auto Parts']

  const received = useMemo(() => MOCK_RECEIVED_DOCS.filter(d => {
    if (search && !`${d.name} ${d.client}`.toLowerCase().includes(search.toLowerCase())) return false
    if (client !== 'all' && d.client !== client) return false
    if (category !== 'all' && d.category !== category) return false
    if (fy !== 'all' && d.fy !== fy) return false
    if (status !== 'all' && d.verification !== status) return false
    return true
  }), [search, client, category, fy, status])

  const templateCategories = useMemo(
    () => ['all', ...Array.from(new Set(MOCK_DOC_TEMPLATES.map(t => t.category))).sort()],
    [],
  )
  const filteredTemplates = useMemo(
    () => MOCK_DOC_TEMPLATES.filter(t => templateCategory === 'all' || t.category === templateCategory),
    [templateCategory],
  )

  const sent = useMemo(() => shareHistory.filter(d => {
    if (search && !`${d.name} ${d.client}`.toLowerCase().includes(search.toLowerCase())) return false
    if (client !== 'all' && d.client !== client) return false
    if (category !== 'all' && d.category !== category) return false
    if (status !== 'all' && d.delivery !== status) return false
    return true
  }), [search, client, category, status, shareHistory])

  function toggleSelect(id: number) {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  }

  function confirmShare() {
    if (!share || !share.client || !share.ids.length) return
    const key = `${share.client}:${share.ids.slice().sort().join(',')}`
    if (key === lastShareKey) {
      toast.error('Those documents were already marked shared in this session.')
      return
    }
    const docs = MOCK_RECEIVED_DOCS.filter(d => share.ids.includes(d.id))
    const next = docs.map((d, i) => ({
      id: Date.now() + i,
      name: d.name,
      client: share.client,
      category: d.category,
      sent_at: new Date().toISOString().slice(0, 10),
      related: d.related,
      delivery: 'Demo — marked sent',
      task_id: d.task_id,
    }))
    setShareHistory(h => [...next, ...h])
    setLastShareKey(key)
    setSelected([])
    setShare(null)
    setTab('sent')
    toast.success('Frontend demo: documents marked as shared. No email was sent.')
  }

  async function generateTemplate(id: string, name: string) {
    setGenerating(id)
    await new Promise(r => setTimeout(r, 900))
    setGenerating(null)
    setPreview({
      title: name,
      demo: true,
      kind: 'text',
      body: `DEMO DOCUMENT — not stored on the server.\n\nTemplate: ${name}\nFirm: AuditLens Demo CA Firm\nGenerated in the browser for preview only.\n\nThis is a representative draft for internal CA-firm operations. It is not an official or legally approved form.`,
    })
    toast.info('Simulated generation complete — no file was stored.')
  }

  function printPreview() {
    if (preview?.file && preview.kind === 'pdf') {
      const frame = iframeRef.current
      if (frame?.contentWindow) {
        frame.contentWindow.focus()
        frame.contentWindow.print()
        return
      }
      window.open(preview.file, '_blank')?.print()
      return
    }
    if (preview?.file && preview.kind === 'xlsx') {
      window.open(preview.file, '_blank')
      toast.info('Excel opened — use Print from the spreadsheet app.')
      return
    }
    window.print()
  }

  function confirmTemplateShare() {
    if (!shareTpl || !shareClient) {
      toast.error('Select a customer to share with.')
      return
    }
    enqueue({
      kind: 'template_share',
      client: shareClient,
      subject: shareTpl.name,
      content: `Please find “${shareTpl.name}” shared from Document Templates.`,
      attachments: shareTpl.file
        ? [{ name: shareTpl.name, size: shareTpl.kind === 'xlsx' ? 'XLSX' : 'PDF', url: shareTpl.file }]
        : undefined,
    })
    setShareTpl(null)
    setShareClient('')
    toast.success(`Shared with ${shareClient} via Communication.`)
    navigate(`/communication?client=${encodeURIComponent(shareClient)}`)
  }

  const th = 'text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2.5 whitespace-nowrap'
  const td = 'px-4 py-3 text-[13px] align-middle'

  return (
    <div className="h-full min-h-0 flex flex-col p-3 md:p-4" style={{ background: G.canvas }}>
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden"
        style={{ background: G.white, border: `1px solid ${G.border}`, boxShadow: '0 1px 2px rgba(43,47,51,0.04)' }}>
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-1 shrink-0">
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight" style={{ color: G.primary }}>Documents</h1>
            <p className="text-[11px] mt-0.5" style={{ color: G.secondary }}>Inbox, outbound, checklists, and templates</p>
          </div>
          <DarkBtn className="!text-xs !py-1.5 shrink-0" onClick={() => toast.info('Upload uses the existing document repository (demo).')}>
            <Upload className="h-3.5 w-3.5" />Upload
          </DarkBtn>
        </div>
        <DocPrimaryTabs
          active={tab}
          onChange={id => { setTab(id); setSearch(''); setSelected([]) }}
          tabs={[
            { id: 'received', label: 'Received', icon: Inbox, count: MOCK_RECEIVED_DOCS.length },
            { id: 'sent', label: 'Sent', icon: Send, count: shareHistory.length },
            { id: 'checklists', label: 'Checklists', icon: ClipboardList },
            { id: 'templates', label: 'Templates', icon: LayoutTemplate, count: MOCK_DOC_TEMPLATES.length },
          ]}
        />

        {(tab === 'received' || tab === 'sent') && (
          <div className="flex items-center gap-2 px-4 py-2.5 flex-wrap shrink-0"
            style={{ borderBottom: `1px solid ${G.border}`, background: G.canvas }}>
            <DocSearch value={search} onChange={setSearch} placeholder={tab === 'received' ? 'Search received…' : 'Search sent…'} />
            <DocSelect value={client} onChange={e => setClient(e.target.value)}>
              <option value="all">All clients</option>
              {clients.map(c => <option key={c}>{c}</option>)}
            </DocSelect>
            <DocSelect value={category} onChange={e => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {['GST', 'TDS', 'Audit', 'Legal', 'Financials', 'Notices'].map(c => <option key={c}>{c}</option>)}
            </DocSelect>
            {tab === 'received' && (
              <>
                <DocSelect value={fy} onChange={e => setFy(e.target.value)}>
                  <option value="all">All FY</option>
                  <option>FY 2025-26</option>
                  <option>FY 2024-25</option>
                </DocSelect>
                <DocSelect value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="all">Verification</option>
                  <option>Verified</option>
                  <option>Pending review</option>
                  <option>Missing items</option>
                </DocSelect>
              </>
            )}
            {tab === 'sent' && (
              <DocSelect value={status} onChange={e => setStatus(e.target.value)}>
                <option value="all">Delivery status</option>
                <option>Demo — queued</option>
                <option>Demo — marked sent</option>
              </DocSelect>
            )}
            <div className="flex-1" />
            {tab === 'received' && selected.length > 0 && (
              <DarkBtn className="!text-xs !py-1.5" onClick={() => setShare({ ids: selected, client: '' })}>
                <Share2 className="h-3.5 w-3.5" />Share ({selected.length})
              </DarkBtn>
            )}
          </div>
        )}

        {tab === 'received' && (
          <div className="flex-1 overflow-auto">
            {received.length === 0 ? (
              <DocEmpty title="No received documents" hint="Try a different client, category, or year." />
            ) : (
              <table className="w-full">
                <thead className="sticky top-0" style={{ background: G.white }}>
                  <tr style={{ borderBottom: `1px solid ${G.border}`, color: G.secondary }}>
                    <th className={th} /><th className={th}>Document</th><th className={th}>Client</th><th className={th}>Category</th>
                    <th className={th}>Uploaded</th><th className={th}>FY</th><th className={th}>Related task</th>
                    <th className={th}>Verification</th><th className={th}> </th>
                  </tr>
                </thead>
                <tbody>
                  {received.map(d => (
                    <tr key={d.id} className="group hover:bg-[var(--color-bg)]" style={{ borderBottom: `1px solid ${G.border}` }}>
                      <td className={td}><input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggleSelect(d.id)} aria-label={`Select ${d.name}`} /></td>
                      <td className={td}>
                        <div className="flex items-center gap-2 min-w-[180px]">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                            <FileText className="h-3.5 w-3.5" style={{ color: G.icon }} />
                          </span>
                          <span className="font-semibold" style={{ color: G.primary }}>{d.name}</span>
                        </div>
                      </td>
                      <td className={td} style={{ color: G.secondary }}>{d.client}</td>
                      <td className={td}><StatusPill label={d.category} tone="muted" /></td>
                      <td className={td} style={{ color: G.secondary }}>{d.uploaded_at}</td>
                      <td className={td} style={{ color: G.secondary }}>{d.fy}</td>
                      <td className={td} style={{ color: G.secondary }}>{d.related}</td>
                      <td className={td}><StatusPill label={d.verification} tone={d.verification === 'Verified' ? 'ok' : 'warn'} /></td>
                      <td className={td}>
                        <button type="button" className="text-xs font-semibold" style={{ color: G.brand }}
                          onClick={() => setPreview({ title: d.name, kind: 'text', body: `Preview of ${d.name}\nClient: ${d.client}\nLinked: ${d.related}` })}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'sent' && (
          <div className="flex-1 overflow-auto">
            {sent.length === 0 ? (
              <DocEmpty title="No sent documents" hint="Share from Received or Templates to see them here." />
            ) : (
              <table className="w-full">
                <thead className="sticky top-0" style={{ background: G.white }}>
                  <tr style={{ borderBottom: `1px solid ${G.border}`, color: G.secondary }}>
                    <th className={th}>Document</th><th className={th}>Client</th><th className={th}>Category</th>
                    <th className={th}>Sent</th><th className={th}>Related task</th><th className={th}>Delivery</th><th className={th}> </th>
                  </tr>
                </thead>
                <tbody>
                  {sent.map(d => (
                    <tr key={d.id} className="hover:bg-[var(--color-bg)]" style={{ borderBottom: `1px solid ${G.border}` }}>
                      <td className={td}>
                        <div className="flex items-center gap-2 min-w-[180px]">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                            <FileText className="h-3.5 w-3.5" style={{ color: G.icon }} />
                          </span>
                          <span className="font-semibold" style={{ color: G.primary }}>{d.name}</span>
                        </div>
                      </td>
                      <td className={td} style={{ color: G.secondary }}>{d.client}</td>
                      <td className={td}><StatusPill label={d.category} tone="muted" /></td>
                      <td className={td} style={{ color: G.secondary }}>{d.sent_at}</td>
                      <td className={td} style={{ color: G.secondary }}>{d.related}</td>
                      <td className={td}><StatusPill label={d.delivery} tone="muted" /></td>
                      <td className={td}>
                        <button type="button" className="text-xs font-semibold" style={{ color: G.brand }}
                          onClick={() => setPreview({ title: d.name, demo: true, kind: 'text', body: `Sharing details (frontend)\nClient: ${d.client}\nDate: ${d.sent_at}\nStatus: ${d.delivery}` })}>
                          History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'checklists' && <ChecklistsPanel />}

        {tab === 'templates' && (
          <div className="flex-1 min-h-0 overflow-auto p-4">
            <div className="flex flex-wrap items-end gap-3 mb-4">
              <div className="min-w-[200px]">
                <label className="block text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: G.secondary }}>Category</label>
                <select value={templateCategory} onChange={e => setTemplateCategory(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${G.border}` }}>
                  {templateCategories.map(c => (
                    <option key={c} value={c}>{c === 'all' ? 'All categories' : c}</option>
                  ))}
                </select>
              </div>
              <p className="text-xs pb-2" style={{ color: G.secondary }}>{filteredTemplates.length} template(s)</p>
            </div>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredTemplates.map(t => (
                <div key={t.id} className="flex flex-col rounded-xl p-4"
                  style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
                      style={{ background: G.white, border: `1px solid ${G.border}` }}>
                      <FileText className="h-4 w-4" style={{ color: G.brand }} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug" style={{ color: G.primary }}>{t.name}</p>
                      <p className="text-[10px] font-semibold mt-1 uppercase tracking-wide" style={{ color: G.icon }}>
                        {t.category}{t.kind ? ` · ${t.kind}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs mt-3 flex-1" style={{ color: G.secondary }}>{t.description}</p>
                  <div className="flex gap-2 mt-4 flex-wrap">
                    <OutlineBtn onClick={() => setPreview(t.file
                      ? { title: t.name, file: t.file, kind: t.kind }
                      : { title: t.name, demo: true, kind: 'text', body: `Preview — ${t.name}\n\n${t.description}\n\n[Sample body for internal use. Not a filed statutory form.]` })}>
                      <Eye className="h-3.5 w-3.5" />Preview
                    </OutlineBtn>
                    {t.file && (
                      <OutlineBtn onClick={() => setShareTpl({ name: t.name, file: t.file, kind: t.kind })}>
                        <Share2 className="h-3.5 w-3.5" />Share
                      </OutlineBtn>
                    )}
                    {!t.file && (
                      <DarkBtn className="!text-xs !py-1.5" onClick={() => { if (!generating) generateTemplate(t.id, t.name) }}>
                        <Sparkles className="h-3.5 w-3.5" />{generating === t.id ? 'Generating…' : 'Generate'}
                      </DarkBtn>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {share && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(43,47,51,0.4)' }}
          onClick={e => { if (e.target === e.currentTarget) setShare(null) }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: `1px solid ${G.border}` }}>
            <h3 className="text-sm font-bold mb-2" style={{ color: G.primary }}>Share with client (demo)</h3>
            <p className="text-xs mb-3" style={{ color: G.secondary }}>No email or portal delivery is performed.</p>
            <p className="text-xs font-semibold mb-2">{share.ids.length} document(s) selected</p>
            <select value={share.client} onChange={e => setShare({ ...share, client: e.target.value })}
              className="w-full rounded-xl px-3 py-2 text-sm mb-3" style={{ border: `1px solid ${G.border}` }}>
              <option value="">Select client…</option>
              {clients.map(c => <option key={c}>{c}</option>)}
            </select>
            <div className="flex gap-2">
              <OutlineBtn onClick={() => setShare(null)}>Cancel</OutlineBtn>
              <DarkBtn onClick={() => { if (share.client) confirmShare() }}><CheckCircle2 className="h-3.5 w-3.5" />Confirm share</DarkBtn>
            </div>
          </div>
        </div>
      )}

      {shareTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(43,47,51,0.4)' }}
          onClick={e => { if (e.target === e.currentTarget) setShareTpl(null) }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: `1px solid ${G.border}` }}>
            <h3 className="text-sm font-bold mb-2" style={{ color: G.primary }}>Share via Communication</h3>
            <p className="text-xs mb-3" style={{ color: G.secondary }}>Sends “{shareTpl.name}” to the customer’s Communication thread.</p>
            <select value={shareClient} onChange={e => setShareClient(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-sm mb-3" style={{ border: `1px solid ${G.border}` }}>
              <option value="">Select customer…</option>
              {MOCK_CLIENTS.map(c => <option key={c.id} value={clientLabel(c)}>{clientLabel(c)}</option>)}
            </select>
            <div className="flex gap-2">
              <OutlineBtn onClick={() => setShareTpl(null)}>Cancel</OutlineBtn>
              <DarkBtn onClick={confirmTemplateShare}><Share2 className="h-3.5 w-3.5" />Send in Communication</DarkBtn>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(43,47,51,0.45)' }}
          onClick={e => { if (e.target === e.currentTarget) setPreview(null) }}>
          <div className="w-full max-w-5xl h-[86dvh] flex flex-col rounded-2xl bg-white overflow-hidden" style={{ border: `1px solid ${G.border}` }}>
            <div className="flex items-center justify-between gap-3 px-5 py-3 shrink-0" style={{ borderBottom: `1px solid ${G.border}` }}>
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate" style={{ color: G.primary }}>{preview.title}</h3>
                {preview.demo && <p className="text-[10px] font-bold" style={{ color: '#B45309' }}>FRONTEND DEMO — not stored</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {preview.file && (
                  <a href={preview.file} target="_blank" rel="noreferrer" className="text-xs font-semibold px-3 py-2 rounded-xl"
                    style={{ border: `1px solid ${G.border}`, color: G.secondary }}>Open</a>
                )}
                <OutlineBtn onClick={printPreview}><Printer className="h-3.5 w-3.5" />Print</OutlineBtn>
                {preview.file && (
                  <DarkBtn onClick={() => { setShareTpl({ name: preview.title, file: preview.file, kind: preview.kind }); setPreview(null) }}>
                    <Share2 className="h-3.5 w-3.5" />Share
                  </DarkBtn>
                )}
                <button type="button" onClick={() => setPreview(null)} className="p-2 rounded-xl" style={{ background: G.canvas }} aria-label="Close preview">
                  <X className="h-4 w-4" style={{ color: G.secondary }} />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-neutral-100">
              {preview.kind === 'pdf' && preview.file && (
                <iframe ref={iframeRef} title={preview.title} src={preview.file} className="w-full h-full border-0" />
              )}
              {preview.kind === 'xlsx' && preview.file && (
                <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileText className="h-10 w-10" style={{ color: G.icon }} />
                  <p className="text-sm font-semibold" style={{ color: G.primary }}>{preview.title}</p>
                  <p className="text-xs max-w-md" style={{ color: G.secondary }}>
                    Excel workbooks preview in a spreadsheet app. Open the file to review, then print or share from this dialog.
                  </p>
                  <a href={preview.file} className="text-sm font-semibold" style={{ color: G.brand }} download>
                    Download / open workbook
                  </a>
                </div>
              )}
              {(preview.kind === 'text' || !preview.file) && (
                <pre className="text-xs whitespace-pre-wrap p-5 h-full overflow-auto" style={{ color: G.secondary }}>{preview.body}</pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
