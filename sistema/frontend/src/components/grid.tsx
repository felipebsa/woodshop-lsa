// A planilha de pedidos. Clicar em uma célula já edita; setas, Enter, Tab, Ctrl+C, Ctrl+V e Ctrl+Z funcionam como no Excel.
import { AlarmClock, ArrowDownAZ, ArrowLeft, ArrowRight, ArrowUpAZ, Check, ChevronDown, CircleCheck, Eraser, EyeOff, Pencil, Plus, Trash2, TriangleAlert, Truck, Undo2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { StateTag } from '@/components/bits'
import { PickList, type Choice } from '@/components/floating'
import { PaymentForm } from '@/components/order-sheet'
import type { Selection } from '@/components/select'
import { complain, notify } from '@/components/ui'
import { moveTo, setStatus, startStage } from '@/lib/actions'
import { send } from '@/lib/api'
import { amount, many, money, plain, readNumber, shortDay } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import type { Card, CellValue, OwnColumn, Workspace } from '@/lib/types'
import { allColumns, type Col } from '@/lib/workspace'

type Change = { id: number; title?: string; due_date?: string | null; price?: number; custom?: Record<string, CellValue> }
type Spot = { r: number; c: number }
const TYPED = ['text', 'number', 'money', 'date', 'title']
const NOT_IN_QUOTES = ['paid', 'progress']

const valueOf = (o: Card, c: Col): CellValue => c.own ? o.custom?.[c.key] ?? null : c.key === 'title' ? o.title : c.key === 'due_date' ? o.due_date : c.key === 'price' ? o.price! : null
const changeOf = (id: number, c: Col, v: CellValue): Change => c.own ? { id, custom: { [c.key]: v } } : { id, [c.key]: v }
const plainText = (c: Col, v: CellValue) => v === null || v === false ? '' : c.type === 'check' ? 'sim' : typeof v === 'number' ? String(v).replace('.', ',') : c.type === 'date' ? String(v).split('-').reverse().join('/') : String(v)

/** O que veio do Excel ou do teclado, no tipo da coluna. undefined: não serve. */
function read(c: Col, text: string): CellValue | undefined {
  const t = text.trim()
  if (!t) return c.key === 'title' || c.key === 'price' ? undefined : null
  if (c.type === 'text' || c.type === 'title') return t
  if (c.type === 'number' || c.type === 'money') return /\d/.test(t) && !(c.key === 'price' && readNumber(t) < 0) ? Math.round(readNumber(t) * 100) / 100 : undefined
  if (c.type === 'date') {
    if (/^\d{4}-\d\d-\d\d$/.test(t)) return t
    const [, d, m, y] = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(t) ?? []
    if (!d) return undefined
    const year = y ? (y.length === 2 ? `20${y}` : y) : String(new Date().getFullYear()), iso = `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    const real = new Date(`${iso}T12:00`)
    return !Number.isNaN(real.getTime()) && real.getDate() === Number(d) ? iso : undefined
  }
  if (c.type === 'choice') return c.own!.options.find(o => plain(o) === plain(t))
  if (c.type === 'check') return /^(sim|s|x|ok|1|true|verdadeiro)$/i.test(t) ? true : /^(n[aã]o|n|0|false|falso)$/i.test(t) ? null : undefined
}

/** Texto curto em cima, linha fina embaixo. */
export function Progress({ part, text, tone = 'bg-acao' }: { part: number; text: string; tone?: string }) {
  return <span className="block"><span className="num block text-sm leading-tight">{text}</span><span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-linha"><span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.round(part * 100))}%` }} /></span></span>
}
export function PaidBar({ order: o }: { order: Card }) {
  if (!o.price) return <span className="text-cinza">sem valor</span>
  const part = o.paid! / o.price
  return <Progress part={part} text={part >= 1 ? 'Pago' : o.paid ? `${Math.round(part * 100)}% pago` : 'Nada pago'} tone="bg-certo" />
}
export function StepsBar({ order: o }: { order: Card }) {
  const done = o.stages.filter(s => s.finished_at).length
  return <Progress part={done / Math.max(1, o.stages.length)} text={done === o.stages.length ? 'Tudo pronto' : `${done} de ${many(o.stages.length, 'etapa', 'etapas')}`} />
}

