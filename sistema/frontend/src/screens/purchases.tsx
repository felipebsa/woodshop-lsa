import { Ellipsis, PackageCheck, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Swatch } from '@/components/bits'
import { confirm, Empty, Failed, Field, FormModal, Loading, Menu, notify, NumberInput, PageHeader } from '@/components/ui'
import { attempt } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { daysUntil, many, money, near, today, withUnit } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Purchase, ToBuy } from '@/lib/types'
import { BuyForm } from './materials'

type Data = { to_buy: ToBuy[]; coming: Purchase[]; arrived: Purchase[] }
const total = (l: ToBuy) => l.for_orders + l.for_minimum

export function Purchases() {
  const { data, error, retry } = useGet<Data>('/purchases')
  const sheet = useSheet()
  const [picked, setPicked] = useState<Set<number>>(new Set()), [buying, setBuying] = useState<ToBuy[] | null>(null), [arriving, setArriving] = useState<Purchase | null>(null), [editing, setEditing] = useState<Purchase | null>(null)
  if (error) return <Failed error={error} retry={retry} />
  if (!data) return <><PageHeader title="Compras" /><Loading /></>
  const urgent = data.to_buy.filter(l => l.for_orders), refill = data.to_buy.filter(l => !l.for_orders)
  const chosen = data.to_buy.filter(l => picked.has(l.id)), estimate = chosen.reduce((s, l) => s + total(l) * l.price!, 0)
  const toggle = (id: number) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n) }
  const row = (l: ToBuy) => (
    <li key={l.id} className={`flex items-center border-t border-linha ${picked.has(l.id) ? 'bg-suave' : ''}`}>
      <label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Marcar ${l.name}`} checked={picked.has(l.id)} onChange={() => toggle(l.id)} /></label>
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_8rem_8rem]">
        <button className="flex min-w-0 items-center gap-3 text-left" onClick={() => sheet.open('material', l.id)}><Swatch color={l.color} /><span className="min-w-0"><span className="block truncate font-semibold">{l.name}</span><span className="block truncate text-sm text-cinza">{l.supplier}</span></span></button>
        <span className="min-w-0 text-cinza max-md:order-3 max-md:col-span-2">{l.orders.length ? <>Para {l.orders.slice(0, 3).map((o, n) => <span key={o.id}>{n > 0 && ', '}<button className="ligacao text-left" onClick={() => sheet.open('pedido', o.id)}>{o.title}</button></span>)}{l.orders.length > 3 && ` e mais ${l.orders.length - 3}`}</> : `Abaixo do mínimo de ${withUnit(l.min_stock, l.unit)}`}</span>
        <span className="num text-right font-semibold md:text-left">{withUnit(total(l), l.unit)}</span>
        <span className="max-md:order-4">{l.buy_by && <span className={`selo ${daysUntil(l.buy_by) <= 0 ? 'bg-ruim-suave text-ruim' : daysUntil(l.buy_by) <= 3 ? 'bg-alerta-suave text-alerta' : ''}`}>{daysUntil(l.buy_by) <= 0 ? 'comprar hoje' : `até ${near(l.buy_by)}`}</span>}</span>
      </span>
    </li>
  )
  return (
    <>
      <PageHeader title="Compras" />
      <div className="space-y-9">
        <section><h2 className="secao">Segurando pedidos</h2><p className="mb-2 text-cinza">Marque o que você comprou. A data é o último dia para comprar e ainda entregar no prazo, se o material chegar no mesmo dia. Desconte a demora do fornecedor.</p>
          {urgent.length ? <ul>{urgent.map(row)}</ul> : <p className="border-t border-linha py-3 text-cinza">Nenhum pedido da fila está sem material.</p>}</section>
        {refill.length > 0 && <section><h2 className="secao mb-2">Repor o estoque</h2><ul>{refill.map(row)}</ul></section>}
        <section><h2 className="secao mb-2">A caminho</h2>
          {data.coming.length ? <ul>{data.coming.map(p => <li key={p.id} className="item flex-wrap"><Swatch color={p.color} /><span className="min-w-0 flex-1"><button className="ligacao block max-w-full truncate text-left font-semibold" onClick={() => sheet.open('material', p.material_id)}>{p.name}</button><span className="text-cinza">{withUnit(p.quantity, p.unit)}{p.supplier && `, ${p.supplier}`}</span></span>
            <span className={p.expected_on && p.expected_on < today() ? 'selo bg-ruim-suave text-ruim' : 'text-cinza'}>{p.expected_on ? (p.expected_on < today() ? `era para ${near(p.expected_on)}` : `chega ${near(p.expected_on)}`) : 'sem data'}</span>
            <span className="flex max-sm:w-full"><button className="botao botao-linha max-sm:flex-1" onClick={() => setArriving(p)}><PackageCheck />Chegou</button><Menu label={`Opções da compra de ${p.name}`} icon={<Ellipsis />} items={[{ label: 'Mudar data ou quantidade', icon: <Pencil />, run: () => setEditing(p) }, { label: 'Cancelar compra', icon: <Trash2 />, bad: true, run: async () => { if (await confirm({ title: 'Cancelar esta compra?', text: `${withUnit(p.quantity, p.unit)} de ${p.name} voltam para a lista do que falta comprar.`, yes: 'Cancelar compra', no: 'Manter', bad: true })) attempt(async () => { await send('DELETE', `/purchases/${p.id}`); notify('Compra cancelada', () => send('POST', '/purchases', [{ material_id: p.material_id, quantity: p.quantity, supplier: p.supplier, expected_on: p.expected_on }])) }) } }]} /></span></li>)}</ul>
            : <p className="border-t border-linha py-3 text-cinza">Nada a caminho.</p>}</section>
        {data.arrived.length > 0 && <details><summary className="secao min-h-9">Últimas que chegaram</summary><ul className="mt-2">{data.arrived.map(p => <li key={p.id} className="item"><Swatch color={p.color} /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="num">{withUnit(p.quantity, p.unit)}</span><span className="text-cinza">{near(p.arrived_at!)}</span></li>)}</ul></details>}
        {!data.to_buy.length && !data.coming.length && <Empty title="Estoque em ordem">O que faltar para os pedidos aparece aqui sozinho.</Empty>}
      </div>
      {chosen.length > 0 && <div role="toolbar" aria-label="Itens marcados" className="fixed inset-x-3 bottom-20 z-10 mx-auto flex w-fit items-center gap-3 rounded-xl border border-borda bg-cartao p-1.5 pl-4 shadow-xl lg:bottom-5"><span className="num"><strong className="font-semibold">{many(chosen.length, 'item', 'itens')}</strong><span className="text-cinza">, cerca de {money(Math.round(estimate))}</span></span><button className="botao botao-acao" onClick={() => setBuying(chosen)}>Registrar compra</button></div>}
      {buying && <BuyForm lines={buying.map(l => ({ ...l, quantity: total(l) }))} onClose={() => setBuying(null)} onDone={() => setPicked(new Set())} />}
      {arriving && <ArriveForm purchase={arriving} onClose={() => setArriving(null)} />}
      {editing && <EditPurchase purchase={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function ArriveForm({ purchase: p, onClose }: { purchase: Purchase; onClose: () => void }) {
  const [n, setN] = useState(p.quantity)
  return <FormModal title={`Chegou ${p.name}`} save="Colocar no estoque" onClose={onClose} onSave={async () => { const { freed } = await send<{ freed: string[] }>('POST', `/purchases/${p.id}/arrive`, { quantity: n }); notify(freed.length ? `No estoque. Já ${freed.length > 1 ? 'podem' : 'pode'} começar: ${freed.slice(0, 3).join(', ')}` : 'Material no estoque') }}>
    <Field label="Quanto chegou" hint={n < p.quantity ? `Faltam ${withUnit(p.quantity - n, p.unit)}, que continuam a caminho.` : `Era para chegar ${withUnit(p.quantity, p.unit)}.`}><NumberInput required suffix={p.unit} value={n} onChange={setN} /></Field>
  </FormModal>
}
function EditPurchase({ purchase: p, onClose }: { purchase: Purchase; onClose: () => void }) {
  const [n, setN] = useState(p.quantity), [day, setDay] = useState(p.expected_on ?? ''), [supplier, setSupplier] = useState(p.supplier)
  return <FormModal title={`Compra de ${p.name}`} onClose={onClose} onSave={async () => { await send('PUT', `/purchases/${p.id}`, { material_id: p.material_id, quantity: n, supplier, expected_on: day || null }); notify('Compra salva') }}>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Quantidade"><NumberInput required suffix={p.unit} value={n} onChange={setN} /></Field><Field label="Chega em"><input type="date" className="campo" value={day} onChange={e => setDay(e.target.value)} /></Field></div>
    <Field label="Fornecedor"><input className="campo" maxLength={120} value={supplier} onChange={e => setSupplier(e.target.value)} /></Field>
  </FormModal>
}
