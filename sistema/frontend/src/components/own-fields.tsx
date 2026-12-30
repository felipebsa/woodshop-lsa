import { useEffect, useRef, useState } from 'react'
import { Field, NumberInput } from '@/components/ui'
import { attempt } from '@/lib/actions'
import { send } from '@/lib/api'
import { amount, longDay } from '@/lib/format'
import type { CellValue, OrderSheet, OwnColumn } from '@/lib/types'

/** As colunas da gestão dentro da ficha do pedido. É assim que se preenche pelo celular. */
export function OwnFields({ order, columns }: { order: OrderSheet; columns: OwnColumn[] }) {
  return <div className="grid gap-4 sm:grid-cols-2">{columns.map(c => <OwnField key={c.key} id={order.id} column={c} value={order.custom?.[c.key] ?? null} />)}</div>
}

function OwnField({ id, column: c, value }: { id: number; column: OwnColumn; value: CellValue }) {
  const [draft, setDraft] = useState<CellValue>(value), sent = useRef<CellValue>(value)
  const save = (v: CellValue) => { if (v !== sent.current) attempt(() => send('POST', '/orders/cells', { changes: [{ id, custom: { [c.key]: (sent.current = v) } }] })) }
  const leaving = useRef(() => {})
  useEffect(() => { leaving.current = () => { if (c.type !== 'check' && c.type !== 'choice') save(typeof draft === 'string' ? draft.trim() || null : draft || null) } })
  useEffect(() => () => leaving.current(), [])  // fechou a ficha com Esc, ainda dentro do campo
  if (c.type === 'check') return <label className="flex min-h-11 items-center gap-3 self-end"><input type="checkbox" checked={!!value} onChange={e => save(e.target.checked || null)} />{c.name}</label>
  if (c.type === 'choice') return <Field label={c.name}><select className="campo" value={String(value ?? '')} onChange={e => save(e.target.value || null)}><option value="" />{[...new Set([...c.options, ...(value ? [String(value)] : [])])].map(o => <option key={o}>{o}</option>)}</select></Field>
  if (c.type === 'number' || c.type === 'money') return <div onBlur={() => save(draft || null)}><Field label={c.name}><NumberInput prefix={c.type === 'money' ? 'R$' : undefined} value={Number(draft ?? 0)} onChange={setDraft} /></Field></div>
  return <Field label={c.name}><input type={c.type} maxLength={300} className="campo" value={String(draft ?? '')} onChange={e => setDraft(e.target.value)} onBlur={() => save(String(draft ?? '').trim() || null)} /></Field>
}

/** O que a gestão liberou para a oficina ver. */
export function SharedFields({ order }: { order: OrderSheet }) {
  const filled = order.fields.filter(f => f.value !== null && f.value !== undefined)
  if (!filled.length) return null
  return <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 [&_dt]:text-cinza">{filled.map(f => <div key={f.key} className="min-w-0"><dt>{f.name}</dt><dd className="break-words font-semibold">{f.type === 'check' ? 'Sim' : f.type === 'date' ? longDay(String(f.value)) : typeof f.value === 'number' ? amount(f.value) : f.value}</dd></div>)}</dl>
}
