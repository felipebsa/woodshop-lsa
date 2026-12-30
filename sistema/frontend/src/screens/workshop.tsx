// A tela da oficina: feita para o celular, com uma mão, no meio do serviço.
import { CircleCheck, StickyNote } from 'lucide-react'
import { useState } from 'react'
import { Due, Pinned, reason, StateTag, Swatches } from '@/components/bits'
import { MemoNote } from '@/components/memos'
import { confirm, Empty, Failed, Loading, Long } from '@/components/ui'
import { arrivedFromCustomer, finishStage, startStage } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { many, since } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import { useSession } from '@/lib/session'
import type { Card, Memo } from '@/lib/types'
import type { Queue } from './production'

const KEY = 'lsa-minha-etapa'
const saved = () => { try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 } }

export function Workshop() {
  const { user } = useSession()
  const { data, error, retry } = useGet<Queue>('/queue'), general = useGet<(Memo & { order: unknown; customer: unknown })[]>('/memos').data?.filter(m => !m.order && !m.customer) ?? []
  const [stage, setStage] = useState(saved)
  const choose = (id: number) => { setStage(id); try { localStorage.setItem(KEY, String(id)) } catch { /* segue sem lembrar */ } }
  if (error) return <Failed error={error} retry={retry} />
  if (!data) return <Loading />
  const now = data.stages.some(s => s.id === stage) ? stage : 0
  const here = data.items.filter(o => !now || o.current?.stage_id === now)
  const mine = data.items.filter(o => o.state === 'doing' && o.current?.user_id === user.id), others = here.filter(o => o.state === 'doing' && o.current?.user_id !== user.id)
  const ready = here.filter(o => o.state === 'ready'), stuck = here.filter(o => o.state === 'waiting' || o.state === 'paused')
  const coming = now ? data.items.filter(o => { const n = o.stages.findIndex(s => s.stage_id === now); return n > 0 && o.stages[n - 1].id === o.current?.id && o.state === 'doing' }) : []
  const count = (id: number) => data.items.filter(o => o.state === 'ready' && o.current?.stage_id === id).length
  return (
    <div className="mx-auto max-w-2xl">
      {general.length > 0 && <div className="mb-6 space-y-2">{general.map(m => <MemoNote key={m.id} memo={m} about={`Para todos, ${since(m.created_at)}`} />)}</div>}
      {mine.length > 0 && <section className="mb-6"><h1 className="titulo mb-3">Com você agora</h1><div className="space-y-3">{mine.map(o => <Job key={o.id} order={o} main action="finish" />)}</div></section>}
      <h2 className={mine.length ? 'secao mb-2 text-xl' : 'titulo mb-3'}>{mine.length ? 'Depois' : ready.length ? 'O que fazer agora' : 'Fila da oficina'}</h2>
      <div role="group" aria-label="Etapa" className="fila-abas mb-4">{[{ id: 0, name: 'Tudo' }, ...data.stages].map(s => <button key={s.id} aria-pressed={now === s.id} onClick={() => choose(s.id)} className="min-h-11 whitespace-nowrap rounded-full border border-borda px-4 font-medium text-cinza aria-pressed:border-acao aria-pressed:bg-acao aria-pressed:text-na-acao">{s.name}{s.id > 0 && count(s.id) > 0 && <span className="num ml-1.5 opacity-75">{count(s.id)}</span>}</button>)}</div>
      <div className="space-y-3"><Long key={now} items={ready} first={8}>{(o, n) => <Job key={o.id} order={o} action="start" main={n === 0 && !mine.length} />}</Long></div>
      {!ready.length && <Empty title={now ? 'Nada pronto para esta etapa' : 'Nada para começar'}>{coming.length ? 'Tem pedido chegando da etapa anterior.' : 'Quando chegar material ou um pedido novo, aparece aqui sozinho.'}</Empty>}
      {coming.length > 0 && <Group title="Chegando da etapa anterior" list={coming} />}
      {others.length > 0 && <Group title="Com os colegas" list={others} open />}
      {stuck.length > 0 && <Group title="Ainda não pode começar" list={stuck} />}
      {!data.items.length && <p className="mt-6 flex items-center justify-center gap-2 text-cinza"><CircleCheck className="size-5 text-certo" />Nenhum pedido na oficina.</p>}
    </div>
  )
}

