import { Plus } from 'lucide-react'
import { useState } from 'react'
import { MemoForm, MemoLine } from '@/components/memos'
import { Empty, Failed, Loading, PageHeader } from '@/components/ui'
import { resolveIssue } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { since } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Issue, Memo } from '@/lib/types'

export type MemoRow = Memo & { order: { id: number; title: string; customer: string } | null; customer: { id: number; name: string } | null }

export function MemoAbout({ memo: m }: { memo: MemoRow }) {
  const sheet = useSheet()
  if (m.order) return <button className="ligacao text-left" onClick={() => sheet.open('pedido', m.order!.id)}>{m.order.title}, {m.order.customer}</button>
  if (m.customer) return <>Todos os pedidos de <button className="ligacao text-left" onClick={() => sheet.open('cliente', m.customer!.id)}>{m.customer.name}</button></>
  return <>Para a oficina toda</>
}

/** A conversa entre a gestão e a oficina em um lugar só. */
export function Notes() {
  const issues = useGet<Issue[]>('/issues'), memos = useGet<MemoRow[]>('/memos'), sheet = useSheet()
  const [writing, setWriting] = useState(false)
  if (issues.error ?? memos.error) return <Failed error={(issues.error ?? memos.error)!} retry={() => { issues.retry(); memos.retry() }} />
  return (
    <>
      <PageHeader title="Recados"><button className="botao botao-acao" onClick={() => setWriting(true)}><Plus />Novo recado</button></PageHeader>
      {!issues.data || !memos.data ? <Loading /> : <div className="grid items-start gap-x-14 gap-y-10 xl:grid-cols-2">
        <section><h2 className="secao pb-2">A oficina avisou</h2>
          {issues.data.map(i => <div key={i.id} className="item items-start"><button className="min-w-0 flex-1 text-left" onClick={() => i.order ? sheet.open('pedido', i.order.id) : i.material && sheet.open('material', i.material.id)}><span className="block break-words font-semibold">{i.text}</span><span className="block text-sm text-cinza">{i.user}, {since(i.created_at)}{i.order && `, ${i.order.title}`}{i.material && `, ${i.material.name}`}{i.blocks && <span className="font-medium text-ruim">. Pedido parado</span>}</span></button><button className="botao botao-linha" onClick={() => resolveIssue(i.id)}>Resolvido</button></div>)}
          {!issues.data.length && <p className="border-t border-linha py-3 text-cinza">Nenhum aviso esperando você.</p>}</section>
        <section><h2 className="secao pb-2">Você deixou para a oficina</h2>
          {memos.data.map(m => <MemoLine key={m.id} memo={m} about={<MemoAbout memo={m} />} />)}
          {!memos.data.length && <Empty title="Nenhum recado">Escreva aqui o que a oficina precisa saber de um pedido ou de um cliente. Aparece no celular de quem está com ele.</Empty>}</section>
      </div>}
      {writing && <MemoForm onClose={() => setWriting(false)} />}
    </>
  )
}
