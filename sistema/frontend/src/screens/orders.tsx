import { Archive, CalendarDays, Pin, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { OrderForm } from '@/components/order-form'
import { OrderList } from '@/components/order-list'
import { Empty, Failed, Field, FormModal, Loading, notify, PageHeader, Pages, SearchInput, Tabs } from '@/components/ui'
import { attempt, put, setPinned } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { many, shortDay } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card } from '@/lib/types'

type List = { items: Card[]; total: number; pages: number; counts: Record<string, number> }
const FILTERS = [['', 'Todos'], ['late', 'Atrasados ou em risco'], ['doing', 'Na bancada'], ['ready', 'Podem começar'], ['waiting', 'Esperando material'], ['paused', 'Parados'], ['done', 'Prontos'], ['outsourced', 'Para empresas'], ['unpaid', 'Falta receber']]

export function Orders() {
  const { get, set } = useParams(), sheet = useSheet()
  const view = get('v') || 'active', filter = get('f'), search = get('q'), page = Number(get('p')) || 1
  const path = `/orders?view=${view}&filter=${view === 'active' ? filter : ''}&search=${encodeURIComponent(search)}&page=${page}`
  const { data, error, retry } = useGet<List>(path)
  const last = useRef<List>(undefined)
  if (data) last.current = data
  const list = data ?? last.current
  const [picked, setPicked] = useState<Set<number>>(new Set()), [creating, setCreating] = useState(false), [moving, setMoving] = useState(false)
  const anchor = useRef(0)
  useEffect(() => { setPicked(new Set()) }, [view, filter, search, page])
  useEffect(() => { if (data && page > data.pages) set({ p: null }) })
  const pick = (id: number, range: boolean) => {
    const ids = list!.items.map(o => o.id), next = new Set(picked)
    if (range && ids.includes(anchor.current)) { const [a, b] = [ids.indexOf(anchor.current), ids.indexOf(id)].sort((x, y) => x - y); ids.slice(a, b + 1).forEach(i => next.add(i)) }
    else if (next.has(id)) next.delete(id); else next.add(id)
    anchor.current = id
    setPicked(next)
  }
  const ids = [...picked], names = many(ids.length, 'pedido', 'pedidos')
  const shelve = async (where: 'archive' | 'trash') => { if (await put(where, ids.map(id => ({ type: 'order' as const, id })), names)) setPicked(new Set()) }
  const all = !!list?.items.length && list.items.every(o => picked.has(o.id))
  return (
    <>
      <PageHeader title="Pedidos"><SearchInput value={search} onChange={q => set({ q, p: null })} placeholder="Buscar pedido, cliente ou número" /><button className="botao botao-acao max-sm:w-full" onClick={() => setCreating(true)}><Plus />Novo pedido</button></PageHeader>
      <Tabs label="Situação" value={view} onChange={v => set({ v: v === 'active' ? null : v, f: null, p: null })} options={[{ id: 'active', name: 'Em produção' }, { id: 'quote', name: 'Orçamentos' }, { id: 'delivered', name: 'Entregues' }, { id: 'lost', name: 'Recusados' }, { id: 'archive', name: 'Arquivo' }].map(o => ({ ...o, count: list?.counts[o.id] ?? 0 }))} />
      {view === 'active' && <div role="group" aria-label="Filtro" className="fila-abas mt-2">{FILTERS.map(([id, name]) => <button key={id} aria-pressed={filter === id} onClick={() => set({ f: id || null, p: null })} className="min-h-8 whitespace-nowrap rounded-full border border-linha px-3 text-sm text-cinza hover:border-campo aria-pressed:border-acao aria-pressed:bg-acao aria-pressed:text-na-acao max-md:min-h-10">{name}</button>)}</div>}
      <div className="mt-3">
        {error && !list ? <Failed error={error} retry={retry} /> : !list ? <Loading /> : !list.items.length
          ? <Empty title={search ? `Nada encontrado para “${search}”` : filter ? 'Nenhum pedido nesta situação' : view === 'archive' ? 'O arquivo está vazio' : 'Nenhum pedido aqui'}>{search && <button className="botao botao-linha" onClick={() => set({ q: null })}>Limpar busca</button>}{!search && view === 'archive' && 'Pedidos entregues podem vir para cá quando a lista ficar grande. Eles continuam nos relatórios.'}</Empty>
          : <div className={data ? '' : 'opacity-60'}>
              <label className="flex min-h-11 items-center gap-1 text-cinza"><span className="grid size-11 place-items-center"><input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(list.items.map(o => o.id)))} /></span>{ids.length ? `${ids.length} de ${list.total} marcados` : 'Marcar todos desta página'}</label>
              <OrderList orders={list.items} picked={picked} onPick={pick} />
              <Pages page={page} pages={list.pages} total={list.total} onPage={n => { set({ p: n > 1 ? String(n) : null }); scrollTo(0, 0) }} one="pedido" more="pedidos" />
            </div>}
      </div>
      {ids.length > 0 && <div role="toolbar" aria-label="Ações para os marcados" className="fixed inset-x-3 bottom-20 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto rounded-xl border border-borda bg-cartao p-1.5 shadow-xl lg:bottom-5">
        <span className="num whitespace-nowrap px-2 font-semibold">{names}</span>
        {view === 'active' && <button className="botao botao-leve" onClick={async () => { if (await setPinned(ids, true)) setPicked(new Set()) }}><Pin />Passar na frente</button>}
        {(view === 'active' || view === 'quote') && <button className="botao botao-leve" onClick={() => setMoving(true)}><CalendarDays />Mudar entrega</button>}
        {view === 'archive' ? <button className="botao botao-leve" onClick={() => attempt(async () => { await send('POST', '/shelf/restore', { items: ids.map(id => ({ type: 'order', id })) }); setPicked(new Set()); notify('Pedidos restaurados') })}>Restaurar</button> : view !== 'active' && <button className="botao botao-leve" onClick={() => shelve('archive')}><Archive />Arquivar</button>}
        <button className="botao botao-leve text-ruim" onClick={() => shelve('trash')}><Trash2 />Excluir</button>
        <button className="icone" aria-label="Desmarcar" onClick={() => setPicked(new Set())}><X /></button>
      </div>}
      {creating && <OrderForm onClose={() => setCreating(false)} onSaved={id => { setCreating(false); sheet.open('pedido', id) }} />}
      {moving && <MoveDate ids={ids} onClose={() => setMoving(false)} onDone={() => setPicked(new Set())} />}
    </>
  )
}

function MoveDate({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone: () => void }) {
  const [day, setDay] = useState('')
  return <FormModal title={`Mudar a entrega de ${many(ids.length, 'pedido', 'pedidos')}`} save="Mudar" onClose={onClose} onSave={async () => {
    const before = await send<{ id: number; due_date: string | null }[]>('POST', '/orders/bulk', { ids, due_date: day })
    onDone()
    const groups = new Map<string, number[]>()
    for (const b of before) if (b.due_date) groups.set(b.due_date, [...(groups.get(b.due_date) ?? []), b.id])
    notify(`Entrega mudou para ${shortDay(day)}`, async () => { for (const [due_date, list] of groups) await send('POST', '/orders/bulk', { ids: list, due_date }) })
  }}><Field label="Nova data"><input required type="date" className="campo" value={day} onChange={e => setDay(e.target.value)} /></Field></FormModal>
}
