import { Download } from 'lucide-react'
import { useState } from 'react'
import { Swatch } from '@/components/bits'
import { Empty, Failed, Loading, PageHeader } from '@/components/ui'
import { useGet } from '@/lib/api'
import { amount, many, money, withUnit } from '@/lib/format'
import { useParams, useSheet } from '@/lib/nav'

type Month = { month: string; delivered: number; on_time: number; with_due: number; billed: number; received: number; profit: number }
type Data = { months: Month[]; stages: { name: string; work: number; wait: number }[]; kinds: { person: number; company: number }; materials: { id: number; name: string; unit: string; color: string; quantity: number; cost: number }[]; customers: { id: number; name: string; total: number }[] }
const label = (m: string) => new Date(`${m}T12:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
const full = (m: string) => new Date(`${m}T12:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
const sum = (list: Month[], key: Exclude<keyof Month, 'month'>) => list.reduce((s, m) => s + m[key], 0)

export function Reports() {
  const { get, set } = useParams(), sheet = useSheet()
  const count = Number(get('m')) || 6
  const { data, error, retry } = useGet<Data>(`/reports?months=${count}`)
  const [at, setAt] = useState<string | null>(null)
  const header = <PageHeader title="Relatórios"><select aria-label="Período" className="campo w-auto" value={count} onChange={e => { setAt(null); set({ m: e.target.value }) }}>{[3, 6, 12, 24].map(n => <option key={n} value={n}>Últimos {n} meses</option>)}</select><a className="botao botao-linha" href="/api/export" download><Download />Baixar em Excel</a></PageHeader>
  if (error) return <>{header}<Failed error={error} retry={retry} /></>
  if (!data) return <>{header}<Loading /></>
  const months = at ? data.months.filter(m => m.month === at) : data.months
  const delivered = sum(months, 'delivered'), due = sum(months, 'with_due'), punctual = due ? Math.round((sum(months, 'on_time') / due) * 100) : null
  const top = Math.max(1, ...data.months.flatMap(m => [m.billed, m.received]))
  const slow = data.stages.filter(s => s.wait > 0).sort((a, b) => b.wait - a.wait)[0], longest = Math.max(0.1, ...data.stages.map(s => s.wait + s.work))
  const all = data.kinds.person + data.kinds.company
  if (!sum(data.months, 'delivered') && !sum(data.months, 'received')) return <>{header}<Empty title="Ainda não há o que mostrar">Os números aparecem conforme os pedidos são entregues e pagos.</Empty></>
  return (
    <>
      {header}
      <p className="mb-3 text-cinza">{at ? <>{full(at)}. <button className="ligacao" onClick={() => setAt(null)}>Ver todo o período</button></> : `Últimos ${count} meses. Toque em um mês para ver só ele.`}</p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-linha py-5 lg:grid-cols-5 [&_dd]:num [&_dd]:text-2xl [&_dd]:font-semibold [&_dd]:tracking-tight [&_dt]:text-cinza">
        <div><dt>Entregues</dt><dd>{delivered}</dd></div><div><dt>No prazo</dt><dd>{punctual === null ? 'sem data' : `${punctual}%`}</dd></div><div><dt>Vendido</dt><dd>{money(Math.round(sum(months, 'billed')))}</dd></div><div><dt>Recebido</dt><dd>{money(Math.round(sum(months, 'received')))}</dd></div><div><dt>Lucro previsto</dt><dd>{money(Math.round(sum(months, 'profit')))}</dd></div>
      </dl>
      <section className="mt-8"><div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1"><h2 className="secao mr-auto">Vendido e recebido por mês</h2><span className="flex items-center gap-2 text-cinza"><i className="size-3 rounded-sm bg-acao" />Vendido (entregue no mês)</span><span className="flex items-center gap-2 text-cinza"><i className="size-3 rounded-sm bg-laranja" />Recebido</span></div>
        <div className="flex h-56 items-stretch gap-1 border-b border-borda sm:gap-3">{data.months.map(m => <button key={m.month} aria-pressed={at === m.month} aria-label={`${full(m.month)}: vendido ${money(m.billed)}, recebido ${money(m.received)}, ${many(m.delivered, 'entrega', 'entregas')}`} title={`${full(m.month)}\nVendido ${money(m.billed)}\nRecebido ${money(m.received)}`} onClick={() => setAt(at === m.month ? null : m.month)} className={`flex min-w-0 flex-1 items-end justify-center gap-0.5 rounded-t-md px-0.5 hover:bg-lado sm:gap-1 ${at === m.month ? 'bg-suave' : ''} ${at && at !== m.month ? 'opacity-50' : ''}`}><span className="w-full max-w-9 rounded-t bg-acao" style={{ height: `${(m.billed / top) * 92}%` }} /><span className="w-full max-w-9 rounded-t bg-laranja" style={{ height: `${(m.received / top) * 92}%` }} /></button>)}</div>
        <div className="flex gap-1 pt-1.5 text-center text-sm text-cinza sm:gap-3">{data.months.map((m, n) => <span key={m.month} className={`min-w-0 flex-1 ${count > 12 && n % 3 ? 'max-lg:invisible' : count > 6 && n % 2 ? 'max-sm:invisible' : ''}`}>{label(m.month)}</span>)}</div></section>
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-9 lg:grid-cols-2">
        <section><h2 className="secao">Onde a produção trava</h2><p className="mb-3 text-cinza">{slow ? `Os pedidos esperam mais antes de ${slow.name.toLowerCase()}: ${amount(slow.wait)} dias, em média.` : 'Aparece quando a oficina marcar as etapas.'}</p>{data.stages.map(s => <div key={s.name} className="border-t border-linha py-2.5"><div className="flex justify-between"><span className="font-semibold">{s.name}</span><span className="num text-cinza">{amount(s.wait)} dias na espera, {amount(s.work)} fazendo</span></div><div className="mt-1.5 flex h-2.5 gap-0.5"><span className="rounded-sm bg-borda" style={{ width: `${(s.wait / longest) * 100}%` }} /><span className="rounded-sm bg-acao" style={{ width: `${(s.work / longest) * 100}%` }} /></div></div>)}</section>
        <section><h2 className="secao mb-3">De onde vem o dinheiro</h2>{all > 0 && <><div className="flex h-2.5 gap-0.5"><span className="rounded-sm bg-acao" style={{ width: `${(data.kinds.person / all) * 100}%` }} /><span className="rounded-sm bg-laranja" style={{ width: `${(data.kinds.company / all) * 100}%` }} /></div><p className="mb-3 mt-2 flex flex-wrap gap-x-5 text-cinza"><span className="flex items-center gap-2"><i className="size-3 rounded-sm bg-acao" />Clientes finais, {Math.round((data.kinds.person / all) * 100)}%</span><span className="flex items-center gap-2"><i className="size-3 rounded-sm bg-laranja" />Serviço para empresas, {Math.round((data.kinds.company / all) * 100)}%</span></p></>}{data.customers.slice(0, 6).map(c => <button key={c.id} className="item hover:bg-lado" onClick={() => sheet.open('cliente', c.id)}><span className="min-w-0 flex-1 truncate">{c.name}</span><span className="num font-semibold">{money(Math.round(c.total))}</span></button>)}</section>
        <section className="lg:col-span-2"><h2 className="secao mb-2">Materiais que mais pesam no custo</h2>{data.materials.map(m => <button key={m.id} className="item hover:bg-lado" onClick={() => sheet.open('material', m.id)}><Swatch color={m.color} /><span className="min-w-0 flex-1 truncate">{m.name}</span><span className="num text-cinza">{withUnit(m.quantity, m.unit)}</span><span className="num w-24 text-right font-semibold">{money(Math.round(m.cost))}</span></button>)}</section>
      </div>
    </>
  )
}