function Job({ order: o, action, main }: { order: Card; action: 'start' | 'finish'; main?: boolean }) {
  const sheet = useSheet()
  const [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); await (action === 'start' ? startStage(o, false) : finishStage(o)); setBusy(false) }
  return (
    <article className={`painel overflow-hidden ${action === 'finish' ? 'border-2 border-laranja' : main ? 'border-2 border-acao' : ''}`}>
      <button className="block w-full p-4 text-left" onClick={() => sheet.open('pedido', o.id)}>
        <span className="flex items-start gap-2.5"><span className="min-w-0 flex-1 break-words text-lg font-semibold leading-snug">{o.title}</span><Pinned order={o} /><Swatches colors={o.colors} /></span>
        <span className="block text-cinza">{o.customer.name}, <span className="num">#{o.id}</span></span>
        <span className="mt-2 flex flex-wrap items-center gap-2">{action === 'finish' ? <span className="font-medium text-agora">Você começou {since(o.current!.started_at!)}</span> : <Due order={o} />}{o.issues.length > 0 && <span className="selo bg-ruim-suave text-ruim">{many(o.issues.length, 'aviso', 'avisos')}</span>}</span>
      </button>
      {o.memos.length > 0 && <div className="space-y-2 px-3 pb-3">{o.memos.map(m => <MemoNote key={m.id} memo={m} />)}</div>}
      <div className="px-3 pb-3"><button disabled={busy} onClick={go} className={`botao min-h-13 w-full text-base ${main ? 'botao-acao' : 'botao-linha'}`}>{action === 'start' ? `Começar ${o.current!.name.toLowerCase()}` : `Terminei ${o.current!.name.toLowerCase()}`}</button></div>
    </article>
  )
}

function Group({ title, list, open }: { title: string; list: Card[]; open?: boolean }) {
  const sheet = useSheet()
  return <details open={open} className="mt-6"><summary className="secao min-h-11 py-2.5">{title} <span className="num font-normal text-cinza">{list.length}</span></summary><ul>{list.map(o => <li key={o.id} className="border-t border-linha py-3"><button className="block w-full text-left" onClick={() => sheet.open('pedido', o.id)}><span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-semibold">{o.title}</span>{o.memos.length > 0 && <StickyNote aria-label="Tem recado" className="size-4 shrink-0 text-cinza" />}<StateTag order={o} /></span><span className="mt-0.5 block text-cinza">{o.customer.name}. {reason(o)}</span></button>{o.state === 'waiting' && o.customer_material && !o.customer_material_arrived && <button className="botao botao-linha mt-2" onClick={async () => { if (await confirm({ title: 'O material do cliente chegou?', text: `${o.title}, de ${o.customer.name}. O pedido entra na fila.`, yes: 'Chegou' })) arrivedFromCustomer(o, true) }}>Material do cliente chegou</button>}</li>)}</ul></details>
}

/** Para a gestão: o que o funcionário vê no celular, sem deixar mexer. */
export function WorkshopPreview() {
  return (
    <>
      <header className="mb-6 max-w-2xl"><h1 className="titulo">O que a oficina vê</h1><p className="mt-2 text-cinza">Quem é da oficina entra com o próprio usuário, no celular, e vê só isto: o que fazer agora, na ordem certa, com os seus recados. Não vê valores nem relatórios. Quando alguém toca em Começar ou Terminei, a sua tela muda sozinha.</p></header>
      <div inert className="max-h-[46rem] max-w-[25rem] overflow-hidden rounded-[2rem] border-[6px] border-borda bg-fundo p-4"><Workshop /></div>
    </>
  )
}
