import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Swatch } from '@/components/bits'
import { Modal } from '@/components/ui'
import { call } from '@/lib/api'
import { STATUS } from '@/lib/format'
import { useSheet, type Kind } from '@/lib/nav'

type Found = { orders: { id: number; title: string; customer: string; status: string }[]; customers: { id: number; name: string; phone: string }[]; materials: { id: number; name: string; color: string }[] }

export function SearchBox({ onClose }: { onClose: () => void }) {
  const sheet = useSheet()
  const [text, setText] = useState(''), [found, setFound] = useState<Found | null>(null), [at, setAt] = useState(0)
  useEffect(() => {
    if (!text.trim()) return setFound(null)
    let live = true
    const clock = setTimeout(() => call<Found>('GET', `/search?q=${encodeURIComponent(text)}`).then(f => { if (live) { setFound(f); setAt(0) } }, () => {}), 160)
    return () => { live = false; clearTimeout(clock) }
  }, [text])
  const rows: { kind: Kind; id: number; name: string; detail: string; color?: string }[] = found ? [
    ...found.orders.map(o => ({ kind: 'pedido' as const, id: o.id, name: o.title, detail: `#${o.id}, ${o.customer}, ${STATUS[o.status].toLowerCase()}` })),
    ...found.customers.map(c => ({ kind: 'cliente' as const, id: c.id, name: c.name, detail: c.phone || 'Cliente' })),
    ...found.materials.map(m => ({ kind: 'material' as const, id: m.id, name: m.name, detail: 'Material', color: m.color })),
  ] : []
  const go = (n: number) => { const r = rows[n]; if (r) { onClose(); sheet.open(r.kind, r.id) } }
  return (
    <Modal title="Buscar" onClose={onClose}>
      <div className="p-4"><span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-cinza" /><input data-foco aria-label="Buscar pedido, cliente ou material" placeholder="Pedido, cliente, telefone, material ou número" className="campo min-h-12 pl-10" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(rows.length - 1, at + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) } if (e.key === 'Enter') go(at) }} /></span>
        <ul className="mt-2 min-h-40">{rows.map((r, n) => <li key={`${r.kind}${r.id}`}><button onClick={() => go(n)} onPointerMove={() => setAt(n)} className={`flex min-h-13 w-full items-center gap-3 rounded-lg px-3 text-left ${n === at ? 'bg-suave' : ''}`}>{r.color && <Swatch color={r.color} />}<span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span><span className="block truncate text-sm text-cinza">{r.detail}</span></span></button></li>)}{found && !rows.length && <li className="px-3 py-6 text-center text-cinza">Nada encontrado para “{text}”</li>}</ul></div>
    </Modal>
  )
}
