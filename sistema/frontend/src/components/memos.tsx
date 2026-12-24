// Recados da gestão para a oficina: escritos no computador, lidos no celular de quem está com o pedido.
import { CheckCheck, Ellipsis, Pencil, StickyNote, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Combo, Field, FormModal, Menu, notify } from '@/components/ui'
import { attempt } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { since } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Customer, Memo } from '@/lib/types'
import type { Queue } from '@/screens/production'

type About = { order?: { id: number; title: string }; customer?: { id: number; name: string } }

/** Do lado de quem produz: o recado em destaque e um botão para dizer que leu. */
export function MemoNote({ memo: m, about }: { memo: Memo; about?: string }) {
  const { user } = useSession(), seen = m.seen.some(s => s.id === user.id)
  return (
    <div className="recado rounded-lg px-3.5 py-3">
      <p className="flex gap-2.5"><StickyNote aria-hidden className="mt-0.5 size-4.5 shrink-0" /><span className="min-w-0 whitespace-pre-wrap break-words text-base font-medium">{m.text}</span></p>
      <p className="mt-1.5 flex min-h-9 flex-wrap items-center gap-x-3 pl-7 text-sm">{about ?? `${m.user ?? 'Gestão'}, ${since(m.created_at)}`}{seen ? <span className="ml-auto flex items-center gap-1.5"><CheckCheck className="size-4" />Você leu</span> : <button className="botao botao-linha ml-auto" onClick={() => attempt(() => send('POST', `/memos/${m.id}/seen`))}>Entendi</button>}</p>
    </div>
  )
}

/** Do lado da gestão: o que foi escrito e quem já leu. */
export function MemoLine({ memo: m, about }: { memo: Memo; about?: React.ReactNode }) {
  const [editing, setEditing] = useState(false)
  const remove = () => attempt(async () => { await send('POST', `/memos/${m.id}/remove`); notify('Recado tirado da oficina', () => send('POST', `/memos/${m.id}/remove?removed=false`)) })
  return (
    <div className="item items-start"><div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words">{m.text}</p><p className="mt-0.5 text-sm text-cinza">{about}{about && '. '}{m.seen.length ? <span className="font-medium text-certo">{m.seen.map(s => s.name).join(' e ')} {m.seen.length > 1 ? 'leram' : 'leu'}</span> : 'Ninguém leu ainda'}, {since(m.created_at)}</p></div>
      <Menu label="Opções do recado" icon={<Ellipsis />} items={[{ label: 'Editar', icon: <Pencil />, run: () => setEditing(true) }, { label: 'Tirar da oficina', icon: <Trash2 />, bad: true, run: remove }]} />
      {editing && <MemoForm memo={m} onClose={() => setEditing(false)} />}
    </div>
  )
}

export function MemoForm({ memo, about, onClose }: { memo?: Memo; about?: About; onClose: () => void }) {
  const [text, setText] = useState(memo?.text ?? ''), [to, setTo] = useState<'all' | 'order' | 'customer'>(about?.customer ? 'customer' : 'order'), [target, setTarget] = useState<{ id: number; name: string } | null>(null)
  const free = !memo && !about, queue = useGet<Queue>(free ? '/queue' : null), customers = useGet<Customer[]>(free ? '/customers' : null)
  return (
    <FormModal title={memo ? 'Editar recado' : 'Recado para a oficina'} save={memo ? 'Salvar' : 'Enviar'} onClose={onClose} onSave={async () => {
      if (memo) { await send('PUT', `/memos/${memo.id}`, { text }); notify('Recado salvo') }
      else {
        const m = await send<Memo>('POST', '/memos', { text, order_id: about?.order?.id ?? (free && to === 'order' ? target?.id : null), customer_id: about?.customer?.id ?? (free && to === 'customer' ? target?.id : null) })
        notify('A oficina já vê o recado no celular', () => send('POST', `/memos/${m.id}/remove`))
      }
    }}>
      {about && <p className="text-cinza">{about.order ? `Aparece no pedido ${about.order.title}.` : `Aparece em todos os pedidos de ${about.customer!.name}.`}</p>}
      {free && <>
        <div role="group" aria-label="Para onde vai" className="grid grid-cols-3 gap-1 rounded-lg bg-suave p-1">{([['order', 'Um pedido'], ['customer', 'Um cliente'], ['all', 'Todo mundo']] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={to === k} onClick={() => { setTo(k); setTarget(null) }} className="min-h-9 rounded-md font-medium text-cinza aria-pressed:bg-cartao aria-pressed:text-tinta aria-pressed:shadow-sm">{n}</button>)}</div>
        {to === 'order' && <Combo key="p" label="Pedido" required placeholder="Digite o pedido ou o cliente" value={target?.name ?? ''} options={(queue.data?.items ?? []).map(o => ({ id: o.id, name: o.title, detail: o.customer.name }))} onPick={setTarget} />}
        {to === 'customer' && <Combo key="c" label="Cliente" required placeholder="Digite o cliente" value={target?.name ?? ''} options={(customers.data ?? []).map(c => ({ id: c.id, name: c.name }))} onPick={setTarget} />}
      </>}
      <Field label="Recado"><textarea data-foco={!free || undefined} required maxLength={1000} className="campo" value={text} onChange={e => setText(e.target.value)} placeholder="Ex.: A cliente trocou o puxador para cava." /></Field>
    </FormModal>
  )
}
