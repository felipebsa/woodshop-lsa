import { Archive, Check, Ellipsis, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Swatch } from '@/components/bits'
import { IssueForm } from '@/components/order-sheet'
import { BulkBar, SelectButton, Tick, useSelection } from '@/components/select'
import { Combo, Empty, Failed, Field, FormModal, Loading, Menu, Modal, notify, NumberInput, PageHeader, SearchInput, Tabs } from '@/components/ui'
import { attempt, put } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { CATEGORIES, finds, many, moment, money, near, readNumber, withUnit } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import { useSession } from '@/lib/session'
import type { Category, Material, MaterialSheet as Sheet, Offcut } from '@/lib/types'

/** Mesma tela para a gestão e para a oficina; a oficina não vê preço nem edita. */
export function Materials() {
  const { get, set } = useParams()
  const boss = useSession().user.role === 'manager'
  const view = get('v') || 'estoque', search = get('q')
  const [creating, setCreating] = useState(false), [cutting, setCutting] = useState(false)
  return (
    <>
      <PageHeader title="Materiais">{view !== 'sobras' && <SearchInput value={search} onChange={q => set({ q })} placeholder="Buscar material" />}{view === 'sobras' ? <button className="botao botao-acao max-sm:w-full" onClick={() => setCutting(true)}><Plus />Guardar sobra</button> : boss && <button className="botao botao-acao max-sm:w-full" onClick={() => setCreating(true)}><Plus />Novo material</button>}</PageHeader>
      <Tabs label="Materiais" value={view} onChange={v => set({ v: v === 'estoque' ? null : v, c: null, q: null })} options={[{ id: 'estoque', name: 'Estoque' }, { id: 'sobras', name: 'Sobras de chapa' }, ...(boss ? [{ id: 'arquivo', name: 'Arquivo' }] : [])]} />
      <div className="mt-4">{view === 'sobras' ? <Offcuts /> : <Stock key={view} archived={view === 'arquivo'} search={search} />}</div>
      {creating && <MaterialForm onClose={() => setCreating(false)} />}
      {cutting && <OffcutForm onClose={() => setCutting(false)} />}
    </>
  )
}

