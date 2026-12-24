import { ChevronLeft, ChevronRight, Pin, PinOff } from 'lucide-react'
import { useState } from 'react'
import { Due, Pinned, reason, StateTag, Strip, Swatches } from '@/components/bits'
import { Empty, Failed, Loading, Long, PageHeader, SearchInput, Tabs } from '@/components/ui'
import { moveTo, setPinned, startStage } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { addDays, finds, isoDay, longDay, many, monthName, near, shortDay, today } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card } from '@/lib/types'

export type Queue = { stages: { id: number; name: string; is_delivery: boolean }[]; items: Card[] }

export function Production() {
  const { get, set } = useParams()
  const view = get('v') || 'quadro', search = get('q')
  const { data, error, retry } = useGet<Queue>('/queue')
  const items = data?.items.filter(o => finds(search, o.title, o.customer.name, `#${o.id}`)) ?? []
  return (
    <>
      <PageHeader title="Produção"><SearchInput value={search} onChange={q => set({ q })} placeholder="Buscar na produção" /></PageHeader>
      <Tabs label="Ver como" value={view} onChange={v => set({ v: v === 'quadro' ? null : v })} options={[{ id: 'quadro', name: 'Quadro' }, { id: 'fila', name: 'Fila' }, { id: 'calendario', name: 'Entregas' }]} />
      <div className="mt-4">{error ? <Failed error={error} retry={retry} /> : !data ? <Loading /> : !items.length && view !== 'calendario' ? <Empty title={search ? `Nada encontrado para “${search}”` : 'A oficina está vazia'}>{!search && 'Quando um orçamento é aprovado, ele aparece aqui.'}</Empty> : view === 'fila' ? <Line items={items} /> : view === 'calendario' ? <Calendar items={items} /> : <Board stages={data.stages} items={items} />}</div>
    </>
  )
}

function Board({ stages, items }: { stages: Queue['stages']; items: Card[] }) {
  const sheet = useSheet()
  const [drag, setDrag] = useState<Card | null>(null), [over, setOver] = useState('')
  const waits = (o: Card) => !o.started && (o.state === 'waiting' || o.state === 'paused')
  const columns = [
    { id: 'espera', name: 'Esperando material', stage: null, cards: items.filter(waits) },
    ...stages.map(s => ({ id: String(s.id), name: s.name, stage: s, cards: items.filter(o => !waits(o) && o.current?.stage_id === s.id) })),
    { id: 'pronto', name: 'Pronto', stage: null, cards: items.filter(o => o.state === 'done') },
  ]
  const lost = items.filter(o => !columns.some(c => c.cards.includes(o)))
  if (lost.length) columns.splice(-1, 0, { id: 'outras', name: 'Outras etapas', stage: null, cards: lost })
  // quem espera material já está nesta etapa: soltar nela é pedir para começar assim mesmo
  const drop = (o: Card, stage: Queue['stages'][number] | null) => waits(o) && stage?.id === o.current?.stage_id ? startStage(o, true) : moveTo(o, stage)
  const accepts = (c: (typeof columns)[number]) => !!drag && !c.cards.includes(drag) && (c.id === 'pronto' || !!c.stage && drag.stages.some(s => s.stage_id === c.stage!.id))
  return (
    <div tabIndex={0} aria-label="Quadro da produção" className="flex snap-x gap-3 overflow-x-auto pb-4 max-md:-mx-4 max-md:scroll-px-4 max-md:px-4">
      {columns.map(c => (
        <section key={c.id} aria-label={c.name} onDragOver={e => { if (accepts(c)) { e.preventDefault(); setOver(c.id) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver('') }} onDrop={e => { e.preventDefault(); setOver(''); if (drag && accepts(c)) drop(drag, c.stage) }}
          className={`flex max-h-[calc(100dvh-13.5rem)] w-[80vw] max-w-80 shrink-0 snap-start flex-col rounded-xl border bg-lado transition-colors md:w-64 xl:min-w-0 xl:flex-1 ${over === c.id ? 'border-acao bg-suave' : 'border-linha'} ${drag && !accepts(c) && !c.cards.includes(drag) ? 'opacity-45' : ''}`}>
          <h2 className="secao flex items-baseline justify-between px-3 pb-2 pt-3">{c.name}<span className="num text-sm font-normal text-cinza">{c.cards.length}</span></h2>
          <div className="min-h-24 space-y-2 overflow-y-auto px-2 pb-2">
            <Long items={c.cards} first={25}>{o => (
              <button key={o.id} draggable onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(o.id)); setDrag(o) }} onDragEnd={() => { setDrag(null); setOver('') }} onClick={() => sheet.open('pedido', o.id)}
                className={`block w-full rounded-lg border bg-cartao p-3 text-left transition hover:border-campo ${o.state === 'doing' ? 'border-laranja' : 'border-linha'} ${drag === o ? 'opacity-40' : ''}`}>
                <span className="flex items-start gap-2"><span className="min-w-0 flex-1 break-words font-semibold leading-snug">{o.title}</span><Pinned order={o} /></span>
                <span className="mt-0.5 flex items-center gap-2 text-cinza"><span className="min-w-0 flex-1 truncate">{o.customer.name}</span><Swatches colors={o.colors} /></span>
                <span className="my-2.5 block"><Strip stages={o.stages} /></span>
                <span className="flex flex-wrap items-center justify-between gap-1.5"><Due order={o} />{o.state === 'doing' ? <span className="text-sm font-semibold text-agora">{o.current?.user}</span> : (c.id === 'espera' || o.state === 'paused') && <StateTag order={o} />}</span>
              </button>
            )}</Long>
            {!c.cards.length && <p className="px-1 py-3 text-cinza">{c.id === 'espera' ? 'Nenhum pedido parado por material.' : 'Vazio'}</p>}
          </div>
        </section>
      ))}
    </div>
  )
}

