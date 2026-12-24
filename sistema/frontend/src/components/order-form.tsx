import { LoaderCircle, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Swatch } from '@/components/bits'
import { Combo, ErrorText, Field, Modal, NumberInput, notify } from '@/components/ui'
import { ApiError, call, send, useGet } from '@/lib/api'
import { daysUntil, longDay, many, money, shortDay, SOURCES, today, withUnit } from '@/lib/format'
import type { Customer, Material, OrderSheet, Pricing, Settings, Task } from '@/lib/types'

type Draft = {
  customer: { id: number | null; name: string; phone: string; kind: 'person' | 'company' } | null
  title: string; due_date: string; price: number; touched: boolean; source: string; external_ref: string; address: string; notes: string; pinned: boolean; customer_material: boolean
  hours: Record<number, number | null>; materials: { id: number; quantity: number }[]; checklist: Task[]; pricing: Pricing
}
type Estimate = { price: number; material: number; waste: number; labor: number; services: number; extra: number; profit: number; forecast: string | null; missing: { name: string; unit: string; quantity: number; arrives_on: string | null }[] }

const DRAFT = 'lsa-rascunho-pedido'
const readDraft = (): Draft | null => { try { return JSON.parse(localStorage.getItem(DRAFT) ?? 'null') } catch { return null } }
/** O rascunho tem dados de cliente: sai junto com a conta. */
export const dropDraft = () => { try { localStorage.removeItem(DRAFT) } catch { /* sem armazenamento */ } }

export function OrderForm({ order, customer, onClose, onSaved }: { order?: OrderSheet; customer?: Customer; onClose: () => void; onSaved: (id: number) => void }) {
  const settings = useGet<Settings>('/settings'), customers = useGet<Customer[]>('/customers'), materials = useGet<Material[]>('/materials')
  const failure = settings.error ?? customers.error ?? materials.error
  return (
    <Modal wide title={order ? `Editar ${order.title}` : 'Novo pedido'} onClose={onClose}>
      {settings.data && customers.data && materials.data
        ? <Form order={order} customer={customer} onSaved={onSaved} settings={settings.data} customers={customers.data} materials={materials.data} />
        : <p className="p-8 text-cinza">{failure?.message ?? 'Carregando…'}</p>}
    </Modal>
  )
}

