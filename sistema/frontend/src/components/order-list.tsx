import { Due, Pinned, StateTag, Strip, Swatches } from '@/components/bits'
import { money } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Card } from '@/lib/types'

/** Linhas de pedido. No computador vira tabela; no celular, cartão. Com `picked`, dá para marcar vários. */
export function OrderList({ orders, picked, onPick, hideCustomer }: { orders: Card[]; picked?: Set<number>; onPick?: (id: number, range: boolean) => void; hideCustomer?: boolean }) {
  const sheet = useSheet()
  return (
    <ul>{orders.map(o => (
      <li key={o.id} className={`flex items-center border-t border-linha ${picked?.has(o.id) ? 'bg-suave' : 'hover:bg-lado'}`}>
        {onPick && <label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Marcar ${o.title}`} checked={picked!.has(o.id)} onClick={e => onPick(o.id, e.shiftKey)} readOnly /></label>}
        <button onClick={() => sheet.open('pedido', o.id)} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 pr-1 text-left md:grid-cols-[minmax(0,2.2fr)_minmax(6rem,1fr)_9.5rem_minmax(9rem,1.1fr)_6.5rem]">
          <span className="min-w-0"><span className="flex items-center gap-2"><Swatches colors={o.colors} /><span className="truncate font-semibold">{o.title}</span><Pinned order={o} /></span><span className="block truncate text-cinza"><span className="num">#{o.id}</span>{!hideCustomer && `, ${o.customer.name}`}</span></span>
          <span className="max-md:order-3 max-md:col-span-2"><Strip stages={o.stages} /></span>
          <span className="max-md:order-2 max-md:justify-self-end"><StateTag order={o} /></span>
          <span className="max-md:order-4"><Due order={o} /></span>
          <span className="num justify-self-end text-right max-md:order-5">{o.price !== undefined && <span className="font-semibold">{money(o.price)}</span>}{o.price! > o.paid! && o.status !== 'quote' && o.status !== 'lost' && o.paid! > 0 && <span className="block text-sm text-cinza">{money(o.price! - o.paid!)} a receber</span>}</span>
        </button>
      </li>
    ))}</ul>
  )
}