function Line({ items }: { items: Card[] }) {
  const sheet = useSheet()
  return (
    <>
      <p className="mb-3 max-w-2xl text-cinza">Primeiro quem já começou, depois quem tem o material completo, do prazo mais curto para o mais longo. Quem espera material só entra quando chegar tudo.</p>
      <ol><Long items={items} first={40}>{(o, n) => (
        <li key={o.id} className="flex items-center gap-1 border-t border-linha hover:bg-lado">
          <button onClick={() => sheet.open('pedido', o.id)} className="grid min-w-0 flex-1 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 py-3 text-left md:grid-cols-[2rem_minmax(0,1.6fr)_9.5rem_minmax(10rem,1fr)_8rem]">
            <span className="num text-cinza">{n + 1}</span>
            <span className="min-w-0"><span className="flex items-center gap-2"><Swatches colors={o.colors} /><span className="truncate font-semibold">{o.title}</span></span><span className="block text-cinza">{o.customer.name}. {reason(o)}</span></span>
            <span className="max-md:col-start-2"><StateTag order={o} /></span><span className="max-md:col-start-2"><Due order={o} /></span>
            <span className="num text-cinza max-md:hidden">{o.forecast && o.state !== 'done' ? `pronto ${shortDay(o.forecast)}` : ''}</span>
          </button>
          {o.started ? <span className="w-10 shrink-0 max-md:hidden" /> : <button className="icone" aria-label={o.pinned ? `Tirar ${o.title} da frente` : `Passar ${o.title} na frente`} title={o.pinned ? 'Voltar à ordem normal' : 'Passar na frente'} onClick={() => setPinned([o.id], !o.pinned)}>{o.pinned ? <PinOff /> : <Pin />}</button>}
        </li>
      )}</Long></ol>
    </>
  )
}

