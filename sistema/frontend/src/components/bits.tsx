// Pedaços de pedido que aparecem em várias telas.
import { AlarmClock, CircleCheck, Hammer, MessageCircle, PackageX, Pause, Pin, TriangleAlert } from 'lucide-react'
import { daysUntil, many, near, shortDay, since, withUnit } from '@/lib/format'
import type { Card, StageStep } from '@/lib/types'

export const Swatch = ({ color }: { color: string }) => <span aria-hidden className="amostra" style={{ background: color }} />
export const Swatches = ({ colors }: { colors: string[] }) => colors.length ? <span aria-hidden className="flex -space-x-1.5">{colors.map((c, n) => <span key={n} className="amostra" style={{ background: c }} />)}</span> : null

/** O caminho do pedido: cada trecho é uma etapa. Cheio terminou, laranja está na bancada, vazio ainda vem. */
export function Strip({ stages, names }: { stages: StageStep[]; names?: boolean }) {
  const text = stages.map(s => `${s.name}: ${s.finished_at ? 'pronto' : s.started_at ? 'em andamento' : 'falta'}`).join(', ')
  return (
    <span role="img" aria-label={text} title={text} className="flex w-full gap-1">
      {stages.map(s => (
        <span key={s.id} className="min-w-0 flex-1">
          <span className={`block h-1.5 rounded-full ${s.finished_at ? 'bg-acao' : s.started_at ? 'bg-laranja' : 'bg-borda'}`} />
          {names && <span className={`mt-1 block truncate text-sm ${s.started_at && !s.finished_at ? 'font-semibold text-agora' : 'text-cinza'}`}>{s.name}</span>}
        </span>
      ))}
    </span>
  )
}

export function Due({ order }: { order: Card }) {
  if (order.status === 'delivered') return <span className="num text-cinza">{order.delivered_at ? `entregue ${near(order.delivered_at)}` : 'entregue'}</span>
  if (!order.due_date) return <span className="text-cinza">sem data</span>
  if (order.status !== 'active') return <span className="num">{near(order.due_date)}</span>
  const late = -daysUntil(order.due_date)
  if (order.risk === 'late') return <span className="selo bg-ruim-suave text-ruim"><AlarmClock />{many(late, 'dia', 'dias')} de atraso</span>
  if (order.risk === 'risk') return <span className="selo bg-alerta-suave text-alerta"><TriangleAlert />{daysUntil(order.due_date) < 2 ? near(order.due_date) : shortDay(order.due_date)}, aperta</span>
  if (order.risk === 'soon') return <span className="selo bg-alerta-suave text-alerta"><AlarmClock />{near(order.due_date)}</span>
  return <span className="num">{near(order.due_date)}</span>
}

/** Em que pé está, em uma etiqueta com símbolo e palavra. */
export function StateTag({ order }: { order: Card }) {
  if (order.status === 'quote') return <span className="selo">Orçamento</span>
  if (order.status === 'lost') return <span className="selo">Recusado</span>
  if (order.status === 'delivered') return <span className="selo bg-certo-suave text-certo"><CircleCheck />Entregue</span>
  if (order.state === 'paused') return <span className="selo bg-ruim-suave text-ruim"><Pause />Parado</span>
  if (order.state === 'waiting') return <span className="selo bg-alerta-suave text-alerta"><PackageX />{order.customer_material && !order.customer_material_arrived ? 'Espera o cliente' : 'Falta material'}</span>
  if (order.state === 'done') return <span className="selo bg-certo-suave text-certo"><CircleCheck />Pronto</span>
  if (order.state === 'doing') return <span className="selo text-agora"><Hammer />{order.current?.name}</span>
  return <span className="selo bg-certo-suave text-certo"><CircleCheck />{order.started ? `Vai para ${order.current?.name.toLowerCase()}` : 'Pode começar'}</span>
}

/** A explicação em uma frase: por que o pedido está neste lugar. */
export function reason(o: Card): string {
  if (o.state === 'paused') return o.issues.find(i => i.blocks)?.text ?? 'Parado por um aviso da oficina.'
  if (o.state === 'waiting') {
    if (o.customer_material && !o.customer_material_arrived) return 'O material do cliente ainda não chegou.'
    const unbought = o.missing.filter(m => m.to_buy)
    if (unbought.length) return `Falta comprar ${unbought.map(m => `${withUnit(m.to_buy, m.unit)} de ${m.name}`).join(' e ')}.`
    const dates = o.missing.map(m => m.arrives_on).filter(Boolean).sort()
    return dates.length ? `${o.missing.map(m => m.name).join(' e ')}: chega ${near(dates.at(-1)!)}.` : `${o.missing.map(m => m.name).join(' e ')}: comprado, sem data para chegar.`
  }
  if (o.state === 'doing') return `${o.current?.user ?? 'Alguém'} está em ${o.current?.name.toLowerCase()}, ${since(o.current!.started_at!)}.`
  if (o.state === 'done') return 'Todas as etapas terminaram. Falta o cliente retirar.'
  return o.forecast ? `Material completo. Fica pronto por volta de ${shortDay(o.forecast)}.` : 'Material completo.'
}

export const Pinned = ({ order }: { order: Card }) => order.pinned && order.status === 'active' ? <span title="Passou na frente"><Pin aria-label="Passou na frente" className="size-4 shrink-0 text-agora" /></span> : null
export const WhatsIcon = MessageCircle
