import { Archive, Building2, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Due, StateTag, WhatsIcon } from '@/components/bits'
import { MemoForm, MemoLine } from '@/components/memos'
import { OrderForm } from '@/components/order-form'
import { BulkBar, SelectButton, Tick, useSelection } from '@/components/select'
import { confirm, Empty, Failed, Field, FormModal, Loading, Menu, Modal, notify, PageHeader, SearchInput, Tabs } from '@/components/ui'
import { put } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { finds, many, money, whatsapp } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card, Customer } from '@/lib/types'
import type { MemoRow } from './notes'

export function Customers() {
  const { get, set } = useParams(), sheet = useSheet()
  const view = get('v'), search = get('q'), sort = get('o')
  const { data, error, retry } = useGet<Customer[]>(`/customers${view === 'arquivo' ? '?archived=true' : ''}`)
  const [creating, setCreating] = useState(false), [limit, setLimit] = useState(60), selection = useSelection()
  const digits = search.replace(/\D/g, '')
  const found = (data ?? []).filter(c => (view !== 'company' && view !== 'person' || c.kind === view) && (finds(search, c.name, c.address) || digits.length > 3 && c.phone.replace(/\D/g, '').includes(digits)))
  if (sort === 'total') found.sort((a, b) => b.total - a.total)
  if (sort === 'deve') found.sort((a, b) => b.owes - a.owes)
  return (
    <>
      <PageHeader title="Clientes"><SearchInput value={search} onChange={q => set({ q })} placeholder="Buscar nome ou telefone" /><button className="botao botao-acao max-sm:w-full" onClick={() => setCreating(true)}><Plus />Novo cliente</button></PageHeader>
      <div className={`flex flex-wrap items-center gap-2 ${selection.on ? 'md:hidden' : ''}`}><Tabs label="Tipo de cliente" value={view} onChange={v => { selection.clear(); set({ v }) }} options={[{ id: '', name: 'Todos' }, { id: 'person', name: 'Clientes finais' }, { id: 'company', name: 'Empresas' }, { id: 'arquivo', name: 'Arquivo' }]} />
        <select aria-label="Ordem" className="campo filtro md:ml-auto" value={sort} onChange={e => set({ o: e.target.value })}><option value="">Nome</option><option value="total">Quem mais comprou</option><option value="deve">Quem mais deve</option></select><SelectButton selection={selection} /></div>
      {selection.on && <div><BulkBar selection={selection} all={found.map(c => c.id)} type="customer" one="cliente" more="clientes" archived={view === 'arquivo'} before={async where => { const n = found.filter(c => selection.picked.has(c.id)).reduce((s, c) => s + c.orders, 0); return !n || where === 'archive' || confirm({ title: 'Mandar para a lixeira?', text: `${many(n, 'pedido vai', 'pedidos vão')} junto. Dá para restaurar tudo depois.`, yes: 'Mandar para a lixeira', bad: true }) }} /></div>}
      <div className="mt-3">{error ? <Failed error={error} retry={retry} /> : !data ? <Loading /> : !found.length ? <Empty title={search ? `Nada encontrado para “${search}”` : view === 'arquivo' ? 'O arquivo está vazio' : 'Nenhum cliente aqui'} /> : <>
        <ul>{found.slice(0, limit).map(c => { const chat = whatsapp(c.phone); return <li key={c.id} className={`flex items-center gap-1 border-t border-linha ${selection.picked.has(c.id) ? 'bg-suave' : 'hover:bg-lado'}`}>{selection.on && <Tick id={c.id} name={c.name} selection={selection} all={found.map(x => x.id)} />}<button onClick={() => sheet.open('cliente', c.id)} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-left md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_8rem_8rem]"><span className="min-w-0"><span className="flex items-center gap-2 font-semibold"><span className="truncate">{c.name}</span>{c.kind === 'company' && <Building2 aria-label="Empresa" className="size-4 shrink-0 text-cinza" />}</span><span className="block truncate text-cinza">{c.phone}</span></span><span className="text-cinza max-md:hidden">{c.active ? `${c.active} em produção` : many(c.orders, 'pedido', 'pedidos')}</span><span className="num max-md:hidden">{c.total > 0 && money(c.total)}</span><span className="num text-right">{c.owes > 0 ? <span className="font-semibold">{money(c.owes)}<span className="block text-sm font-normal text-cinza">a receber</span></span> : ''}</span></button>{chat && <a className="icone" href={chat} target="_blank" rel="noopener" aria-label={`WhatsApp de ${c.name}`} title="Abrir no WhatsApp"><WhatsIcon /></a>}</li> })}</ul>
        <div className="flex items-center justify-between border-t border-linha pt-3 text-cinza">{many(found.length, 'cliente', 'clientes')}{found.length > limit && <button className="botao botao-linha" onClick={() => setLimit(limit + 100)}>Mostrar mais</button>}</div></>}</div>
      {creating && <CustomerForm onClose={() => setCreating(false)} onSaved={id => sheet.open('cliente', id)} />}
    </>
  )
}

function CustomerForm({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved?: (id: number) => void }) {
  const [d, setD] = useState({ name: customer?.name ?? '', kind: customer?.kind ?? 'person', phone: customer?.phone ?? '', address: customer?.address ?? '', notes: customer?.notes ?? '' })
  const set = (c: Partial<typeof d>) => setD({ ...d, ...c })
  const all = useGet<Customer[]>(customer ? null : '/customers')
  const same = !customer && d.phone.replace(/\D/g, '').length > 7 ? all.data?.find(c => c.phone.replace(/\D/g, '') === d.phone.replace(/\D/g, '')) : null
  return <FormModal title={customer ? 'Editar cliente' : 'Novo cliente'} onClose={onClose} onSave={async () => { const c = await send<Customer>(customer ? 'PUT' : 'POST', customer ? `/customers/${customer.id}` : '/customers', d); notify('Cliente salvo'); onSaved?.(c.id) }}>
    <Field label="Nome"><input data-foco required maxLength={120} className="campo" value={d.name} onChange={e => set({ name: e.target.value })} /></Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="WhatsApp" hint={same ? `Já é o número de ${same.name}` : undefined}><input inputMode="tel" maxLength={30} className="campo" value={d.phone} onChange={e => set({ phone: e.target.value })} placeholder="(11) 90000-0000" /></Field><Field label="Quem é"><select className="campo" value={d.kind} onChange={e => set({ kind: e.target.value as 'person' })}><option value="person">Cliente final</option><option value="company">Empresa ou outra marcenaria</option></select></Field></div>
    <Field label="Endereço"><input maxLength={250} className="campo" value={d.address} onChange={e => set({ address: e.target.value })} /></Field>
    <Field label="Anotações" hint="Só a gestão vê."><textarea maxLength={2000} className="campo" value={d.notes} onChange={e => set({ notes: e.target.value })} /></Field>
  </FormModal>
}

export function CustomerSheet({ id }: { id: number }) {
  const sheet = useSheet()
  const { data: c, error, retry } = useGet<Customer>(`/customers/${id}`)
  const [page, setPage] = useState(1)
  const orders = useGet<{ items: Card[]; total: number; pages: number }>(`/orders?view=all&customer_id=${id}&limit=20&page=${page}`)
  const [editing, setEditing] = useState(false), [ordering, setOrdering] = useState(false), [writing, setWriting] = useState(false)
  const memos = useGet<MemoRow[]>('/memos').data?.filter(m => m.customer?.id === id) ?? []
  if (!c) return <Modal side title="Cliente" onClose={sheet.close}><div className="p-5">{error ? <Failed error={error} retry={retry} /> : <Loading />}</div></Modal>
  const chat = whatsapp(c.phone)
  const trash = async () => { if (c.orders && !(await confirm({ title: `Mandar ${c.name} para a lixeira?`, text: `${many(c.orders, 'pedido vai', 'pedidos vão')} junto e ${c.orders === 1 ? 'sai' : 'saem'} da fila. Dá para restaurar tudo depois.`, yes: 'Mandar para a lixeira', bad: true }))) return; if (await put('trash', [{ type: 'customer', id }], c.name)) sheet.close() }
  return (
    <Modal side title={c.kind === 'company' ? 'Empresa' : 'Cliente'} onClose={sheet.close} actions={!c.shelf && <><button className="icone" aria-label="Editar" onClick={() => setEditing(true)}><Pencil /></button><Menu label="Mais opções" icon={<Ellipsis />} items={[{ label: 'Arquivar', icon: <Archive />, run: async () => { if (await put('archive', [{ type: 'customer', id }], c.name)) sheet.close() } }, { label: 'Excluir', icon: <Trash2 />, bad: true, run: trash }]} /></>}>
      <div className="p-5">
        <h2 className="titulo break-words">{c.name}</h2>
        <p className="mt-1.5 text-cinza">{c.phone}</p>{c.address && <a className="ligacao text-cinza" target="_blank" rel="noopener" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`}>{c.address}</a>}
        {!c.shelf && <div className="mt-4 flex flex-wrap gap-2"><button className="botao botao-acao" onClick={() => setOrdering(true)}><Plus />Novo pedido</button>{chat && <a className="botao botao-linha" href={chat} target="_blank" rel="noopener"><WhatsIcon />WhatsApp</a>}</div>}
        <dl className="mt-5 grid grid-cols-3 gap-4 [&_dd]:num [&_dd]:text-lg [&_dd]:font-semibold [&_dt]:text-cinza"><div><dt>Pedidos</dt><dd>{c.orders}</dd></div><div><dt>Total</dt><dd>{money(c.total)}</dd></div><div><dt>A receber</dt><dd>{money(c.owes)}</dd></div></dl>
        {c.notes && <p className="mt-4 whitespace-pre-wrap break-words rounded-lg bg-lado p-3">{c.notes}</p>}
      </div>
      {!c.shelf && <section className="border-t border-linha px-5 py-4"><div className="mb-2 flex items-center justify-between gap-3"><h3 className="secao">Recados para a oficina</h3><button className="botao botao-linha" onClick={() => setWriting(true)}>Deixar recado</button></div>{memos.map(m => <MemoLine key={m.id} memo={m} />)}{!memos.length && <p className="text-cinza">Aparece em todos os pedidos deste cliente.</p>}</section>}
      <section className="border-t border-linha px-5 py-4"><h3 className="secao mb-2">Pedidos e orçamentos</h3>{orders.data ? orders.data.items.length ? <ul>{orders.data.items.map(o => <li key={o.id}><button className="item hover:bg-lado" onClick={() => sheet.open('pedido', o.id)}><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.title}</span><span className="block"><Due order={o} /></span></span><span className="text-right"><StateTag order={o} /><span className="num mt-1 block text-cinza">{money(o.price!)}</span></span></button></li>)}</ul> : <p className="text-cinza">Nenhum ainda.</p> : <Loading />}
        {orders.data && orders.data.pages > 1 && <div className="flex justify-between border-t border-linha pt-3"><button className="botao botao-linha" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button><button className="botao botao-linha" disabled={page === orders.data.pages} onClick={() => setPage(page + 1)}>Próxima</button></div>}</section>
      {writing && <MemoForm about={{ customer: c }} onClose={() => setWriting(false)} />}
      {editing && <CustomerForm customer={c} onClose={() => setEditing(false)} />}
      {ordering && <OrderForm customer={c} onClose={() => setOrdering(false)} onSaved={oid => { setOrdering(false); sheet.open('pedido', oid) }} />}
    </Modal>
  )
}