function Calendar({ items }: { items: Card[] }) {
  const sheet = useSheet()
  const [month, setMonth] = useState(() => today().slice(0, 8) + '01')
  const step = (n: number) => { const d = new Date(`${month}T12:00`); d.setMonth(d.getMonth() + n); setMonth(isoDay(d)) }
  const first = new Date(`${month}T12:00`), start = addDays(month, -((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, n) => addDays(start, n)), shown = days[35].slice(0, 7) === month.slice(0, 7) ? days : days.slice(0, 35)
  const on = (day: string) => items.filter(o => o.due_date === day)
  const mine = items.filter(o => o.due_date?.startsWith(month.slice(0, 7))).sort((a, b) => a.due_date!.localeCompare(b.due_date!)), undated = items.filter(o => !o.due_date)
  const tone = (o: Card) => o.risk === 'late' ? 'bg-ruim-suave text-ruim' : o.risk === 'risk' ? 'bg-alerta-suave text-alerta' : 'bg-suave'
  return (
    <>
      <div className="mb-3 flex items-center gap-1"><h2 className="secao mr-auto first-letter:uppercase">{monthName(month)}</h2><button className="botao botao-linha" onClick={() => setMonth(today().slice(0, 8) + '01')}>Este mês</button><button className="icone" aria-label="Mês anterior" onClick={() => step(-1)}><ChevronLeft /></button><button className="icone" aria-label="Próximo mês" onClick={() => step(1)}><ChevronRight /></button></div>
      <div className="hidden overflow-hidden rounded-xl border border-linha lg:block">
        <div className="grid grid-cols-7 border-b border-linha bg-lado text-cinza">{['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(d => <span key={d} className="px-2.5 py-1.5">{d}</span>)}</div>
        <div className="-mb-px -mr-px grid grid-cols-7">{shown.map(day => { const list = on(day); return (
          <div key={day} className={`min-h-26 border-b border-r border-linha p-1.5 ${day.slice(0, 7) !== month.slice(0, 7) ? 'bg-lado text-cinza' : ''}`}>
            <span className={`num mb-1 grid size-6 place-items-center rounded-full text-sm ${day === today() ? 'bg-acao font-semibold text-na-acao' : ''}`}>{Number(day.slice(8))}</span>
            {list.slice(0, list.length > 4 ? 3 : 4).map(o => <button key={o.id} title={`${o.title}, ${o.customer.name}`} onClick={() => sheet.open('pedido', o.id)} className={`mb-1 block w-full truncate rounded px-1.5 py-0.5 text-left text-sm hover:underline ${tone(o)}`}>{o.title}</button>)}
            {list.length > 4 && <details><summary className="px-1.5 text-sm text-cinza">mais {list.length - 3}</summary>{list.slice(3).map(o => <button key={o.id} onClick={() => sheet.open('pedido', o.id)} className={`mt-1 block w-full truncate rounded px-1.5 py-0.5 text-left text-sm ${tone(o)}`}>{o.title}</button>)}</details>}
          </div>) })}</div>
      </div>
      <div className="lg:hidden">{!mine.length && <Empty title="Nenhuma entrega neste mês" />}{[...new Set(mine.map(o => o.due_date!))].map(day => <section key={day} className="mb-5"><h3 className={`font-semibold first-letter:uppercase ${day === today() ? 'text-agora' : ''}`}>{day === today() ? 'Hoje' : longDay(day)}</h3>{on(day).map(o => <button key={o.id} className="item" onClick={() => sheet.open('pedido', o.id)}><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.title}</span><span className="block truncate text-cinza">{o.customer.name}</span></span><StateTag order={o} /></button>)}</section>)}</div>
      <p className="mt-3 text-cinza">{many(mine.length, 'entrega', 'entregas')} no mês{undated.length > 0 && `, ${many(undated.length, 'pedido sem data', 'pedidos sem data')}`}. {mine[0] && !mine.some(o => o.due_date! >= today()) ? '' : mine.find(o => o.due_date! >= today()) ? `A próxima é ${near(mine.find(o => o.due_date! >= today())!.due_date!)}.` : ''}</p>
    </>
  )
}
