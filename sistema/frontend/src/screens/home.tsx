import { AlarmClock, ArrowDown, ArrowUp, ChevronRight, MessageSquareWarning, Plus, ShoppingCart, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { Due, reason, WhatsIcon } from '@/components/bits'
import { MemoLine } from '@/components/memos'
import { OrderForm } from '@/components/order-form'
import { Empty, Failed, Loading, Modal, PageHeader } from '@/components/ui'
import { resolveIssue } from '@/lib/actions'
import { useGet } from '@/lib/api'
import { addDays, daysUntil, fillMessage, firstName, many, money, near, shortDay, since, whatsapp, withUnit } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { BlockId, Card, Customer, NumberId, Overview, Settings, Workspace } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'
import { MemoAbout, type MemoRow } from './notes'

const NUMBERS: Record<NumberId, string> = { late: 'Atrasados', active: 'Em produção', waiting: 'Falta material', ready: 'Podem começar', week: 'Entregas em 7 dias', quotes: 'Orçamentos abertos', to_receive: 'A receber', issues: 'Avisos da oficina' }
const BLOCKS: Record<BlockId, [string, string]> = {
  urgent: ['Precisa de você', 'Atrasados, apertados, avisos da oficina e compras de hoje'], week: ['Próximas entregas', 'O que sai nos próximos 7 dias'], doing: ['Na bancada agora', 'Quem está fazendo o quê'], next: ['Próximos da fila', 'Com material completo, esperando alguém começar'],
  buy: ['Comprar', 'Material que está segurando pedidos'], quotes: ['Orçamentos sem resposta', 'Parados há mais de 3 dias'], owing: ['Entregues e não pagos', 'Quem já recebeu o móvel e ainda deve'], done: ['Prontos para retirar', 'Todas as etapas terminadas'], memos: ['Recados na oficina', 'O que você escreveu e quem já leu'],
}

function Row({ title, detail, right, icon, tone = '', onClick }: { title: ReactNode; detail?: ReactNode; right?: ReactNode; icon?: ReactNode; tone?: string; onClick: () => void }) {
  return <button className="linha group" onClick={onClick}>{icon && <span className={`grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4.5 ${tone}`}>{icon}</span>}<span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}</span>{detail && <span className="block text-cinza max-md:line-clamp-2 md:truncate">{detail}</span>}</span><span className="shrink-0">{right}</span><ChevronRight aria-hidden className="size-4 shrink-0 text-campo max-sm:hidden" /></button>
}