const HUES = ['#dbe6fb', '#fde3cc', '#d9efe2', '#f6dce4', '#e6e0f7', '#e9e6dc'], INKS = ['#23407f', '#8a4208', '#1c6b4d', '#8c2f4f', '#54408f', '#5b533c']
export function ChoiceTag({ column, value }: { column: Pick<OwnColumn, 'options'>; value: string }) {
  const n = Math.max(0, column.options.indexOf(value)) % HUES.length
  return <span className="opcao inline-block max-w-full truncate rounded-md px-2 py-0.5 text-sm font-medium" style={{ '--c': HUES[n], '--t': INKS[n] } as React.CSSProperties}>{value}</span>
}

function DueCell({ order: o }: { order: Card }) {
  if (!o.due_date) return <span className="text-cinza">sem data</span>
  const tone = o.status !== 'active' ? '' : o.risk === 'late' ? 'text-ruim font-semibold' : o.risk ? 'text-alerta font-semibold' : ''
  return <span title={o.risk === 'late' ? 'Atrasado' : o.risk === 'risk' ? 'Pode atrasar' : o.risk === 'soon' ? 'Está chegando' : undefined} className={`num flex items-center gap-1.5 [&_svg]:size-4 ${tone}`}>{shortDay(o.due_date)}{tone && (o.risk === 'risk' ? <TriangleAlert aria-label="aperta" /> : <AlarmClock aria-label={o.risk === 'late' ? 'atrasado' : 'está chegando'} />)}</span>
}

