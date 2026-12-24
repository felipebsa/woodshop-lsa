import { CircleCheck, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'wouter'
import { Due, reason, StateTag, Swatch, WhatsIcon } from '@/components/bits'
import { OrderForm } from '@/components/order-form'
import { Empty, Failed, Loading, PageHeader } from '@/components/ui'
import { resolveIssue } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { addDays, fillMessage, firstName, many, money, near, shortDay, since, whatsapp, withUnit } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Card, Customer, Overview, Settings } from '@/lib/types'

function Block({ title, count, href, children }: { title: string; count?: number; href?: string; children: ReactNode }) {
  return <section><div className="flex min-h-9 items-center justify-between gap-3 pb-1"><h2 className="secao">{title}{!!count && <span className="num ml-2 font-normal text-cinza">{count}</span>}</h2>{href && <Link href={href} className="ligacao text-cinza">Ver tudo</Link>}</div>{children}</section>
}
function Row({ order, detail, right }: { order: Card; detail?: ReactNode; right?: ReactNode }) {
  const sheet = useSheet()
  return <button className="item hover:bg-lado" onClick={() => sheet.open('pedido', order.id)}><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{order.title}</span><span className="block text-cinza">{detail ?? order.customer.name}</span></span><span className="shrink-0">{right ?? <Due order={order} />}</span></button>
}
const Calm = ({ children }: { children: ReactNode }) => <p className="border-t border-linha py-3 text-cinza">{children}</p>

