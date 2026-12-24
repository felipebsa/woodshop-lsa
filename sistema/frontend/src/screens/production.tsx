import { ArrowLeft, ArrowRight, Ellipsis, Pencil, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Due, Pinned, StateTag } from '@/components/bits'
import { Empty, Failed, Field, FormModal, Loading, Long, Menu, notify, NumberInput, PageHeader, SearchInput } from '@/components/ui'
import { attempt, moveTo, startStage } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { finds } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'
import type { Card, Settings, Stage } from '@/lib/types'

export type Queue = { stages: { id: number; name: string; is_delivery: boolean }[]; items: Card[] }

export function Production() {
  const { get, set } = useParams()
  const search = get('q')
  const { data, error, retry } = useGet<Queue>('/queue'), settings = useGet<Settings>('/settings')
  const [column, setColumn] = useState<Stage | 'new' | null>(null)
  const items = data?.items.filter(o => finds(search, o.title, o.customer.name, `#${o.id}`)) ?? []
  return (
    <>
      <PageHeader title="Produção"><SearchInput value={search} onChange={q => set({ q })} placeholder="Buscar na produção" /><button className="botao botao-linha max-sm:w-full" onClick={() => setColumn('new')}><Plus />Nova coluna</button></PageHeader>
      {error ? <Failed error={error} retry={retry} /> : !data || !settings.data ? <Loading /> : search && !items.length ? <Empty title={`Nada encontrado para “${search}”`} /> : <Board stages={settings.data.stages} items={items} onEdit={setColumn} />}
      {column && settings.data && <StageForm stages={settings.data.stages} stage={column === 'new' ? undefined : column} onClose={() => setColumn(null)} />}
    </>
  )
}

const saveStages = (list: (Omit<Stage, 'id'> & { id: number | null })[], text: string) => attempt(async () => { await send('PUT', '/stages', list); notify(text) })

function StageForm({ stages, stage, onClose }: { stages: Stage[]; stage?: Stage; onClose: () => void }) {
  const [name, setName] = useState(stage?.name ?? ''), [hours, setHours] = useState(stage?.hours_per_day ?? 8)
  return <FormModal title={stage ? `Coluna ${stage.name}` : 'Nova coluna'} save={stage ? 'Salvar' : 'Criar coluna'} onClose={onClose} onSave={async () => {
    const at = stages.findIndex(s => s.is_delivery), fresh = { id: null, name, hours_per_day: hours, is_delivery: false }
    await send('PUT', '/stages', stage ? stages.map(s => s.id === stage.id ? { ...s, name, hours_per_day: hours } : s) : at < 0 ? [...stages, fresh] : [...stages.slice(0, at), fresh, ...stages.slice(at)])
    notify(stage ? 'Coluna salva' : `Coluna ${name} criada. Arraste os pedidos para ela.`)
  }}>
    <Field label="Nome" hint="Cada coluna é uma etapa por onde o pedido passa."><input data-foco required maxLength={40} className="campo" value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Pintura" /></Field>
    <Field label="Horas que a equipe dá conta por dia" hint="Entra na conta da previsão de entrega."><NumberInput suffix="horas" value={hours} onChange={setHours} /></Field>
  </FormModal>
}