export function OrderGrid({ orders, view, workspace, stages, selection, sort, desc, onSort, sums, total, onSaveWorkspace, onNewColumn, onEditColumn, onRemoveColumn }: {
  orders: Card[]; view: string; workspace: Workspace; stages: { id: number; name: string }[]; selection: Selection; sort: string; desc: boolean; onSort: (key: string, desc: boolean) => void
  sums: { price: number; paid: number }; total: number; onSaveWorkspace: (c: Partial<Workspace>, text?: string) => void; onNewColumn: () => void; onEditColumn: (c: OwnColumn) => void; onRemoveColumn: (c: OwnColumn) => void
}) {
  const sheet = useSheet()
  const locked = view === 'archive', quotes = view === 'quote' || view === 'lost'
  const cols = allColumns(workspace).filter(c => !workspace.hidden.includes(c.key) && !(quotes && NOT_IN_QUOTES.includes(c.key)))
  const [at, setAt] = useState<Spot | null>(null), [aim, setAim] = useState<Spot | null>(null), [typing, setTyping] = useState<string | null>(null), [pick, setPick] = useState<Element | null>(null), [head, setHead] = useState<{ col: Col; el: Element } | null>(null)
  const [paying, setPaying] = useState<Card | null>(null), [waiting, setWaiting] = useState<Record<string, CellValue>>({}), [drag, setDrag] = useState('')
  const table = useRef<HTMLTableElement>(null), undos = useRef<(() => Promise<unknown>)[]>([])
  const cell = (s: Spot) => table.current?.querySelector<HTMLElement>(`[data-celula="${s.r}-${s.c}"]`)
  const focus = (s: Spot) => { setTyping(null); setAt(s); setAim({ ...s }) }
  // antes de a tela ser pintada, para nenhuma tecla de quem digita rápido se perder
  useLayoutEffect(() => { if (aim) table.current?.querySelector<HTMLElement>(`[data-celula="${aim.r}-${aim.c}"]`)?.focus() }, [aim])
  const step = (s: Spot, dr: number, dc: number) => focus({ r: Math.min(orders.length - 1, Math.max(0, s.r + dr)), c: Math.min(cols.length - 1, Math.max(0, s.c + dc)) })

  async function save(changes: Change[], text: string) {
    const shown: Record<string, CellValue> = {}
    for (const { id, custom, ...rest } of changes) for (const [k, v] of Object.entries({ ...rest, ...custom })) shown[`${id}:${k}`] = v as CellValue
    setWaiting(w => ({ ...w, ...shown }))
    try {
      const before = await send<Change[]>('POST', '/orders/cells', { changes })
      if (before.length) {
        let used = false
        const undo = async () => { if (!used) { used = true; undos.current = undos.current.filter(u => u !== undo); await send('POST', '/orders/cells', { changes: before }) } }
        undos.current.push(undo)
        notify(text, undo)
      }
    } catch (e) { complain(e) }
    setWaiting(w => Object.fromEntries(Object.entries(w).filter(([k]) => !(k in shown))))
  }
  const put = (o: Card, c: Col, v: CellValue) => { if (v !== valueOf(o, c)) save([changeOf(o.id, c, v)], `${o.title}: ${c.name.toLowerCase()} ${v === null ? 'em branco' : c.type === 'check' ? 'marcado' : show(o, c, v)}`) }
  const show = (_: Card, c: Col, v: CellValue) => c.type === 'money' ? money(v as number) : c.type === 'number' ? amount(v as number) : c.type === 'date' ? shortDay(v as string) : String(v)

  /** O que acontece ao clicar ou apertar Enter. `letter`: começou digitando por cima. */
  function enter(s: Spot, letter?: string) {
    const o = orders[s.r], c = cols[s.c]
    setAt(s)
    if (c.type === 'customer') return letter === undefined ? sheet.open('cliente', o.customer.id) : undefined
    if (c.type === 'progress' || locked) return letter === undefined ? sheet.open('pedido', o.id) : undefined
    if (c.type === 'status' || c.type === 'choice') return setPick(cell(s) ?? null)
    if (c.type === 'paid') return letter === undefined ? setPaying(o) : undefined
    if (c.type === 'check') return put(o, c, valueOf(o, c) ? null : true)
    if (c.type === 'date' && letter) return setTyping('')
    setTyping(letter ?? (c.type === 'date' ? String(valueOf(o, c) ?? '') : plainText(c, valueOf(o, c))))
  }
  function commit(text: string, then?: [number, number]) {
    if (typing === null || !at) return
    const o = orders[at.r], c = cols[at.c], v = read(c, text)
    setTyping(null)
    if (v === undefined) { if (text.trim()) notify(`“${text.trim()}” não serve em ${c.name.toLowerCase()}`) } else put(o, c, v)
    if (then) step(at, ...then)
  }
  function keys(e: KeyboardEvent) {
    if (!at || typing !== null || pick || head || !(e.target as Element).closest('[data-celula]')) return
    const c = cols[at.c], moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undos.current.at(-1)?.().then(() => notify('Desfeito'), complain); return }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (moves[e.key]) { e.preventDefault(); step(at, ...moves[e.key]) }
    else if (e.key === 'Tab') { const last = e.shiftKey ? at.c === 0 : at.c === cols.length - 1; if (!last) { e.preventDefault(); step(at, 0, e.shiftKey ? -1 : 1) } }
    else if (e.key === 'Enter') { e.preventDefault(); if (c.type === 'title') sheet.open('pedido', orders[at.r].id); else enter(at) }
    else if (e.key === 'F2') { e.preventDefault(); enter(at) }
    else if (e.key === ' ') { e.preventDefault(); if (c.type === 'check') enter(at); else selection.toggle(orders[at.r].id, false, orders.map(o => o.id)) }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !locked) { e.preventDefault(); if (c.own || c.key === 'due_date') put(orders[at.r], c, null) }
    else if (e.key.length === 1 && !locked && TYPED.includes(c.type)) { e.preventDefault(); enter(at, e.key) }
  }
  function paste(e: React.ClipboardEvent) {
    if (!at || typing !== null || locked) return
    e.preventDefault()
    const changes = new Map<number, Change>()
    let done = 0, bad = 0
    e.clipboardData.getData('text/plain').replace(/\r?\n$/, '').split(/\r?\n/).forEach((line, r) => line.split('\t').forEach((text, n) => {
      const o = orders[at.r + r], c = cols[at.c + n]
      if (!o || !c) return
      const v = c.own || ['title', 'due_date', 'price'].includes(c.key) ? read(c, text) : undefined
      if (v === undefined) { bad++; return }
      const { id: _, custom, ...rest } = changeOf(o.id, c, v), old = changes.get(o.id) ?? { id: o.id }
      changes.set(o.id, { ...old, ...rest, custom: { ...old.custom, ...custom } })
      done++
    }))
    if (done) save([...changes.values()], `${many(done, 'célula colada', 'células coladas')}${bad ? `, ${bad} não ${bad === 1 ? 'servia' : 'serviam'} na coluna` : ''}`)
    else notify('Nada do que foi copiado serve nestas colunas')
  }
  // o foco volta para a célula quando o menu ou a janela fecha
  const back = () => { setPick(null); if (at) setAim({ ...at }) }

  const statusItems = (o: Card): (Choice | false)[] => {
    if (o.status === 'quote') return [{ key: 'ok', label: 'Cliente aprovou', icon: <CircleCheck />, run: () => o.due_date ? setStatus(o, 'active') : notify('Escolha a data de entrega antes de aprovar') }, { key: 'no', label: 'O cliente não quis', icon: <X />, run: () => setStatus(o, 'lost') }]
    if (o.status === 'lost') return [{ key: 'again', label: 'Reabrir orçamento', icon: <Undo2 />, run: () => setStatus(o, 'quote') }]
    if (o.status === 'delivered') return [{ key: 'back', label: 'Voltar para a produção', icon: <Undo2 />, run: () => setStatus(o, 'active') }]
    const now = o.current?.stage_id
    return [
      o.state !== 'doing' && !!o.current && { key: 'start', label: `Começar ${o.current.name.toLowerCase()}`, icon: <Check />, run: () => startStage(o, true) },
      ...stages.map(s => ({ key: String(s.id), label: s.name, on: s.id === now, run: () => { if (s.id !== now) moveTo(o, s) } })),
      { key: 'done', label: 'Pronto', on: o.state === 'done', run: () => { if (o.state !== 'done') moveTo(o, null) } },
      { key: 'out', label: 'Entregue', icon: <Truck />, line: true, run: () => setStatus(o, 'delivered') },
      !o.started && { key: 'quote', label: 'Voltar para orçamento', icon: <Undo2 />, run: () => setStatus(o, 'quote') },
    ]
  }
  const headItems = (c: Col): (Choice | false)[] => {
    const keys = allColumns(workspace).map(x => x.key).filter(k => k !== 'title'), n = keys.indexOf(c.key)
    const swap = (d: number) => { const l = [...keys]; [l[n], l[n + d]] = [l[n + d], l[n]]; onSaveWorkspace({ order: l }) }
    const words = ['text', 'title', 'customer', 'choice'].includes(c.type)
    return [
      { key: 'up', label: words ? 'De A a Z' : c.type === 'date' ? 'Mais próxima primeiro' : 'Menor primeiro', icon: <ArrowDownAZ />, on: sort === c.key && !desc, run: () => onSort(c.key, false) },
      { key: 'down', label: words ? 'De Z a A' : c.type === 'date' ? 'Mais distante primeiro' : 'Maior primeiro', icon: <ArrowUpAZ />, on: sort === c.key && desc, run: () => onSort(c.key, true) },
      !!sort && { key: 'none', label: 'Voltar à ordem normal', icon: <Eraser />, run: () => onSort('', false) },
      n > 0 && { key: 'left', label: 'Mover para a esquerda', icon: <ArrowLeft />, line: true, run: () => swap(-1) },
      n >= 0 && n < keys.length - 1 && { key: 'right', label: 'Mover para a direita', icon: <ArrowRight />, run: () => swap(1) },
      n >= 0 && { key: 'hide', label: 'Esconder', icon: <EyeOff />, run: () => onSaveWorkspace({ hidden: [...workspace.hidden, c.key] }, `Coluna ${c.name} escondida`) },
      !!c.own && { key: 'edit', label: 'Editar coluna', icon: <Pencil />, line: true, run: () => onEditColumn(c.own!) },
      !!c.own && { key: 'drop', label: 'Excluir coluna', icon: <Trash2 />, bad: true, run: () => onRemoveColumn(c.own!) },
    ]
  }
  const dropColumn = (target: Col) => {
    const keys = allColumns(workspace).map(x => x.key).filter(k => k !== 'title'), to = keys.indexOf(target.key), from = keys.indexOf(drag)
    setDrag('')
    if (from < 0 || from === to) return
    keys.splice(from, 1); keys.splice(Math.max(0, to), 0, drag)
    onSaveWorkspace({ order: keys })
  }

  function inside(o: Card, c: Col): ReactNode {
    const key = `${o.id}:${c.key}`, v = key in waiting ? waiting[key] : valueOf(o, c)
    switch (c.type) {
      case 'title': return <button tabIndex={-1} className="max-w-full truncate text-left font-semibold hover:underline" onClick={e => { e.stopPropagation(); sheet.open('pedido', o.id) }}>{v}</button>
      case 'customer': return <span className="block truncate hover:underline">{o.customer.name}</span>
      case 'status': return <StateTag order={o} />
      case 'paid': return <PaidBar order={o} />
      case 'progress': return <StepsBar order={o} />
      case 'check': return <span role="img" aria-label={v ? 'sim' : 'não'} className={`grid size-4.5 place-items-center rounded border [&_svg]:size-3.5 ${v ? 'border-acao bg-acao text-na-acao' : 'border-campo'}`}>{v && <Check strokeWidth={3} />}</span>
    }
    if (c.key === 'due_date') return <DueCell order={{ ...o, due_date: v as string | null }} />
    if (v === null) return null
    return c.type === 'choice' ? <ChoiceTag column={c.own!} value={String(v)} /> : c.type === 'text' ? <span className="block truncate" title={String(v)}>{v}</span> : <span className="num">{show(o, c, v)}</span>
  }

  const ids = orders.map(o => o.id), all = ids.length > 0 && ids.every(id => selection.picked.has(id))
  const now = at && orders[at.r], nowCol = at && cols[at.c]
  return (
    <div className="planilha max-h-[calc(100dvh-12.5rem)] overflow-auto rounded-xl border border-linha">
      <table ref={table} role="grid" aria-label="Pedidos" aria-rowcount={total} onKeyDown={keys} onPaste={paste} onCopy={e => { if (now && nowCol && typing === null && !getSelection()?.toString()) { e.preventDefault(); e.clipboardData.setData('text/plain', nowCol.type === 'customer' ? now.customer.name : nowCol.type === 'paid' ? String(now.paid) : plainText(nowCol, valueOf(now, nowCol))) } }} className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: cols.reduce((s, c) => s + c.width, 44 + 48) }}>
        <colgroup><col style={{ width: 44 }} />{cols.map(c => <col key={c.key} style={{ width: c.width }} />)}<col style={{ width: 48 }} /></colgroup>
        <thead><tr>
          <th className="canto"><label className="grid h-10 place-items-center"><input type="checkbox" aria-label="Marcar todos" checked={all} onChange={() => selection.set(all ? [] : ids)} /></label></th>
          {cols.map(c => <th key={c.key} scope="col" aria-sort={sort === c.key ? (desc ? 'descending' : 'ascending') : undefined} className={c.type === 'title' ? 'primeira' : ''} onDragOver={e => { if (drag && c.type !== 'title') e.preventDefault() }} onDrop={() => dropColumn(c)}>
            <button draggable={c.type !== 'title'} onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.name); setDrag(c.key) }} onDragEnd={() => setDrag('')} onClick={e => setHead({ col: c, el: e.currentTarget })} className={`group flex h-10 w-full items-center gap-1 px-3 text-left font-medium hover:bg-suave ${sort === c.key ? 'text-tinta' : 'text-cinza'} ${drag === c.key ? 'opacity-40' : ''}`}><span className="truncate">{c.name}</span>{sort === c.key ? (desc ? <ArrowUpAZ className="size-4" /> : <ArrowDownAZ className="size-4" />) : <ChevronDown className="size-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />}</button></th>)}
          <th><button className="grid h-10 w-full place-items-center text-cinza hover:bg-suave hover:text-tinta" aria-label="Nova coluna" title="Nova coluna" onClick={onNewColumn}><Plus className="size-4.5" /></button></th>
        </tr></thead>
        <tbody>{orders.map((o, r) => (
          <tr key={o.id} aria-selected={selection.picked.has(o.id)}>
            <td className="canto"><label className="grid h-11 place-items-center"><input type="checkbox" aria-label={`Marcar ${o.title}`} checked={selection.picked.has(o.id)} readOnly onClick={e => selection.toggle(o.id, e.shiftKey, ids)} /></label></td>
            {cols.map((c, n) => {
              const here = at?.r === r && at.c === n, open = here && typing !== null
              return <td key={c.key} data-celula={`${r}-${n}`} role="gridcell" tabIndex={here || !at && !r && !n ? 0 : -1} className={`${c.type === 'title' ? 'primeira' : ''} ${here ? 'aqui' : ''}`} onFocus={e => { if (e.target === e.currentTarget && !here) setAt({ r, c: n }) }} onClick={() => { if (open) return; if (c.type === 'title') focus({ r, c: n }); else enter({ r, c: n }) }}>
                {open ? <CellInput col={c} start={typing} onDone={commit} onCancel={() => focus({ r, c: n })} /> : <div className="flex h-11 items-center px-3 [&>*]:min-w-0 [&>span.block]:w-full">{inside(o, c)}</div>}
              </td>
            })}
            <td />
          </tr>))}
        </tbody>
        <tfoot><tr><td className="canto" />{cols.map(c => <td key={c.key} className={c.type === 'title' ? 'primeira' : ''}><div className="num flex h-10 items-center px-3 text-cinza">{c.type === 'title' ? many(total, 'pedido', 'pedidos') : c.key === 'price' ? <strong className="font-semibold text-tinta">{money(Math.round(sums.price))}</strong> : c.type === 'paid' ? money(Math.round(sums.paid)) : ''}</div></td>)}<td /></tr></tfoot>
      </table>
      {pick && now && nowCol && <PickList anchor={pick} label={nowCol.name} onClose={back} items={nowCol.type === 'status' ? statusItems(now) : [...nowCol.own!.options.map(v => ({ key: v, label: <ChoiceTag column={nowCol.own!} value={v} />, on: valueOf(now, nowCol) === v, run: () => put(now, nowCol, v) })), valueOf(now, nowCol) !== null && { key: '', label: 'Deixar em branco', icon: <Eraser />, run: () => put(now, nowCol, null) }, { key: '+', label: 'Mudar as opções', icon: <Pencil />, line: true, run: () => onEditColumn(nowCol.own!) }]} />}
      {head && <PickList anchor={head.el} label={head.col.name} onClose={() => setHead(null)} items={headItems(head.col)} />}
      {paying && <PaymentForm id={paying.id} owes={Math.max(0, paying.price! - paying.paid!)} title={paying.title} onClose={() => { setPaying(null); back() }} />}
    </div>
  )
}