function Stock({ archived, search }: { archived: boolean; search: string }) {
  const { get, set } = useParams(), sheet = useSheet()
  const boss = useSession().user.role === 'manager'
  const selection = useSelection()
  const { data, error, retry } = useGet<Material[]>(`/materials${archived ? '?archived=true' : ''}`)
  if (error) return <Failed error={error} retry={retry} />
  if (!data) return <Loading />
  const category = get('c'), found = data.filter(m => (!category || m.category === category) && finds(search, m.name, m.place, m.supplier ?? ''))
  const present = Object.keys(CATEGORIES).filter(c => data.some(m => m.category === c))
  if (!data.length) return <Empty title={archived ? 'O arquivo está vazio' : 'Nenhum material cadastrado'}>{!archived && 'Cadastre as chapas e fitas que vocês mais usam, com a quantidade de hoje.'}</Empty>
  return (
    <>
      <div className={`mb-3 flex flex-wrap items-center gap-2 ${selection.on ? 'md:hidden' : ''}`}>{present.length > 1 && <select aria-label="Tipo" className="campo filtro" data-ligado={!!category || undefined} value={category} onChange={e => set({ c: e.target.value || null })}><option value="">Todos os tipos</option>{present.map(c => <option key={c} value={c}>{CATEGORIES[c]}</option>)}</select>}{boss && <SelectButton selection={selection} />}</div>
      {selection.on && <BulkBar selection={selection} all={found.map(m => m.id)} type="material" one="material" more="materiais" archived={archived} />}
      <div className="hidden gap-4 py-2 text-cinza md:grid md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_6rem]"><span>Material</span><span>No estoque</span><span>Separado para pedidos</span><span>A caminho</span><span className="text-right">{boss && 'Preço'}</span></div>
      <ul>{found.map(m => {
        const free = m.stock - (m.reserved ?? 0), short = (m.to_buy ?? 0) > 0
        return <li key={m.id} className={`flex items-center border-t border-linha ${selection.picked.has(m.id) ? 'bg-suave' : 'hover:bg-lado'}`}>{selection.on && <Tick id={m.id} name={m.name} selection={selection} all={found.map(x => x.id)} />}<button onClick={() => sheet.open('material', m.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 text-left md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_6rem]">
          <span className="flex min-w-0 items-center gap-3"><Swatch color={m.color} /><span className="min-w-0"><span className="block truncate font-semibold">{m.name}</span><span className={`block text-sm ${short ? 'font-medium text-alerta' : 'text-cinza'}`}>{short ? `Comprar ${withUnit(m.to_buy!, m.unit)}` : m.place || CATEGORIES[m.category]}</span></span></span>
          <span className="num font-semibold max-md:text-right">{withUnit(m.stock, m.unit)}{!!m.reserved && <span className="block text-sm font-normal text-cinza md:hidden">{withUnit(Math.max(0, free), m.unit)} livres</span>}</span>
          <span className="num text-cinza max-md:hidden">{m.reserved ? withUnit(m.reserved, m.unit) : ''}</span><span className="num text-cinza max-md:hidden">{m.coming ? withUnit(m.coming, m.unit) : ''}</span><span className="num text-right max-md:hidden">{m.price !== undefined && money(m.price)}</span>
        </button></li>
      })}</ul>
      {!found.length && <Empty title={`Nada encontrado${search ? ` para “${search}”` : ''}`} />}
      <p className="border-t border-linha pt-3 text-cinza">{many(found.length, 'material', 'materiais')}</p>
    </>
  )
}

function Offcuts() {
  const { get, set } = useParams(), sheet = useSheet()
  const [w, h, m] = [get('l'), get('a'), get('m')]
  const materials = useGet<Material[]>('/materials')
  const { data, error, retry } = useGet<Offcut[]>(`/offcuts?${new URLSearchParams({ ...(w ? { width: w } : {}), ...(h ? { height: h } : {}), ...(m ? { material_id: m } : {}) })}`)
  const [editing, setEditing] = useState<Offcut | null>(null)
  const digits = (v: string) => { const n = Math.round(readNumber(v)); return n > 0 && n <= 100000 ? String(n) : null }
  return (
    <>
      <div className="mb-4 grid gap-3 grid-cols-2 rounded-xl bg-lado p-4 sm:grid-cols-[8rem_8rem_minmax(0,18rem)]">
        <Field label="Largura (mm)"><input inputMode="numeric" className="campo num" value={w} onChange={e => set({ l: digits(e.target.value) })} placeholder="600" /></Field>
        <Field label="Altura (mm)"><input inputMode="numeric" className="campo num" value={h} onChange={e => set({ a: digits(e.target.value) })} placeholder="400" /></Field>
        <Field label="Chapa" className="max-sm:col-span-2"><select className="campo" value={m} onChange={e => set({ m: e.target.value || null })}><option value="">Qualquer uma</option>{materials.data?.filter(x => x.category === 'sheet').map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <p className="col-span-full text-cinza">Digite o tamanho da peça antes de abrir uma chapa nova. Aparecem só as sobras em que ela cabe, deitada ou em pé.</p>
      </div>
      {error ? <Failed error={error} retry={retry} /> : !data ? <Loading /> : !data.length ? <Empty title={w || h || m ? 'Nenhuma sobra serve para esta peça' : 'Nenhuma sobra guardada'}>{!(w || h || m) && 'Quando sobrar um pedaço que ainda serve, anote o tamanho aqui.'}</Empty> :
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 md:grid-cols-[repeat(2,minmax(0,1fr))]">{data.map(o => {
          const size = 44 / Math.max(o.width, o.height)
          return <li key={o.id} className="item"><span aria-hidden className="grid size-12 shrink-0 place-items-center"><span className="amostra" style={{ background: o.color, width: Math.max(8, o.width * size), height: Math.max(8, o.height * size) }} /></span>
            <span className="min-w-0 flex-1"><span className="num block font-semibold">{o.width} x {o.height} mm</span><button className="ligacao block max-w-full truncate text-left text-cinza" onClick={() => sheet.open('material', o.material_id)}>{o.name}</button>{o.place && <span className="block text-sm text-cinza">{o.place}</span>}</span>
            <button className="botao botao-linha" onClick={() => attempt(async () => { await send('POST', `/offcuts/${o.id}/use`); notify('Sobra usada', () => send('POST', `/offcuts/${o.id}/use?used=false`)) })}><Check />Usei</button>
            <Menu label={`Opções da sobra ${o.width} x ${o.height}`} icon={<Ellipsis />} items={[{ label: 'Editar', icon: <Pencil />, run: () => setEditing(o) }, { label: 'Excluir', icon: <Trash2 />, bad: true, run: () => { put('trash', [{ type: 'offcut', id: o.id }], 'A sobra') } }]} /></li>
        })}</ul>}
      {editing && <OffcutForm offcut={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function OffcutForm({ offcut, onClose }: { offcut?: Offcut; onClose: () => void }) {
  const materials = useGet<Material[]>('/materials')
  const [m, setM] = useState({ id: offcut?.material_id ?? 0, name: offcut?.name ?? '' }), [w, setW] = useState(offcut?.width ?? 0), [h, setH] = useState(offcut?.height ?? 0), [place, setPlace] = useState(offcut?.place ?? '')
  return <FormModal title={offcut ? 'Editar sobra' : 'Guardar sobra'} onClose={onClose} onSave={async () => { await send(offcut ? 'PUT' : 'POST', offcut ? `/offcuts/${offcut.id}` : '/offcuts', { material_id: m.id || null, width: Math.round(w), height: Math.round(h), place }); notify('Sobra guardada') }}>
    <div><span className="rotulo">Chapa</span><Combo label="Chapa" placeholder="Digite o nome da chapa" value={m.name} options={(materials.data ?? []).filter(x => x.category === 'sheet').map(x => ({ id: x.id, name: x.name, color: x.color }))} onPick={setM} /></div>
    <div className="grid grid-cols-2 gap-4"><Field label="Largura"><NumberInput required suffix="mm" value={w} onChange={setW} /></Field><Field label="Altura"><NumberInput required suffix="mm" value={h} onChange={setH} /></Field></div>
    <Field label="Onde ficou"><input className="campo" value={place} maxLength={80} onChange={e => setPlace(e.target.value)} placeholder="Ex.: Cavalete 2" /></Field>
  </FormModal>
}

export function MaterialForm({ material, onClose }: { material?: Material; onClose: () => void }) {
  const [d, setD] = useState({ name: material?.name ?? '', category: (material?.category ?? 'sheet') as Category, unit: material?.unit ?? 'chapa', min_stock: material?.min_stock ?? 0, price: material?.price ?? 0, color: material?.color ?? '#d9d4c7', supplier: material?.supplier ?? '', place: material?.place ?? '', stock: 0 })
  const set = (c: Partial<typeof d>) => setD({ ...d, ...c })
  const unit: Record<Category, string> = { sheet: 'chapa', edge: 'metro', hardware: 'peça', other: 'unidade' }
  return <FormModal title={material ? 'Editar material' : 'Novo material'} onClose={onClose} onSave={async () => { const { stock, ...rest } = d; await send(material ? 'PUT' : 'POST', material ? `/materials/${material.id}` : '/materials', material ? rest : { ...rest, stock }); notify('Material salvo') }}>
    <Field label="Nome"><input data-foco required maxLength={120} className="campo" value={d.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: MDF freijó 18 mm" /></Field>
    <div className="grid grid-cols-2 gap-4">
      <Field label="Tipo"><select className="campo" value={d.category} onChange={e => { const category = e.target.value as Category; set({ category, unit: Object.values(unit).includes(d.unit) ? unit[category] : d.unit }) }}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Contado em"><input required maxLength={20} className="campo" value={d.unit} onChange={e => set({ unit: e.target.value })} list="unidades" /><datalist id="unidades">{['chapa', 'metro', 'peça', 'par', 'lata', 'litro', 'rolo', 'caixa'].map(u => <option key={u} value={u} />)}</datalist></Field>
      {!material && <Field label="Tem hoje"><NumberInput value={d.stock} onChange={stock => set({ stock })} /></Field>}
      <Field label="Avisar abaixo de"><NumberInput value={d.min_stock} onChange={min_stock => set({ min_stock })} /></Field>
      <Field label={`Preço por ${d.unit || 'unidade'}`}><NumberInput prefix="R$" value={d.price} onChange={price => set({ price })} /></Field>
      <Field label="Cor da amostra"><input type="color" className="campo p-1.5" value={d.color} onChange={e => set({ color: e.target.value })} /></Field>
      <Field label="Fornecedor"><input maxLength={120} className="campo" value={d.supplier} onChange={e => set({ supplier: e.target.value })} /></Field>
      <Field label="Onde fica"><input maxLength={80} className="campo" value={d.place} onChange={e => set({ place: e.target.value })} placeholder="Ex.: Baia 2" /></Field>
    </div>
  </FormModal>
}

const REASONS: Record<string, string> = { purchase: 'Compra', use: 'Usado', return: 'Voltou', count: 'Contagem' }
export function MaterialSheet({ id }: { id: number }) {
  const sheet = useSheet()
  const boss = useSession().user.role === 'manager'
  const { data: m, error, retry } = useGet<Sheet>(`/materials/${id}`)
  const [form, setForm] = useState<'edit' | 'count' | 'buy' | 'warn' | null>(null)
  if (!m) return <Modal side title="Material" onClose={sheet.close}><div className="p-5">{error ? <Failed error={error} retry={retry} /> : <Loading />}</div></Modal>
  const close = () => setForm(null)
  return (
    <Modal side title={CATEGORIES[m.category]} onClose={sheet.close} actions={boss && !m.shelf && <><button className="icone" aria-label="Editar" onClick={() => setForm('edit')}><Pencil /></button><Menu label="Mais opções" icon={<Ellipsis />} items={[{ label: 'Arquivar', icon: <Archive />, run: async () => { if (await put('archive', [{ type: 'material', id }], m.name)) sheet.close() } }, { label: 'Excluir', icon: <Trash2 />, bad: true, run: async () => { if (await put('trash', [{ type: 'material', id }], m.name)) sheet.close() } }]} /></>}>
      <div className="p-5">
        <div className="flex items-center gap-4"><span aria-hidden className="amostra size-14 rounded-md" style={{ background: m.color }} /><div className="min-w-0"><h2 className="titulo break-words">{m.name}</h2><p className="text-cinza">{[m.place, m.supplier].filter(Boolean).join(', ')}</p></div></div>
        <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 [&_dd]:num [&_dd]:text-lg [&_dd]:font-semibold [&_dt]:text-cinza"><div><dt>No estoque</dt><dd>{withUnit(m.stock, m.unit)}</dd></div>{m.min_stock > 0 && <div><dt>Avisa abaixo de</dt><dd>{withUnit(m.min_stock, m.unit)}</dd></div>}{m.price !== undefined && <div><dt>Preço</dt><dd>{money(m.price)}</dd></div>}</dl>
        {!m.shelf && <div className="mt-5 flex flex-wrap gap-2">{boss ? <><button className="botao botao-acao" onClick={() => setForm('buy')}>Comprei</button><button className="botao botao-linha" onClick={() => setForm('count')}>Corrigir estoque</button></> : <button className="botao botao-linha" onClick={() => setForm('warn')}><TriangleAlert />Avisar que está acabando</button>}</div>}
      </div>
      {m.coming.length > 0 && <section className="border-t border-linha px-5 py-4"><h3 className="secao mb-1">A caminho</h3>{m.coming.map(p => <p key={p.id} className="item"><span className="flex-1">{withUnit(p.quantity, m.unit)}{boss && p.supplier && `, ${p.supplier}`}</span><span>{p.expected_on ? `chega ${near(p.expected_on)}` : 'sem data'}</span></p>)}</section>}
      <section className="border-t border-linha px-5 py-4"><h3 className="secao mb-1">Pedidos que vão usar</h3>{m.orders.map(o => <button key={o.id} className="item hover:bg-lado" onClick={() => sheet.open('pedido', o.id)}><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.title}</span><span className="block text-cinza">{o.customer}{o.due_date && `, entrega ${near(o.due_date)}`}</span></span><span className="num text-right">{withUnit(o.quantity, m.unit)}{o.short > 0 && <span className="block text-sm font-medium text-alerta">falta {withUnit(o.short, m.unit)}</span>}</span></button>)}{!m.orders.length && <p className="text-cinza">Nenhum pedido da fila precisa deste material.</p>}</section>
      <section className="border-t border-linha px-5 py-4"><h3 className="secao mb-1">Entradas e saídas</h3>{m.moves.map(x => <div key={x.id} className="item"><span className="min-w-0 flex-1">{REASONS[x.reason]}{x.order && <>, <button className="ligacao text-left" onClick={() => sheet.open('pedido', x.order!.id)}>{x.order.title}</button></>}<span className="block text-sm text-cinza">{x.user && `${x.user}, `}{moment(x.created_at)}</span></span><span className={`num font-semibold ${x.quantity > 0 ? 'text-certo' : ''}`}>{x.quantity > 0 ? '+' : ''}{withUnit(x.quantity, m.unit)}</span></div>)}{!m.moves.length && <p className="text-cinza">Nada ainda.</p>}</section>
      {form === 'edit' && <MaterialForm material={m} onClose={close} />}
      {form === 'count' && <CountForm material={m} onClose={close} />}
      {form === 'buy' && <BuyForm lines={[{ ...m, quantity: Math.max(1, m.min_stock) }]} onClose={close} />}
      {form === 'warn' && <IssueForm material={m} onClose={close} />}
    </Modal>
  )
}

function CountForm({ material: m, onClose }: { material: Material; onClose: () => void }) {
  const [n, setN] = useState(m.stock)
  return <FormModal title="Corrigir estoque" onClose={onClose} onSave={async () => { const { before } = await send<{ before: number }>('POST', `/materials/${m.id}/count`, { stock: n }); notify(`${m.name}: ${withUnit(n, m.unit)}`, () => send('POST', `/materials/${m.id}/count`, { stock: before })) }}>
    <Field label={`Quantas você contou de ${m.name}`} hint={`O sistema tem ${withUnit(m.stock, m.unit)}. A diferença fica no histórico.`}><NumberInput suffix={m.unit} value={n} onChange={v => setN(Math.max(0, v))} /></Field>
  </FormModal>
}

export function BuyForm({ lines, onClose, onDone }: { lines: { id: number; name: string; unit: string; color: string; supplier?: string; quantity: number }[]; onClose: () => void; onDone?: () => void }) {
  const [quantities, setQuantities] = useState(() => Object.fromEntries(lines.map(l => [l.id, l.quantity])))
  const suppliers = [...new Set(lines.map(l => l.supplier).filter(Boolean))]
  const [supplier, setSupplier] = useState(suppliers.length === 1 ? suppliers[0]! : ''), [day, setDay] = useState('')
  return <FormModal title={lines.length > 1 ? 'Registrar compras' : `Comprar ${lines[0].name}`} save="Já comprei" onClose={onClose} onSave={async () => {
    const ids = await send<number[]>('POST', '/purchases', lines.filter(l => quantities[l.id] > 0).map(l => ({ material_id: l.id, quantity: Math.round(quantities[l.id] * 100) / 100, supplier, expected_on: day || null })))
    onDone?.()
    notify('Compra registrada. Quando chegar, marque em Compras.', async () => { for (const id of ids) await send('DELETE', `/purchases/${id}`) })
  }}>
    <ul className="space-y-2">{lines.map(l => <li key={l.id} className="flex items-center gap-3"><Swatch color={l.color} /><span className="min-w-0 flex-1 truncate">{l.name}</span><NumberInput className="w-32" label={`Quantidade de ${l.name}`} suffix={l.unit} value={quantities[l.id]} onChange={n => setQuantities({ ...quantities, [l.id]: Math.max(0, n) })} /></li>)}</ul>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Chega em" hint="Com a data, a fila já se organiza."><input type="date" className="campo" value={day} onChange={e => setDay(e.target.value)} /></Field><Field label="Fornecedor"><input className="campo" maxLength={120} value={supplier} onChange={e => setSupplier(e.target.value)} /></Field></div>
  </FormModal>
}