function Board({ stages, items, onEdit }: { stages: Stage[]; items: Card[]; onEdit: (s: Stage) => void }) {
  const sheet = useSheet()
  const [drag, setDrag] = useState<Card | null>(null), [over, setOver] = useState('')
  const waits = (o: Card) => !o.started && (o.state === 'waiting' || o.state === 'paused')
  const columns = [
    { id: 'espera', name: 'Esperando material', stage: null as Stage | null, cards: items.filter(waits) },
    ...stages.map(s => ({ id: String(s.id), name: s.name, stage: s as Stage | null, cards: items.filter(o => !waits(o) && o.current?.stage_id === s.id) })),
    { id: 'pronto', name: 'Pronto', stage: null as Stage | null, cards: items.filter(o => o.state === 'done') },
  ]
  const lost = items.filter(o => !columns.some(c => c.cards.includes(o)))
  if (lost.length) columns.splice(-1, 0, { id: 'outras', name: 'Outras etapas', stage: null, cards: lost })
  // quem espera material já está nesta etapa: soltar nela é pedir para começar assim mesmo
  const drop = (o: Card, stage: Stage | null) => waits(o) && stage?.id === o.current?.stage_id ? startStage(o, true) : moveTo(o, stage)
  const accepts = (c: (typeof columns)[number]) => !!drag && !c.cards.includes(drag) && (c.id === 'pronto' || !!c.stage)
  const shift = (s: Stage, d: number) => { const n = stages.indexOf(s), l = [...stages]; [l[n], l[n + d]] = [l[n + d], l[n]]; saveStages(l, `${s.name} mudou de lugar`) }
  return (
    <div tabIndex={0} aria-label="Quadro da produção" className="flex snap-x gap-3 overflow-x-auto pb-4 max-md:-mx-4 max-md:scroll-px-4 max-md:px-4">
      {columns.map(c => (
        <section key={c.id} aria-label={c.name} onDragOver={e => { if (accepts(c)) { e.preventDefault(); setOver(c.id) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver('') }} onDrop={e => { e.preventDefault(); setOver(''); if (drag && accepts(c)) drop(drag, c.stage) }}
          className={`flex max-h-[calc(100dvh-8.5rem)] w-[80vw] max-w-80 shrink-0 snap-start flex-col rounded-xl transition-colors md:w-60 xl:min-w-44 xl:flex-1 ${over === c.id ? 'bg-suave outline-2 outline-acao' : 'bg-lado'} ${drag && !accepts(c) && !c.cards.includes(drag) ? 'opacity-45' : ''}`}>
          <h2 className="flex min-h-11 items-center gap-2 pl-3.5 pr-1 font-semibold">{c.name}<span className="num font-normal text-cinza">{c.cards.length}</span>
            {c.stage && <span className="ml-auto"><Menu label={`Opções de ${c.name}`} icon={<Ellipsis />} items={[
              { label: 'Mudar nome e horas', icon: <Pencil />, run: () => onEdit(c.stage!) },
              c.stage !== stages[0] && { label: 'Mover para a esquerda', icon: <ArrowLeft />, run: () => { shift(c.stage!, -1) } },
              c.stage !== stages.at(-1) && { label: 'Mover para a direita', icon: <ArrowRight />, run: () => { shift(c.stage!, 1) } },
              stages.length > 1 && { label: 'Tirar esta coluna', icon: <Trash2 />, bad: true, run: () => { saveStages(stages.filter(s => s !== c.stage), `Coluna ${c.name} tirada`) } },
            ]} /></span>}</h2>
          <div className="min-h-24 space-y-2 overflow-y-auto px-2 pb-2">
            <Long items={c.cards} first={25}>{o => (
              <button key={o.id} draggable onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(o.id)); setDrag(o) }} onDragEnd={() => { setDrag(null); setOver('') }} onClick={() => sheet.open('pedido', o.id)}
                className={`cartao block w-full rounded-lg bg-cartao p-3 text-left transition ${drag === o ? 'opacity-40' : ''}`}>
                <span className="flex items-start gap-2"><span className="min-w-0 flex-1 break-words font-semibold leading-snug">{o.title}</span>{o.memos.length > 0 && <StickyNote aria-label="Tem recado" className="mt-0.5 size-4 shrink-0 text-cinza" />}<Pinned order={o} /></span>
                <span className="mt-0.5 block truncate text-cinza">{o.customer.name}</span>
                <span className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5"><Due order={o} />{o.state === 'doing' ? <span className="font-semibold text-agora">{o.current?.user}</span> : o.state === 'paused' && <StateTag order={o} />}</span>
              </button>
            )}</Long>
            {!c.cards.length && <p className="px-1.5 py-2 text-cinza">Vazio</p>}
          </div>
        </section>
      ))}
    </div>
  )
}