function CellInput({ col, start, onDone, onCancel }: { col: Col; start: string; onDone: (text: string, then?: [number, number]) => void; onCancel: () => void }) {
  const ref = useRef<HTMLInputElement>(null), over = useRef(false), typed = useRef(false)
  useEffect(() => {
    const i = ref.current!
    i.focus()
    if (col.type === 'date') { try { i.showPicker() } catch { /* navegador sem calendário próprio */ } } else if (start.length > 1) i.select()
  }, [col.type, start])
  const done = (then?: [number, number]) => { if (!over.current) { over.current = true; onDone(ref.current!.value, then) } }
  return <input ref={ref} type={col.type === 'date' ? 'date' : 'text'} inputMode={col.type === 'number' || col.type === 'money' ? 'decimal' : undefined} maxLength={col.type === 'title' ? 160 : 300} aria-label={col.name} defaultValue={start} className="celula num" onClick={e => e.stopPropagation()} onBlur={() => done()}
    /* dia escolhido no calendário já vale; digitando, espera o Enter */
    onChange={() => { if (col.type === 'date' && !typed.current) done([0, 0]) }}
    onKeyDown={e => {
      e.stopPropagation()
      typed.current = true
      if (e.key === 'Enter') { e.preventDefault(); done([1, 0]) }
      if (e.key === 'Tab') { e.preventDefault(); done([0, e.shiftKey ? -1 : 1]) }
      if (e.key === 'Escape') { e.preventDefault(); over.current = true; onCancel() }
    }} />
}