export function Home() {
  const { data, error, retry } = useGet<Overview>('/overview'), { data: workspace, save } = useWorkspace()
  const shown = workspace?.home.blocks ?? []
  const settings = useGet<Settings>(shown.includes('quotes') ? '/settings' : null), customers = useGet<Customer[]>(shown.includes('quotes') ? '/customers' : null), memos = useGet<MemoRow[]>(shown.includes('memos') ? '/memos' : null)
  const sheet = useSheet(), [, navigate] = useLocation()
  const [creating, setCreating] = useState(false), [arranging, setArranging] = useState(false)
  if (error) return <Failed error={error} retry={retry} />
  if (!data || !workspace) return <><PageHeader title="Início" /><Loading /></>
  const { orders, today } = data
  const open = (o: Card) => () => sheet.open('pedido', o.id)
  const late = orders.filter(o => o.risk === 'late'), week = orders.filter(o => o.due_date && o.due_date >= today && o.due_date <= addDays(today, 7)).sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  const numbers: Record<NumberId, [number | string, string]> = {
    late: [late.length, '/pedidos?f=late'], active: [orders.length, '/pedidos'], waiting: [orders.filter(o => o.state === 'waiting').length, '/pedidos?f=waiting'], ready: [orders.filter(o => o.state === 'ready').length, '/pedidos?f=ready'],
    week: [week.length, '/calendario'], quotes: [data.quotes, '/pedidos?v=quote'], to_receive: [money(Math.round(data.to_receive)), '/pedidos?f=unpaid'], issues: [data.issues.length, '/recados'],
  }

  // cada pedido aparece uma vez só: no primeiro bloco em que se encaixa
  const used = new Set<number>()
  const fresh = (list: Card[]) => { const left = list.filter(o => !used.has(o.id)); left.forEach(o => used.add(o.id)); return left }
  const chase = (o: Card) => { const c = customers.data?.find(c => c.id === o.customer.id), p = settings.data?.preferences; return c && p ? whatsapp(c.phone, fillMessage(p.message_quote, { cliente: firstName(c), pedido: o.title, valor: money(o.price!), entrega: o.due_date ? shortDay(o.due_date) : 'a combinar' })) : null }

  function block(id: BlockId): { rows: ReactNode[]; empty: string; all?: string; above?: number } {
    const list = (source: Card[], row: (o: Card) => ReactNode, empty: string, all?: string) => { const left = fresh(source); return { rows: left.map(row), above: source.length - left.length, empty, all } }
    switch (id) {
      case 'urgent': {
        const loose = data!.issues.filter(i => !i.order || !orders.some(o => o.id === i.order!.id)), buy = data!.to_buy.filter(m => m.buy_by && m.buy_by <= today)
        const main = fresh(orders.filter(o => o.risk === 'late' || o.risk === 'risk' || o.issues.length))
        const weight = (o: Card) => (o.state === 'paused' ? 0 : o.risk === 'late' ? 1 : o.issues.length ? 2 : 3)
        return { empty: 'Nada urgente. Nenhum pedido atrasado, nenhum aviso.', all: undefined, rows: [
          ...main.sort((a, b) => weight(a) - weight(b)).map(o => {
            const warned = o.issues[0], isLate = o.risk === 'late'
            return <Row key={o.id} onClick={open(o)} icon={warned ? <MessageSquareWarning /> : isLate ? <AlarmClock /> : <TriangleAlert />} tone={isLate || o.state === 'paused' ? 'bg-ruim-suave text-ruim' : 'bg-alerta-suave text-alerta'} title={o.title}
              detail={warned ? `A oficina avisou: ${warned.text}` : o.risk === 'risk' && o.forecast && o.state !== 'waiting' ? `${o.customer.name}. Pela fila, só fica pronto por volta de ${shortDay(o.forecast)}.` : `${o.customer.name}. ${reason(o)}`}
              right={isLate ? <span className="num font-semibold text-ruim">{many(-daysUntil(o.due_date!), 'dia', 'dias')} de atraso</span> : <span className="num">{o.due_date && near(o.due_date)}</span>} />
          }),
          ...(buy.length ? [<Row key="buy" onClick={() => navigate('/compras')} icon={<ShoppingCart />} tone="bg-alerta-suave text-alerta" title={`Comprar ${many(buy.length, 'material', 'materiais')} hoje`} detail={buy.map(m => m.name).join(', ')} />] : []),
          ...loose.map(i => <div key={`i${i.id}`} className="flex items-center"><Row onClick={() => i.material ? sheet.open('material', i.material.id) : i.order ? sheet.open('pedido', i.order.id) : navigate('/recados')} icon={<MessageSquareWarning />} tone="bg-alerta-suave text-alerta" title={i.text} detail={`${i.user}, ${since(i.created_at)}`} /><button className="botao botao-leve" onClick={() => resolveIssue(i.id)}>Resolvido</button></div>),
        ] }
      }
      case 'week': return list(week, o => <Row key={o.id} onClick={open(o)} title={o.title} detail={o.customer.name} right={<span className="num">{near(o.due_date!)}</span>} />, 'Nenhuma entrega nos próximos 7 dias.', '/calendario')
      case 'doing': return list(orders.filter(o => o.state === 'doing'), o => <Row key={o.id} onClick={open(o)} title={o.title} detail={`${o.current?.user ?? 'Alguém'}, ${o.current!.name.toLowerCase()} ${since(o.current!.started_at!)}`} />, 'Ninguém marcou uma etapa em andamento.', '/producao')
      case 'next': return list(orders.filter(o => o.state === 'ready'), o => <Row key={o.id} onClick={open(o)} title={o.title} detail={`${o.customer.name}. Pode começar ${o.current?.name.toLowerCase()}`} right={<Due order={o} />} />, 'Nenhum pedido com material completo esperando.', '/pedidos?f=ready')
      case 'done': return list(orders.filter(o => o.state === 'done'), o => <Row key={o.id} onClick={open(o)} title={o.title} detail={o.customer.name} right={<Due order={o} />} />, 'Nenhum pedido esperando o cliente retirar.', '/pedidos?f=done')
      case 'owing': return list(data!.owing, o => <Row key={o.id} onClick={open(o)} title={o.title} detail={`${o.customer.name}, entregue ${near(o.delivered_at!)}`} right={<span className="num font-semibold">{money(o.price! - o.paid!)}</span>} />, 'Tudo que foi entregue já está pago.')
      case 'quotes': return list(data!.quiet_quotes, o => <div key={o.id} className="flex items-center"><Row onClick={open(o)} title={o.title} detail={`${o.customer.name}, ${since(o.created_at)}`} right={<span className="num">{money(o.price!)}</span>} />{chase(o) && <a className="icone" aria-label={`Perguntar no WhatsApp sobre ${o.title}`} title="Perguntar no WhatsApp" target="_blank" rel="noopener" href={chase(o)!}><WhatsIcon /></a>}</div>, 'Nenhum orçamento parado.', '/pedidos?v=quote')
      case 'buy': return { rows: data!.to_buy.map(m => <Row key={m.id} onClick={() => sheet.open('material', m.id)} title={m.name} detail={`${withUnit(m.quantity, m.unit)} para ${many(m.orders, 'pedido', 'pedidos')}`} right={m.buy_by && <span className={`num ${m.buy_by <= today ? 'font-semibold text-alerta' : ''}`}>{m.buy_by <= today ? 'hoje' : `até ${near(m.buy_by)}`}</span>} />), empty: 'Nenhum pedido esperando compra.', all: '/compras' }
      case 'memos': return { rows: (memos.data ?? []).map(m => <MemoLine key={m.id} memo={m} about={<MemoAbout memo={m} />} />), empty: 'Nenhum recado na oficina.', all: '/recados' }
    }
  }
  const { home } = workspace
  return (
    <>
      <PageHeader title="Início"><button className="botao botao-linha" aria-label="Personalizar o início" onClick={() => setArranging(true)}><SlidersHorizontal /><span className="max-sm:hidden">Personalizar</span></button><button className="botao botao-acao" onClick={() => setCreating(true)}><Plus />Novo pedido</button></PageHeader>
      {!orders.length && !data.quotes && <Empty title="Comece pelo primeiro pedido">Cadastre o que está na oficina agora. O resto do sistema se monta a partir dele.</Empty>}
      {home.numbers.length > 0 && <div className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-linha bg-linha md:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">{home.numbers.map(n => <Link key={n} href={numbers[n][1]} className="bg-cartao px-4 py-3.5 last:odd:max-md:col-span-2 hover:bg-lado"><span className="block text-cinza">{NUMBERS[n]}</span><span className={`num mt-0.5 block font-display text-2xl font-semibold ${n === 'late' && numbers.late[0] ? 'text-ruim' : ''}`}>{numbers[n][0]}</span></Link>)}</div>}
      {/* em duas colunas, a leitura continua na ordem que ela escolheu */}
      <div className="gap-x-12 xl:columns-2">{home.blocks.map(id => { const b = block(id); return (
        <section key={id} className="mb-9 break-inside-avoid"><div className="flex min-h-9 items-center justify-between gap-3 pb-1"><h2 className="secao">{BLOCKS[id][0]}</h2>{b.all && <Link href={b.all} className="ligacao text-cinza">Ver tudo</Link>}</div>
          <div className="border-t border-linha [&>*+*]:border-t [&>*+*]:border-linha">{b.rows.slice(0, 6)}{!b.rows.length && !b.above && <p className="py-3 text-cinza">{b.empty}</p>}{!!b.above && <p className="py-2.5 text-cinza">{b.rows.length ? `Mais ${b.above}` : many(b.above, 'pedido', 'pedidos')} já {b.above === 1 ? 'aparece' : 'aparecem'} acima.</p>}{b.rows.length > 6 && <Rest>{b.rows.slice(6)}</Rest>}</div></section>) })}</div>
      {!home.blocks.length && !home.numbers.length && <Empty title="O início está vazio"><button className="botao botao-linha" onClick={() => setArranging(true)}>Escolher o que mostrar</button></Empty>}
      {arranging && <Arrange home={home} onChange={h => save({ home: h })} onClose={() => setArranging(false)} />}
      {creating && <OrderForm onClose={() => setCreating(false)} onSaved={id => { setCreating(false); sheet.open('pedido', id) }} />}
    </>
  )
}
function Rest({ children }: { children: ReactNode[] }) {
  const [open, setOpen] = useState(false)
  return open ? <>{children}</> : <button className="min-h-11 w-full text-left text-cinza hover:text-tinta" onClick={() => setOpen(true)}>Mostrar mais {children.length}</button>
}

/** Escolher os números e os blocos do início. Salva na hora, com a tela mudando atrás. */
function Arrange({ home, onChange, onClose }: { home: Workspace['home']; onChange: (h: Workspace['home']) => void; onClose: () => void }) {
  const flip = <T,>(list: T[], id: T) => list.includes(id) ? list.filter(x => x !== id) : [...list, id]
  const swap = (a: number, b: number) => { const l = [...home.blocks]; [l[a], l[b]] = [l[b], l[a]]; onChange({ ...home, blocks: l }) }
  const all = [...home.blocks, ...(Object.keys(BLOCKS) as BlockId[]).filter(b => !home.blocks.includes(b))]
  return (
    <Modal side title="Personalizar o início" onClose={onClose}>
      <div className="p-5">
        <h3 className="secao mb-1">Números do topo</h3>
        <div className="grid sm:grid-cols-2">{(Object.keys(NUMBERS) as NumberId[]).map(n => <label key={n} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={home.numbers.includes(n)} onChange={() => onChange({ ...home, numbers: flip(home.numbers, n) })} />{NUMBERS[n]}</label>)}</div>
        <h3 className="secao mb-1 mt-6">Listas</h3>
        <p className="mb-2 text-cinza">Um pedido aparece uma vez só, na primeira lista em que se encaixa.</p>
        <ul>{all.map(id => { const n = home.blocks.indexOf(id); return <li key={id} className="flex items-center border-t border-linha"><label className="flex min-h-15 flex-1 items-center gap-3"><input type="checkbox" checked={n >= 0} onChange={() => onChange({ ...home, blocks: flip(home.blocks, id) })} /><span><span className="block font-medium">{BLOCKS[id][0]}</span><span className="block text-cinza">{BLOCKS[id][1]}</span></span></label>{n >= 0 && <><button className="icone" aria-label={`Subir ${BLOCKS[id][0]}`} disabled={!n} onClick={() => swap(n, n - 1)}><ArrowUp /></button><button className="icone" aria-label={`Descer ${BLOCKS[id][0]}`} disabled={n === home.blocks.length - 1} onClick={() => swap(n, n + 1)}><ArrowDown /></button></>}</li> })}</ul>
      </div>
    </Modal>
  )
}
