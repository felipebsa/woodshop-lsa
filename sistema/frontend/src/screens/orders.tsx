import { CalendarDays, Columns3, Pin, Plus, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ColumnForm, ColumnsPanel, withoutColumn } from '@/components/columns'
import { OrderGrid } from '@/components/grid'
import { OrderForm } from '@/components/order-form'
import { OrderList } from '@/components/order-list'
import { BulkBar, SelectButton, useSelection } from '@/components/select'
import { confirm, Empty, Failed, Field, FormModal, Loading, notify, PageHeader, Pages, SearchInput, Tabs } from '@/components/ui'
import { attempt, setPinned } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { many, shortDay } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card, OwnColumn, Settings } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

type List = { items: Card[]; total: number; pages: number; counts: Record<string, number>; sums: { price: number; paid: number } }
const FILTERS = [['', 'Filtrar'], ['late', 'Atrasados ou apertados'], ['waiting', 'Falta material'], ['ready', 'Podem começar'], ['doing', 'Na bancada'], ['paused', 'Parados'], ['done', 'Prontos'], ['unpaid', 'Falta receber'], ['outsourced', 'De empresas']]
const VIEWS = [['active', 'Em produção'], ['quote', 'Orçamentos'], ['delivered', 'Entregues'], ['archive', 'Arquivo']]

