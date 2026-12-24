import { Due, StateTag } from '@/components/bits'
import { PaidBar, StepsBar } from '@/components/grid'
import { Tick, type Selection } from '@/components/select'
import { money } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Card } from '@/lib/types'

/** Pedidos no celular: o mesmo que a planilha mostra, um embaixo do outro. */
export function OrderList({ orders, selection }: { orders: Card[]; selection: Selection }) {
  const sheet = useSheet()
  return (
    <ul>{orders.map(o => (
      <li key={o.id} className={`flex items-center border-t border-linha ${selection.picked.has(o.id) ? 'bg-suave' : ''}`}>
        {selection.on && <Tick id={o.id} name={o.title} selection={selection} all={orders.map(x => x.id)} />}
        <button onClick={() => sheet.open('pedido', o.id)} className="min-w-0 flex-1 py-3.5 text-left">
          <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 flex-1 truncate font-semibold">{o.title}</span><span className="num shrink-0">{money(o.price!)}</span></span>
          <span className="block truncate text-cinza">{o.customer.name}</span>
          <span className="mt-2 flex items-center justify-between gap-3"><StateTag order={o} /><Due order={o} /></span>
          {o.status === 'active' && <span className="mt-2.5 grid grid-cols-2 gap-4"><PaidBar order={o} /><StepsBar order={o} /></span>}
        </button>
      </li>
    ))}</ul>
  )
}
