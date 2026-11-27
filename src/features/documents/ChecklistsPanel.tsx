import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, Send, CheckSquare, ClipboardList, Briefcase, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { G, DarkBtn, OutlineBtn } from '@/shared/components/GrayKpi'
import { DocEmpty, DocNavItem, DocSplit, DocSubTabs, StatusPill } from './docsUi'
import { MOCK_DEFAULT_CHECKLISTS, MOCK_WORKITEM_CHECKLISTS } from '@/mock/uxEnhancements'
import { MOCK_CLIENTS, MOCK_USERS } from '@/mock/data'
import {
  eligibleAssignees,
  useCustomChecklists,
  type ChecklistAssignee,
  type CustomChecklist,
  type CustomSubHead,
} from '@/shared/hooks/useCustomChecklists'
import { useCommOutbox } from '@/shared/hooks/useCommOutbox'
import { usePermission } from '@/shared/hooks/usePermission'
import { useAuthStore } from '@/shared/hooks/useAuthStore'

type CheckCat = 'default' | 'custom' | 'workitem'

function clientLabel(c: typeof MOCK_CLIENTS[number]) {
  return c.trade_name ?? c.legal_name
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function emptySub(): CustomSubHead {
  return { id: uid(), title: '', items: [{ id: uid(), label: '', done: false }] }
}

function progress(cl: CustomChecklist) {
  const total = cl.subHeads.reduce((n, s) => n + s.items.length, 0)
  const done = cl.subHeads.reduce((n, s) => n + s.items.filter(i => i.done).length, 0)
  return { total, done }
}

export function ChecklistsPanel() {
  const { isAdmin, isArticle } = usePermission()
  const user = useAuthStore(s => s.user)
  const canDefault = isAdmin() || isArticle()
  const navigate = useNavigate()
  const enqueue = useCommOutbox(s => s.enqueue)
  const lists = useCustomChecklists(s => s.lists)
  const addList = useCustomChecklists(s => s.addList)
  const toggleItem = useCustomChecklists(s => s.toggleItem)
  const removeList = useCustomChecklists(s => s.removeList)

  const [cat, setCat] = useState<CheckCat>(canDefault ? 'default' : 'custom')
  const [defaultCategoryId, setDefaultCategoryId] = useState(MOCK_DEFAULT_CHECKLISTS[0]?.id ?? '')
  const [shareChecklistOpen, setShareChecklistOpen] = useState(false)
  const [shareClient, setShareClient] = useState('')
  const [openCustom, setOpenCustom] = useState<string | null>(null)
  const [openWork, setOpenWork] = useState(MOCK_WORKITEM_CHECKLISTS[0]?.id ?? null)
  const [formOpen, setFormOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [subs, setSubs] = useState<CustomSubHead[]>([emptySub()])
  const [assigneeIds, setAssigneeIds] = useState<number[]>([])

  const assignable = useMemo(() => {
    if (!user) return []
    return eligibleAssignees(user.role, MOCK_USERS, user.id)
  }, [user])

  const customLists = lists
  const activeCustom = customLists.find(c => c.id === openCustom) ?? customLists[0]
  const activeDefault = MOCK_DEFAULT_CHECKLISTS.find(c => c.id === defaultCategoryId) ?? MOCK_DEFAULT_CHECKLISTS[0]
  const activeWork = MOCK_WORKITEM_CHECKLISTS.find(c => c.id === openWork)

  function resetForm() {
    setFormOpen(false)
    setTitle('')
    setSubs([emptySub()])
    setAssigneeIds([])
  }

  function toggleAssignee(id: number) {
    setAssigneeIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  }

  function saveCustom() {
    if (!user) return
    const cleanSubs = subs
      .map(s => ({
        ...s,
        title: s.title.trim(),
        items: s.items.filter(i => i.label.trim()).map(i => ({ ...i, label: i.label.trim() })),
      }))
      .filter(s => s.title && s.items.length)
    if (!title.trim() || !cleanSubs.length) {
      toast.error('Add a title, at least one sub-head, and checklist options.')
      return
    }
    const picked = assignable.filter(u => assigneeIds.includes(u.id))
    if (user.role === 'article' && picked.some(u => u.role === 'article')) {
      toast.error('An article cannot assign a checklist to another article.')
      return
    }
    const assignees: ChecklistAssignee[] = picked.map(u => ({ id: u.id, name: u.full_name, role: u.role }))
    addList({
      title: title.trim(),
      subHeads: cleanSubs,
      createdById: user.id,
      createdByName: user.full_name,
      createdByRole: user.role,
      assignees,
    })
    resetForm()
    setCat('custom')
    toast.success(assignees.length ? `Checklist saved and assigned to ${assignees.map(a => a.name).join(', ')}.` : 'Checklist saved.')
  }

  function confirmDefaultChecklistShare() {
    if (!activeDefault || !shareClient) {
      toast.error('Select a customer to share with.')
      return
    }
    enqueue({
      kind: 'checklist_share',
      client: shareClient,
      subject: `Document checklist — ${activeDefault.filing}`,
      content: `Please provide the following documents for ${activeDefault.filing} registration / compliance:\n\n${activeDefault.items.map(it => `• ${it.name}`).join('\n')}\n\nShare copies or uploads via the client portal at the earliest.`,
    })
    setShareChecklistOpen(false)
    setShareClient('')
    toast.success(`Checklist sent to ${shareClient} via Communication.`)
    navigate(`/communication?client=${encodeURIComponent(shareClient)}`)
  }

  function requestMissing(work: typeof MOCK_WORKITEM_CHECKLISTS[number]) {
    const missing = work.items.filter(i => i.status === 'missing')
    if (!missing.length) return
    enqueue({
      kind: 'doc_request',
      client: work.client,
      subject: `Document request — ${work.title}`,
      content: `Please share the following documents for work item “${work.title}”:\n\n${missing.map(m => `• ${m.name}`).join('\n')}\n\nKindly upload at the earliest so we can proceed.`,
    })
    toast.success(`Request sent to ${work.client} via Communication.`)
    navigate(`/communication?client=${encodeURIComponent(work.client)}`)
  }

  const cats: { id: CheckCat; label: string; icon: typeof CheckSquare; hide?: boolean }[] = [
    { id: 'default', label: 'Default checklist', icon: ClipboardList, hide: !canDefault },
    { id: 'custom', label: 'Customized checklist', icon: CheckSquare },
    { id: 'workitem', label: 'Workitem checklist', icon: Briefcase },
  ]

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <DocSubTabs
        active={cat}
        onChange={setCat}
        tabs={cats.filter(c => !c.hide)}
      />

      {cat === 'default' && canDefault && (
        <div className="flex-1 min-h-0 overflow-auto p-4">
          {!activeDefault ? <DocEmpty title="No default checklists loaded" /> : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                <div className="min-w-[220px] flex-1 max-w-md">
                  <label className="block text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: G.secondary }}>
                    Registration / category
                  </label>
                  <select
                    value={defaultCategoryId}
                    onChange={e => setDefaultCategoryId(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm"
                    style={{ border: `1px solid ${G.border}`, color: G.primary }}
                  >
                    {MOCK_DEFAULT_CHECKLISTS.map(cl => (
                      <option key={cl.id} value={cl.id}>{cl.category}</option>
                    ))}
                  </select>
                </div>
                <OutlineBtn onClick={() => setShareChecklistOpen(true)}>
                  <Share2 className="h-3.5 w-3.5" />Share via Communication
                </OutlineBtn>
              </div>
              <h3 className="text-base font-bold mb-1" style={{ color: G.primary }}>{activeDefault.filing}</h3>
              <p className="text-xs mb-4" style={{ color: G.secondary }}>
                Master statutory registration checklist — mandatory documents for this category.
              </p>
              <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${G.border}` }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ background: G.canvas, color: G.secondary }}>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2">Document</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2">Required</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeDefault.items.map(it => (
                      <tr key={it.name} style={{ borderTop: `1px solid ${G.border}` }}>
                        <td className="px-4 py-2.5">{it.name}</td>
                        <td className="px-4 py-2.5"><StatusPill label="Mandatory" tone="muted" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {shareChecklistOpen && activeDefault && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(43,47,51,0.4)' }}
          onClick={e => { if (e.target === e.currentTarget) setShareChecklistOpen(false) }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: `1px solid ${G.border}` }}>
            <h3 className="text-sm font-bold mb-2" style={{ color: G.primary }}>Share checklist via Communication</h3>
            <p className="text-xs mb-3" style={{ color: G.secondary }}>
              Sends the “{activeDefault.filing}” document list ({activeDefault.items.length} items) to the customer thread.
            </p>
            <select value={shareClient} onChange={e => setShareClient(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-sm mb-3" style={{ border: `1px solid ${G.border}` }}>
              <option value="">Select customer…</option>
              {MOCK_CLIENTS.map(c => <option key={c.id} value={clientLabel(c)}>{clientLabel(c)}</option>)}
            </select>
            <div className="flex gap-2">
              <OutlineBtn onClick={() => setShareChecklistOpen(false)}>Cancel</OutlineBtn>
              <DarkBtn onClick={confirmDefaultChecklistShare}><Share2 className="h-3.5 w-3.5" />Send in Communication</DarkBtn>
            </div>
          </div>
        </div>
      )}

      {cat === 'custom' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-end gap-3 px-4 py-2 flex-wrap shrink-0"
            style={{ borderBottom: `1px solid ${G.border}` }}>
            <DarkBtn className="!text-xs !py-1.5" onClick={() => setFormOpen(true)}><Plus className="h-3.5 w-3.5" />Add a checklist</DarkBtn>
          </div>
          {customLists.length === 0 ? (
            <DocEmpty
              title="No customized checklists"
              hint="Use Add a checklist to create title, sub-heads, options, and assignees."
            />
          ) : (
            <DocSplit
              sidebar={customLists.map(cl => {
                const { total, done } = progress(cl)
                return (
                  <DocNavItem
                    key={cl.id}
                    active={(openCustom ?? customLists[0]?.id) === cl.id}
                    title={cl.title}
                    sub={cl.assignees.length
                      ? `From ${cl.createdByName} · To ${cl.assignees.map(a => a.name).join(', ')}`
                      : `From ${cl.createdByName}`}
                    meta={`${done}/${total} done`}
                    onClick={() => setOpenCustom(cl.id)}
                  />
                )
              })}
            >
              {!activeCustom ? null : (
                <>
                  <div className="flex items-start justify-between mb-4 gap-3">
                    <div>
                      <h3 className="text-base font-bold" style={{ color: G.primary }}>{activeCustom.title}</h3>
                      <p className="text-xs mt-1" style={{ color: G.secondary }}>
                        Created by {activeCustom.createdByName}
                        {activeCustom.assignees.length ? ` · Assigned to ${activeCustom.assignees.map(a => a.name).join(', ')}` : ''}
                      </p>
                    </div>
                    {user && activeCustom.createdById === user.id && (
                      <button type="button" className="text-xs font-semibold" style={{ color: '#B42318' }}
                        onClick={() => { removeList(activeCustom.id); toast.success('Checklist removed') }}>
                        <Trash2 className="h-3.5 w-3.5 inline mr-1" />Remove
                      </button>
                    )}
                  </div>
                  {activeCustom.subHeads.map(sub => (
                    <div key={sub.id} className="mb-5 rounded-xl p-4" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                      <p className="text-[11px] font-bold uppercase tracking-wide mb-2" style={{ color: G.secondary }}>{sub.title}</p>
                      <ul className="space-y-2">
                        {sub.items.map(it => (
                          <li key={it.id}>
                            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                              <input type="checkbox" checked={it.done}
                                onChange={() => toggleItem(activeCustom.id, sub.id, it.id)} />
                              <span style={{ color: G.primary, textDecoration: it.done ? 'line-through' : undefined }}>{it.label}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </DocSplit>
          )}
        </div>
      )}

      {cat === 'workitem' && (
        <DocSplit
          sidebar={MOCK_WORKITEM_CHECKLISTS.map(cl => {
            const missing = cl.items.filter(i => i.status === 'missing').length
            return (
              <DocNavItem
                key={cl.id}
                active={openWork === cl.id}
                title={cl.title}
                sub={cl.client}
                meta={missing ? `${missing} pending from client` : 'All items received'}
                onClick={() => setOpenWork(cl.id)}
              />
            )
          })}
        >
          {!activeWork ? null : (
            <>
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold" style={{ color: G.primary }}>{activeWork.title}</h3>
                  <p className="text-xs mt-0.5" style={{ color: G.secondary }}>{activeWork.client}</p>
                </div>
                {activeWork.items.some(i => i.status === 'missing') && (
                  <DarkBtn className="!text-xs !py-1.5" onClick={() => requestMissing(activeWork)}>
                    <Send className="h-3.5 w-3.5" />Request
                  </DarkBtn>
                )}
              </div>
              <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${G.border}` }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ background: G.canvas, color: G.secondary }}>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2">Work item document</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeWork.items.map(it => (
                      <tr key={it.name} style={{ borderTop: `1px solid ${G.border}` }}>
                        <td className="px-4 py-2.5">{it.name}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill label={it.status === 'received' ? 'Received' : 'Not received'} tone={it.status === 'received' ? 'ok' : 'warn'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {activeWork.items.every(i => i.status === 'received') && (
                <p className="text-xs mt-3" style={{ color: G.secondary }}>Nothing to request — all work-item papers are in.</p>
              )}
            </>
          )}
        </DocSplit>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(43,47,51,0.4)' }}
          onClick={e => { if (e.target === e.currentTarget) resetForm() }}>
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-5" style={{ border: `1px solid ${G.border}` }}>
            <h3 className="text-sm font-bold mb-1" style={{ color: G.primary }}>New custom checklist</h3>
            <p className="text-xs mb-4" style={{ color: G.secondary }}>
              {user?.role === 'article'
                ? 'You can assign this to a CA Admin. Article-to-article assignment is not allowed.'
                : 'Assign to Article students. They will see it under Customized checklists.'}
            </p>
            <label className="block text-xs font-semibold mb-1" style={{ color: G.secondary }}>Title</label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Client onboarding pack"
              className="w-full rounded-xl px-3 py-2 text-sm mb-4 outline-none" style={{ border: `1px solid ${G.border}` }} />

            <p className="text-xs font-semibold mb-2" style={{ color: G.secondary }}>Assign to</p>
            {assignable.length === 0 ? (
              <p className="text-xs mb-4" style={{ color: G.secondary }}>No eligible assignees for your role.</p>
            ) : (
              <div className="rounded-xl p-3 mb-4 space-y-2" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                {assignable.map(u => (
                  <label key={u.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={assigneeIds.includes(u.id)} onChange={() => toggleAssignee(u.id)} />
                    <span style={{ color: G.primary }}>{u.full_name}</span>
                    <span className="text-[10px] font-semibold uppercase" style={{ color: G.secondary }}>
                      {u.role === 'article' ? 'Article' : u.role === 'super_admin' ? 'Super Admin' : 'CA Admin'}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {subs.map((sub, si) => (
              <div key={sub.id} className="rounded-xl p-3 mb-3" style={{ background: G.canvas, border: `1px solid ${G.border}` }}>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold" style={{ color: G.secondary }}>Sub-head {si + 1}</label>
                  {subs.length > 1 && (
                    <button type="button" className="text-[11px] font-semibold" style={{ color: '#B42318' }}
                      onClick={() => setSubs(s => s.filter(x => x.id !== sub.id))}>Remove sub-head</button>
                  )}
                </div>
                <input value={sub.title} placeholder="e.g. KYC"
                  onChange={e => setSubs(s => s.map(x => x.id === sub.id ? { ...x, title: e.target.value } : x))}
                  className="w-full rounded-xl px-3 py-2 text-sm mb-2 outline-none" style={{ border: `1px solid ${G.border}`, background: G.white }} />
                {sub.items.map(it => (
                  <input key={it.id} value={it.label} placeholder="Checklist option"
                    onChange={e => setSubs(s => s.map(x => x.id !== sub.id ? x : {
                      ...x, items: x.items.map(i => i.id === it.id ? { ...i, label: e.target.value } : i),
                    }))}
                    className="w-full rounded-xl px-3 py-2 text-sm mb-1.5 outline-none" style={{ border: `1px solid ${G.border}`, background: G.white }} />
                ))}
                <button type="button" className="text-xs font-semibold mt-1" style={{ color: G.brand }}
                  onClick={() => setSubs(s => s.map(x => x.id !== sub.id ? x : {
                    ...x, items: [...x.items, { id: uid(), label: '', done: false }],
                  }))}>+ Add option</button>
              </div>
            ))}
            <button type="button" className="text-xs font-semibold mb-4" style={{ color: G.brand }}
              onClick={() => setSubs(s => [...s, emptySub()])}>+ Add sub-head</button>
            <div className="flex gap-2">
              <OutlineBtn onClick={resetForm}>Cancel</OutlineBtn>
              <DarkBtn onClick={saveCustom}>Save checklist</DarkBtn>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