function Form({ order, customer, onSaved, settings, customers, materials }: { order?: OrderSheet; customer?: Customer; onSaved: (id: number) => void; settings: Settings; customers: Customer[]; materials: Material[] }) {
  const { preferences: prefs, stages } = settings
  const blank = (): Draft => ({
    customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone, kind: customer.kind } : null,
    title: '', due_date: '', price: 0, touched: false, source: 'whatsapp', external_ref: '', address: customer?.address ?? '', notes: '', pinned: false, customer_material: false,
    hours: Object.fromEntries(stages.map(s => [s.id, customer?.kind === 'company' ? null : 0])), materials: [], checklist: [],
    pricing: { mode: customer?.kind === 'company' ? 'table' : 'project', margin: prefs.margin, extra: 0, services: [] },
  })
  const [recovered, setRecovered] = useState(() => !order && !customer && !!readDraft())
  const [d, setD] = useState<Draft>(() => order ? {
    customer: { id: order.customer.id, name: order.customer.name, phone: order.customer.phone, kind: order.customer.kind },
    title: order.title, due_date: order.due_date ?? '', price: order.price ?? 0, touched: true, source: order.source, external_ref: order.external_ref, address: order.address, notes: order.notes,
    pinned: order.pinned, customer_material: order.customer_material, checklist: order.checklist, materials: order.materials.map(m => ({ id: m.material_id, quantity: m.quantity })),
    hours: Object.fromEntries(order.stages.map(s => [s.stage_id, s.hours])),
    pricing: { mode: order.pricing?.mode ?? 'project', margin: order.pricing?.margin ?? prefs.margin, extra: Number(order.pricing?.extra ?? 0), services: (order.pricing?.services ?? []).map(s => ({ ...s, quantity: Number(s.quantity), price: Number(s.price) })) },
  } : (!customer && readDraft()) || blank())
  const change = (c: Partial<Draft>) => setD(v => ({ ...v, ...c }))
  const pricing = (c: Partial<Pricing>) => setD(v => ({ ...v, pricing: { ...v.pricing, ...c } }))
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [error, setError] = useState(''), [busy, setBusy] = useState(''), [task, setTask] = useState('')

  // o que foi digitado em um pedido novo sobrevive a uma janela fechada sem querer
  useEffect(() => {
    if (!order && !busy && (d.title || d.customer || d.materials.length)) try { localStorage.setItem(DRAFT, JSON.stringify(d)) } catch { /* sem espaço: segue sem rascunho */ }
  }, [d, order, busy])

  // etapas de um pedido antigo podem não existir mais nas configurações
  const allStages = useMemo(() => [...stages, ...(order?.stages.filter(s => !stages.some(x => x.id === s.stage_id)).map(s => ({ id: s.stage_id, name: s.name })) ?? [])], [stages, order])
  const chosen = allStages.filter(s => d.hours[s.id] != null).map(s => ({ stage_id: s.id, hours: Math.round(d.hours[s.id]! * 10) / 10 }))
  const lines = d.materials.filter(m => m.quantity > 0).map(m => ({ material_id: m.id, quantity: Math.round(m.quantity * 100) / 100 }))
  const body = { stages: chosen, materials: lines, pricing: { ...d.pricing, services: d.pricing.services.filter(s => s.name) }, customer_material: d.customer_material }
  const key = JSON.stringify(body)
  useEffect(() => {
    let live = true
    const clock = setTimeout(() => call<Estimate>('POST', '/orders/estimate', { ...JSON.parse(key), id: order?.id }).then(e => { if (live) setEstimate(e) }, () => { if (live) setEstimate(null) }), 250)
    return () => { live = false; clearTimeout(clock) }
  }, [key, order?.id])
  const price = d.touched ? d.price : estimate?.price ?? 0

  const addTask = () => { if (task.trim()) { change({ checklist: [...d.checklist, { text: task.trim(), done: false }] }); setTask('') } }
  async function save(approve: boolean) {
    setError('')
    if (!d.customer) return setError('Escolha ou cadastre o cliente.')
    if (!d.title.trim()) return setError('Escreva o que é o pedido.')
    if (!chosen.length) return setError('Marque pelo menos uma etapa.')
    if (approve && !d.due_date) return setError('Escolha a data de entrega para aprovar. É ela que organiza a fila.')
    setBusy(approve ? 'fila' : 'salvar')
    try {
      const saved = await send<OrderSheet>(order ? 'PUT' : 'POST', order ? `/orders/${order.id}` : '/orders', {
        ...(d.customer.id ? { customer_id: d.customer.id } : { new_customer: { name: d.customer.name, phone: d.customer.phone, kind: d.customer.kind } }),
        title: d.title, due_date: d.due_date || null, price: Math.round(price * 100) / 100, source: d.source, external_ref: d.external_ref, address: d.address, notes: d.notes, pinned: d.pinned, checklist: d.checklist, ...body, ...(order ? {} : { approve }),
      })
      if (!order) dropDraft()
      notify(order ? 'Pedido salvo' : approve ? 'Pedido na fila da oficina' : 'Orçamento salvo')
      onSaved(saved.id)
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Algo deu errado. Tente de novo.'); setBusy('') }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save(false) }

  const material = (id: number) => {
    const known = materials.find(m => m.id === id)
    if (known) return { name: known.name, unit: known.unit, color: known.color, free: Math.max(0, known.stock - (known.reserved ?? 0)) as number | null }
    const old = order?.materials.find(m => m.material_id === id)
    return old && { name: old.name, unit: old.unit, color: old.color, free: null }
  }
  const table = d.pricing.mode === 'table', promise = estimate?.forecast ?? null
  const tight = !!d.due_date && !!promise && promise > d.due_date

  return (
    <form data-guarda={order ? '' : undefined} onSubmit={submit} className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="min-w-0 flex-1 space-y-7 p-5 lg:overflow-y-auto">
        {recovered && <p className="flex flex-wrap items-center gap-x-3 rounded-lg bg-suave py-1.5 pl-3 pr-1.5"><span className="mr-auto py-1">Recuperamos o que você estava preenchendo.</span><button type="button" className="botao botao-leve" onClick={() => { dropDraft(); setD(blank()); setRecovered(false) }}>Começar do zero</button></p>}

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><span className="rotulo">Cliente</span>
            <Combo focus={!order && !d.customer} label="Cliente" placeholder="Digite o nome, novo ou já cadastrado" value={d.customer?.name ?? ''} options={customers.map(c => ({ id: c.id, name: c.name, detail: c.phone }))}
              onPick={o => { const c = customers.find(c => c.id === o.id)!; change({ customer: { id: c.id, name: c.name, phone: c.phone, kind: c.kind }, address: d.address || c.address }) }}
              onCreate={name => change({ customer: { id: null, name, phone: '', kind: 'person' } })} />
          </div>
          {d.customer && !d.customer.id && <>
            <Field label="WhatsApp do cliente novo"><input className="campo" inputMode="tel" maxLength={30} value={d.customer.phone} onChange={e => change({ customer: { ...d.customer!, phone: e.target.value } })} /></Field>
            <Field label="Quem é"><select className="campo" value={d.customer.kind} onChange={e => change({ customer: { ...d.customer!, kind: e.target.value as 'person' } })}><option value="person">Cliente final</option><option value="company">Empresa ou outra marcenaria</option></select></Field>
          </>}
          <Field label="O que é o pedido" className="sm:col-span-2"><input className="campo" maxLength={160} value={d.title} onChange={e => change({ title: e.target.value })} placeholder="Ex.: Guarda-roupa do casal" /></Field>
        </section>

        <section>
          <h3 className="secao">Por onde passa</h3>
          <p className="mb-3 text-cinza">Serviço só de corte ou só de fita: deixe marcada apenas essa etapa.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {allStages.map(s => {
              const on = d.hours[s.id] != null, locked = !!order?.stages.find(x => x.stage_id === s.id)?.started_at
              return (
                <div key={s.id} className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 ${on ? 'border-campo' : 'border-linha text-cinza'}`}>
                  <label className="flex min-h-11 flex-1 items-center gap-2.5"><input type="checkbox" checked={on} disabled={locked} onChange={e => change({ hours: { ...d.hours, [s.id]: e.target.checked ? 0 : null } })} />{s.name}</label>
                  {on && <NumberInput className="w-28" label={`Horas de ${s.name.toLowerCase()}`} suffix="horas" value={d.hours[s.id] ?? 0} onChange={n => change({ hours: { ...d.hours, [s.id]: Math.max(0, n) } })} />}
                </div>
              )
            })}
          </div>
        </section>

        <section>
          <h3 className="secao mb-2">Material</h3>
          <label className="mb-3 flex min-h-10 items-center gap-2.5"><input type="checkbox" checked={d.customer_material} onChange={e => change({ customer_material: e.target.checked })} />O cliente vai trazer a chapa</label>
          <ul className="space-y-2">
            {d.materials.map((line, n) => {
              const m = material(line.id)
              return m && (
                <li key={line.id} className="flex items-center gap-3">
                  <Swatch color={m.color} />
                  <span className="min-w-0 flex-1"><span className="block truncate">{m.name}</span>{m.free !== null && <span className="block text-sm text-cinza">{withUnit(m.free, m.unit)} sem dono no estoque</span>}</span>
                  <NumberInput className="w-32 shrink-0" label={`Quantidade de ${m.name}`} suffix={m.unit} value={line.quantity} onChange={q => change({ materials: d.materials.map((x, i) => i === n ? { ...x, quantity: Math.max(0, q) } : x) })} />
                  <button type="button" className="icone" aria-label={`Tirar ${m.name}`} onClick={() => change({ materials: d.materials.filter((_, i) => i !== n) })}><Trash2 /></button>
                </li>
              )
            })}
          </ul>
          <div className="mt-3"><Combo key={d.materials.length} label="Adicionar material" placeholder="Adicionar material" value="" options={materials.filter(m => !d.materials.some(x => x.id === m.id)).map(m => ({ id: m.id, name: m.name, color: m.color, detail: `${withUnit(Math.max(0, m.stock - (m.reserved ?? 0)), m.unit)} sem dono no estoque` }))} onPick={o => change({ materials: [...d.materials, { id: o.id, quantity: 1 }] })} /></div>
        </section>

        <section>
          <h3 className="secao mb-2">Lista de conferência</h3>
          <ul>{d.checklist.map((t, n) => <li key={n} className="flex items-center gap-2"><span className="min-w-0 flex-1 break-words">{t.text}</span><button type="button" className="icone" aria-label={`Tirar ${t.text}`} onClick={() => change({ checklist: d.checklist.filter((_, i) => i !== n) })}><Trash2 /></button></li>)}</ul>
          <div className="flex gap-2"><input className="campo" aria-label="Novo item da lista" placeholder="Ex.: Conferir medida no local" maxLength={160} value={task} onChange={e => setTask(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTask() } }} /><button type="button" disabled={!task.trim()} className="botao botao-linha" onClick={addTask}>Incluir</button></div>
        </section>

        <details open={!!(d.notes || d.external_ref) || undefined}>
          <summary className="secao min-h-10 py-2">Endereço, observações e número do CorteCloud</summary>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <Field label="Endereço da entrega" className="sm:col-span-2"><input className="campo" maxLength={250} value={d.address} onChange={e => change({ address: e.target.value })} /></Field>
            <Field label="Por onde chegou"><select className="campo" value={d.source} onChange={e => change({ source: e.target.value })}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Número no CorteCloud"><input className="campo" value={d.external_ref} maxLength={40} onChange={e => change({ external_ref: e.target.value })} /></Field>
            <Field label="Observações para a oficina" hint="Os funcionários leem isto." className="sm:col-span-2"><textarea className="campo" value={d.notes} maxLength={2000} onChange={e => change({ notes: e.target.value })} /></Field>
          </div>
        </details>
      </div>

      <aside className="shrink-0 space-y-6 border-linha bg-lado p-5 max-lg:border-t lg:w-[22rem] lg:overflow-y-auto lg:border-l">
        <section>
          <h3 className="secao">Entrega</h3>
          <p className="mb-3 mt-1 text-cinza">{promise
            ? <>Com a fila de hoje, dá para prometer a partir de <strong className="font-semibold text-tinta">{longDay(promise)}</strong>.</>
            : estimate?.missing.length ? <>Precisa comprar {estimate.missing.map(m => `${withUnit(m.quantity, m.unit)} de ${m.name}`).join(' e ')}. O que há no estoque já é de outros pedidos. Registre a compra com a data de chegada para ver a previsão.</>
              : 'Coloque as horas de cada etapa para ver a data que dá para prometer.'}</p>
          <input type="date" aria-label="Data de entrega" className="campo" value={d.due_date} onChange={e => change({ due_date: e.target.value })} />
          {tight && <p className="mt-2 flex gap-2 text-alerta"><TriangleAlert className="mt-0.5 size-4 shrink-0" />Antes de {shortDay(promise!)} aperta: já tem pedido na frente.</p>}
          {!tight && d.due_date > today() && <p className="mt-2 text-cinza">Em {many(daysUntil(d.due_date), 'dia', 'dias')}.</p>}
          {promise && !d.due_date && <button type="button" className="botao botao-linha mt-2 w-full" onClick={() => change({ due_date: promise })}>Usar {shortDay(promise)}</button>}
        </section>

        <section>
          <h3 className="secao mb-2">Preço</h3>
          <div role="group" aria-label="Como cobrar" className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-suave p-1">
            {([['project', 'Móvel'], ['table', 'Serviço avulso']] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={d.pricing.mode === k} onClick={() => pricing({ mode: k })} className="min-h-9 rounded-md font-medium text-cinza aria-pressed:bg-cartao aria-pressed:text-tinta aria-pressed:shadow-sm">{n}</button>)}
          </div>
          {table
            ? <div className="space-y-2">{prefs.services.map(p => {
                const line = d.pricing.services.find(s => s.name === p.name), each = line?.price ?? Number(p.price)
                return <div key={p.name} className="flex items-center gap-3"><span className="min-w-0 flex-1">{p.name}<span className="block text-sm text-cinza">{money(each)} por {p.unit}</span></span><NumberInput className="w-32" label={`Quantidade de ${p.name}`} suffix={p.unit} value={line?.quantity ?? 0} onChange={q => pricing({ services: [...d.pricing.services.filter(s => s.name !== p.name), ...(q > 0 ? [{ name: p.name, unit: p.unit, quantity: q, price: each }] : [])] })} /></div>
              })}</div>
            : <label className="block"><span className="flex justify-between"><span>Margem de lucro</span><span className="num font-semibold">{d.pricing.margin}%</span></span><input type="range" min={0} max={70} value={d.pricing.margin} onChange={e => pricing({ margin: Number(e.target.value) })} className="mt-2 w-full accent-acao" /></label>}
          <div className="mt-3 flex items-center gap-3"><span className="flex-1">Frete e terceiros</span><NumberInput className="w-32" prefix="R$" label="Frete e terceiros" value={Number(d.pricing.extra)} onChange={n => pricing({ extra: Math.max(0, n) })} /></div>
          {estimate && estimate.price > 0 && <dl className="mt-4 space-y-1 text-cinza [&>div]:flex [&>div]:justify-between">
            {estimate.material > 0 && <div><dt>Material{estimate.waste > 0 && ` e ${prefs.waste}% de perda`}</dt><dd className="num">{money(estimate.material + estimate.waste)}</dd></div>}
            {estimate.labor > 0 && <div><dt>Mão de obra</dt><dd className="num">{money(estimate.labor)}</dd></div>}
            {estimate.services > 0 && <div><dt>Serviços</dt><dd className="num">{money(estimate.services)}</dd></div>}
            {!table && <div><dt>Lucro</dt><dd className="num">{money(estimate.profit)}</dd></div>}
            <div className="mt-2 border-t border-linha pt-2 font-semibold text-tinta"><dt>Preço sugerido</dt><dd className="num">{money(estimate.price)}</dd></div>
          </dl>}
          <div className="mt-4">
            <Field label="Preço para o cliente"><NumberInput prefix="R$" value={price} onChange={n => change({ price: Math.max(0, n), touched: true })} /></Field>
            {d.touched && !!estimate?.price && estimate.price !== price && <button type="button" className="ligacao mt-1.5 text-sm" onClick={() => change({ touched: false })}>Usar o sugerido, {money(estimate.price)}</button>}
          </div>
          {prefs.prices_are_examples && <p className="mt-3 text-sm text-alerta">A hora, a margem e a tabela ainda são exemplos. Troque em Configurações.</p>}
        </section>

        <div className="sticky bottom-0 -mx-5 -mb-5 space-y-2 border-t border-linha bg-lado p-4 lg:-bottom-5 lg:px-5">
          {error && <ErrorText>{error}</ErrorText>}
          {order
            ? <button disabled={!!busy} className="botao botao-acao w-full">{busy && <LoaderCircle className="animate-spin" />}Salvar</button>
            : <>
                <button type="button" disabled={!!busy} onClick={() => save(true)} className="botao botao-acao w-full">{busy === 'fila' && <LoaderCircle className="animate-spin" />}Já aprovado, mandar para a fila</button>
                <button disabled={!!busy} className="botao botao-linha w-full">{busy === 'salvar' && <LoaderCircle className="animate-spin" />}Salvar como orçamento</button>
              </>}
        </div>
      </aside>
    </form>
  )
}