export function Orders() {
  const { get, set } = useParams(), sheet = useSheet()
  const view = get('v') || 'active', filter = view === 'active' ? get('f') : '', search = get('q'), sort = get('o'), desc = !!get('d'), page = Number(get('p')) || 1
  const path = `/orders?view=${view}&filter=${filter}&search=${encodeURIComponent(search)}&sort=${sort}&desc=${desc}&page=${page}&limit=100`
  const { data, error, retry } = useGet<List>(path)
  const { data: workspace, save } = useWorkspace(), stages = useGet<Settings>('/settings').data?.stages
  const selection = useSelection(), { clear } = selection
  const [creating, setCreating] = useState(false), [moving, setMoving] = useState(false), [column, setColumn] = useState<OwnColumn | 'new' | null>(null), [panel, setPanel] = useState<Element | null>(null)
  const last = useRef<List>(undefined), order = useRef<{ path: string; ids: number[] }>({ path: '', ids: [] })
  if (data) last.current = data
  const list = data ?? last.current
  // enquanto ela edita, a linha não muda de lugar: a ordem só se refaz ao filtrar, ordenar ou voltar para a tela
  if (data && order.current.path !== path) order.current = { path, ids: data.items.map(o => o.id) }
  const place = (o: Card) => { const n = order.current.ids.indexOf(o.id); return n < 0 ? -1 : n }
  const items = [...(list?.items ?? [])].sort((a, b) => place(a) - place(b)), ids = items.map(o => o.id)
  useEffect(() => { clear() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [view, filter, search, page])
  useEffect(() => { if (data && page > data.pages) set({ p: null }) })

  const chosen = items.filter(o => selection.picked.has(o.id))
  const before = async (where: 'archive' | 'trash') => {
    const busy = chosen.filter(o => o.status === 'active').length
    return !busy || confirm({ title: where === 'archive' ? 'Arquivar pedidos em produção?' : 'Mandar para a lixeira?', text: `${many(busy, 'pedido está', 'pedidos estão')} em produção e ${busy === 1 ? 'sai' : 'saem'} da fila da oficina. Dá para trazer de volta em Lixeira e arquivo.`, yes: where === 'archive' ? 'Arquivar' : 'Mandar para a lixeira', bad: where === 'trash' })
  }
  return (
    <>
      <PageHeader title="Pedidos"><SearchInput value={search} onChange={q => set({ q, p: null })} placeholder="Buscar pedido, cliente ou número" /><button className="botao botao-acao max-sm:w-full" onClick={() => setCreating(true)}><Plus />Novo pedido</button></PageHeader>
      <div className={`mb-3 flex flex-wrap items-center gap-2 ${selection.on ? 'md:hidden' : ''}`}>
        <Tabs label="Mostrar" value={view === 'lost' ? 'quote' : view} onChange={v => set({ v: v === 'active' ? null : v, f: null, p: null, o: null, d: null })} options={VIEWS.map(([id, name]) => ({ id, name, count: list?.counts[id] ?? 0 }))} />
        <span className="flex items-center gap-2 md:ml-auto max-md:w-full">
          {view === 'active' && <select aria-label="Filtro" className="campo filtro" data-ligado={!!filter || undefined} value={filter} onChange={e => set({ f: e.target.value || null, p: null })}>{FILTERS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}
          {(view === 'quote' || view === 'lost') && <select aria-label="Filtro" className="campo filtro" value={view} onChange={e => set({ v: e.target.value, p: null })}><option value="quote">Esperando resposta</option><option value="lost">Recusados</option></select>}
          <button className="botao botao-linha max-md:hidden" onClick={e => setPanel(e.currentTarget)}><Columns3 />Colunas</button>
          <SelectButton selection={selection} />
        </span>
      </div>
      {selection.on && <div className="mb-3"><BulkBar selection={selection} all={ids} type="order" one="pedido" more="pedidos" before={before} archived={view === 'archive'}>
        {view === 'active' && <button className="botao botao-leve" disabled={!chosen.length} onClick={async () => { if (await setPinned(selection.ids, true)) clear() }}><Pin />Passar na frente</button>}
        {(view === 'active' || view === 'quote') && <button className="botao botao-leve" disabled={!chosen.length} onClick={() => setMoving(true)}><CalendarDays />Mudar entrega</button>}
        {view === 'archive' && <button className="botao botao-leve" disabled={!chosen.length} onClick={() => attempt(async () => { await send('POST', '/shelf/restore', { items: selection.ids.map(id => ({ type: 'order', id })) }); clear(); notify('Pedidos de volta na lista') })}><Undo2 />Tirar do arquivo</button>}
      </BulkBar></div>}
      {error && !list ? <Failed error={error} retry={retry} /> : !list || !workspace || !stages ? <Loading /> : !items.length
        ? <Empty title={search ? `Nada encontrado para “${search}”` : filter ? 'Nenhum pedido nesta situação' : view === 'archive' ? 'O arquivo está vazio' : 'Nenhum pedido aqui'}>{(search || filter) && <button className="botao botao-linha" onClick={() => set({ q: null, f: null })}>Mostrar todos</button>}{!search && view === 'archive' && 'Pedidos arquivados saem das listas e continuam nos relatórios.'}</Empty>
        : <div className={data ? '' : 'opacity-60'}>
            <div className="max-md:hidden"><OrderGrid key={path} orders={items} view={view} workspace={workspace} stages={stages} selection={selection} sort={sort} desc={desc} sums={list.sums} total={list.total} onSort={(o, d) => set({ o: o || null, d: d ? '1' : null, p: null })} onSaveWorkspace={save} onNewColumn={() => setColumn('new')} onEditColumn={setColumn} onRemoveColumn={c => save(withoutColumn(workspace, c.key), `Coluna ${c.name} excluída`)} /></div>
            <div className="md:hidden"><OrderList orders={items} selection={selection} /></div>
            {list.pages > 1 ? <div className="mt-3"><Pages page={page} pages={list.pages} total={list.total} onPage={n => { set({ p: n > 1 ? String(n) : null }); scrollTo(0, 0) }} one="pedido" more="pedidos" /></div> : <p className="border-t border-linha pt-3 text-cinza md:hidden">{many(list.total, 'pedido', 'pedidos')}</p>}
          </div>}
      {panel && <ColumnsPanel anchor={panel} onClose={() => setPanel(null)} onNew={() => setColumn('new')} />}
      {column && workspace && <ColumnForm workspace={workspace} column={column === 'new' ? undefined : column} onClose={() => setColumn(null)} />}
      {creating && <OrderForm onClose={() => setCreating(false)} onSaved={id => { setCreating(false); sheet.open('pedido', id) }} />}
      {moving && <MoveDate ids={selection.ids} onClose={() => setMoving(false)} onDone={clear} />}
    </>
  )
}

function MoveDate({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone: () => void }) {
  const [day, setDay] = useState('')
  return <FormModal title={`Mudar a entrega de ${many(ids.length, 'pedido', 'pedidos')}`} save="Mudar" onClose={onClose} onSave={async () => {
    const before = await send<unknown[]>('POST', '/orders/cells', { changes: ids.map(id => ({ id, due_date: day })) })
    onDone()
    notify(`Entrega mudou para ${shortDay(day)}`, before.length ? () => send('POST', '/orders/cells', { changes: before }) : undefined)
  }}><Field label="Nova data"><input required type="date" className="campo" value={day} onChange={e => setDay(e.target.value)} /></Field></FormModal>
}