export function Today() {
  const { data, error, retry } = useGet<Overview>('/overview')
  const settings = useGet<Settings>('/settings'), customers = useGet<Customer[]>('/customers')
  const sheet = useSheet()
  const [creating, setCreating] = useState(false)
  if (error) return <Failed error={error} retry={retry} />
  if (!data) return <><PageHeader title="Hoje" /><Loading /></>
  const { orders } = data
  const late = orders.filter(o => o.risk === 'late'), risk = orders.filter(o => o.risk === 'risk'), attention = [...late, ...risk]
  const doing = orders.filter(o => o.state === 'doing'), next = orders.filter(o => o.state === 'ready'), done = orders.filter(o => o.state === 'done')
  const week = orders.filter(o => o.due_date && o.due_date >= data.today && o.due_date <= addDays(data.today, 7)).sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  const headline = late.length ? `${many(late.length, 'pedido atrasado', 'pedidos atrasados')}${risk.length ? ` e ${risk.length} em risco` : ''}` : risk.length ? `${many(risk.length, 'pedido pode atrasar', 'pedidos podem atrasar')}` : orders.length ? 'Tudo dentro do prazo' : 'Nenhum pedido na oficina'
  const chase = (o: Card) => { const c = customers.data?.find(c => c.id === o.customer.id), p = settings.data?.preferences; return c && p ? whatsapp(c.phone, fillMessage(p.message_quote, { cliente: firstName(c), pedido: o.title, valor: money(o.price!), entrega: o.due_date ? shortDay(o.due_date) : 'a combinar' })) : null }
  return (
    <>
      <PageHeader title={headline}><button className="botao botao-acao" onClick={() => setCreating(true)}><Plus />Novo pedido</button></PageHeader>
      {!orders.length && !data.quiet_quotes.length && <Empty title="Comece pelo primeiro pedido">Cadastre o que está na oficina agora. A fila, as compras e os avisos saem dele.</Empty>}
      <div className="grid items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          {data.issues.length > 0 && <section className="rounded-xl bg-alerta-suave px-4 pb-1 pt-3"><h2 className="secao pb-2 text-alerta">Avisos da oficina</h2>{data.issues.slice(0, 6).map(i => (
            <div key={i.id} className="flex items-start gap-3 border-t border-alerta/20 py-2.5"><button className="min-w-0 flex-1 text-left" onClick={() => i.order ? sheet.open('pedido', i.order.id) : i.material && sheet.open('material', i.material.id)}><span className="block break-words font-semibold">{i.text}</span><span className="block text-cinza">{i.user}, {since(i.created_at)}{i.order && `, ${i.order.title}`}{i.blocks && '. Pedido parado'}</span></button><button className="botao botao-linha" onClick={() => resolveIssue(i.id)}>Resolver</button></div>
          ))}</section>}
          <Block title="Precisa de você" count={attention.length} href={attention.length > 6 ? '/pedidos?f=late' : undefined}>
            {attention.slice(0, 6).map(o => <Row key={o.id} order={o} detail={<>{o.customer.name}. {o.risk === 'risk' && o.forecast && o.state !== 'waiting' ? `Do jeito que a fila está, só fica pronto por volta de ${shortDay(o.forecast)}.` : reason(o)}</>} />)}
            {!attention.length && <Calm><CircleCheck className="mr-2 inline size-4.5 align-[-.2em] text-certo" />Nenhum pedido atrasado ou perto de atrasar.</Calm>}
          </Block>
          <Block title="Na bancada agora" count={doing.length} href="/producao">
            {doing.slice(0, 6).map(o => <Row key={o.id} order={o} detail={`${o.customer.name}. ${o.current?.user ?? 'Alguém'} começou ${since(o.current!.started_at!)}.`} right={<StateTag order={o} />} />)}
            {!doing.length && <Calm>Ninguém marcou uma etapa em andamento.</Calm>}
          </Block>
          <Block title="Próximos da fila" count={next.length} href="/producao?v=fila">
            {next.slice(0, 5).map(o => <Row key={o.id} order={o} detail={`${o.customer.name}. Material completo para ${o.current?.name.toLowerCase()}.`} />)}
            {!next.length && <Calm>Nenhum pedido com material completo esperando.</Calm>}
          </Block>
        </div>
        <div className="min-w-0 space-y-8">
          <Block title="Comprar" count={data.to_buy.length} href="/compras">
            {data.to_buy.slice(0, 5).map(m => <button key={m.id} className="item hover:bg-lado" onClick={() => sheet.open('material', m.id)}><Swatch color={m.color} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.name}</span><span className="block text-cinza">{withUnit(m.quantity, m.unit)} para {many(m.orders, 'pedido', 'pedidos')}</span></span><span className={`num ${m.buy_by && m.buy_by <= data.today ? 'selo bg-ruim-suave text-ruim' : ''}`}>{m.buy_by ? (m.buy_by <= data.today ? 'comprar hoje' : `até ${near(m.buy_by)}`) : 'sem pressa'}</span></button>)}
            {!data.to_buy.length && <Calm>Nenhum pedido esperando compra.</Calm>}
          </Block>
          <Block title="Entregas dos próximos 7 dias" count={week.length} href="/producao?v=calendario">
            {week.slice(0, 6).map(o => <Row key={o.id} order={o} right={<span className="num font-semibold">{near(o.due_date!)}</span>} />)}
            {!week.length && <Calm>Nada marcado para esta semana.</Calm>}
          </Block>
          {done.length > 0 && <Block title="Prontos para retirar" count={done.length}>{done.slice(0, 5).map(o => <Row key={o.id} order={o} />)}</Block>}
          {data.quiet_quotes.length > 0 && <Block title="Orçamentos sem resposta" count={data.quiet_quotes.length} href="/pedidos?v=quote">{data.quiet_quotes.slice(0, 4).map(o => <div key={o.id} className="flex items-center gap-1"><Row order={o} detail={`${o.customer.name}, ${since(o.created_at)}`} right={<span className="num">{money(o.price!)}</span>} />{chase(o) && <a className="icone" aria-label={`Perguntar no WhatsApp sobre ${o.title}`} title="Perguntar no WhatsApp" target="_blank" rel="noopener" href={chase(o)!}><WhatsIcon /></a>}</div>)}</Block>}
          <Block title="A receber"><p className="titulo num border-t border-linha pt-3">{money(data.to_receive)}</p>{data.owing.slice(0, 4).map(o => <Row key={o.id} order={o} detail={`${o.customer.name}, já entregue`} right={<span className="num font-semibold">{money(o.price! - o.paid!)}</span>} />)}{!data.owing.length && <p className="mt-1 text-cinza">Tudo de pedidos ainda em produção.</p>}</Block>
        </div>
      </div>
      {creating && <OrderForm onClose={() => setCreating(false)} onSaved={id => { setCreating(false); sheet.open('pedido', id) }} />}
    </>
  )
}
