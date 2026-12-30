import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { StateTag } from '@/components/bits'
import { Empty, Failed, Loading, PageHeader } from '@/components/ui'
import { setDue } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { addDays, isoDay, longDay, many, monthName, today } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card } from '@/lib/types'
import type { Queue } from './production'

/** O mês das entregas. No computador, arrastar um pedido para outro dia muda a entrega. */
export function Calendar() {
  const { get, set } = useParams(), sheet = useSheet()
  const { data, error, retry } = useGet<Queue>('/queue')
  const [drag, setDrag] = useState<Card | null>(null), [over, setOver] = useState('')
  const thisMonth = today().slice(0, 7), month = `${/^\d{4}-\d\d$/.test(get('mes')) ? get('mes') : thisMonth}-01`
  const go = (n: number) => { const d = new Date(`${month}T12:00`); d.setMonth(d.getMonth() + n); const m = isoDay(d).slice(0, 7); set({ mes: m === thisMonth ? null : m }) }
  const first = new Date(`${month}T12:00`), start = addDays(month, -((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, n) => addDays(start, n)), shown = days[35].slice(0, 7) === month.slice(0, 7) ? days : days.slice(0, 35)
  const items = data?.items ?? [], on = (day: string) => items.filter(o => o.due_date === day)
  const mine = items.filter(o => o.due_date?.startsWith(month.slice(0, 7))).sort((a, b) => a.due_date!.localeCompare(b.due_date!)), undated = items.filter(o => !o.due_date).length
  const tone = (o: Card) => o.risk === 'late' ? 'bg-ruim-suave text-ruim' : o.risk === 'risk' ? 'bg-alerta-suave text-alerta' : 'bg-suave'
  const chip = (o: Card) => <button key={o.id} draggable title={`${o.title}, ${o.customer.name}`} onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', o.title); setDrag(o) }} onDragEnd={() => { setDrag(null); setOver('') }} onClick={() => sheet.open('pedido', o.id)} className={`mb-1 block w-full truncate rounded-md px-2 py-1 text-left hover:brightness-95 ${tone(o)} ${drag === o ? 'opacity-40' : ''}`}>{o.title}</button>
  return (
    <>
      <PageHeader title="Calendário"><span className="flex items-center gap-1"><button className="icone" aria-label="Mês anterior" onClick={() => go(-1)}><ChevronLeft /></button><h2 className="secao min-w-40 text-center first-letter:uppercase">{monthName(month)}</h2><button className="icone" aria-label="Próximo mês" onClick={() => go(1)}><ChevronRight /></button>{month.slice(0, 7) !== thisMonth && <button className="botao botao-linha ml-2" onClick={() => set({ mes: null })}>Hoje</button>}</span></PageHeader>
      {error ? <Failed error={error} retry={retry} /> : !data ? <Loading /> : <>
        <div className="hidden overflow-hidden rounded-xl border border-linha lg:block">
          <div className="grid grid-cols-7 border-b border-linha text-cinza">{['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(d => <span key={d} className="px-3 py-2">{d}</span>)}</div>
          <div className="-mb-px -mr-px grid grid-cols-7">{shown.map(day => { const list = on(day); return (
            <div key={day} onDragOver={e => { if (drag) { e.preventDefault(); setOver(day) } }} onDrop={e => { e.preventDefault(); setOver(''); if (drag && drag.due_date !== day) setDue(drag, day) }} className={`min-h-28 min-w-0 border-b border-r border-linha p-1.5 ${over === day ? 'bg-suave' : day.slice(0, 7) !== month.slice(0, 7) ? 'bg-lado text-cinza' : ''}`}>
              <span className={`num mb-1 grid size-6.5 place-items-center rounded-full ${day === today() ? 'bg-acao font-semibold text-na-acao' : ''}`}>{Number(day.slice(8))}</span>
              {list.slice(0, list.length > 4 ? 3 : 4).map(chip)}
              {list.length > 4 && <details><summary className="px-2 text-cinza">mais {list.length - 3}</summary>{list.slice(3).map(chip)}</details>}
            </div>) })}</div>
        </div>
        <div className="lg:hidden">{!mine.length && <Empty title="Nenhuma entrega neste mês" />}{[...new Set(mine.map(o => o.due_date!))].map(day => <section key={day} className="mb-6"><h3 className="pb-1 font-semibold first-letter:uppercase">{day === today() ? 'Hoje' : longDay(day)}</h3>{on(day).map(o => <button key={o.id} className="item" onClick={() => sheet.open('pedido', o.id)}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{o.title}</span><span className="block truncate text-cinza">{o.customer.name}</span></span><StateTag order={o} /></button>)}</section>)}</div>
        <p className="mt-3 text-cinza">{many(mine.length, 'entrega', 'entregas')} no mês{undated > 0 && `, ${many(undated, 'pedido sem data', 'pedidos sem data')}`}.</p>
      </>}
    </>
  )
}
