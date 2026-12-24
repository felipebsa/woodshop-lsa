import { ArrowDown, ArrowUp, CalendarDays, CircleDollarSign, Hash, List, Plus, SquareCheck, Trash2, Type } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Floating } from '@/components/floating'
import { Field, FormModal, notify } from '@/components/ui'
import { send } from '@/lib/api'
import type { ColumnType, OwnColumn, Workspace } from '@/lib/types'
import { allColumns, TYPES, useWorkspace } from '@/lib/workspace'

export const TYPE_ICON: Record<ColumnType, ReactNode> = { text: <Type />, number: <Hash />, money: <CircleDollarSign />, date: <CalendarDays />, choice: <List />, check: <SquareCheck /> }

/** Criar ou mudar uma coluna. O tipo não muda depois de criada, para os valores já digitados continuarem valendo. */
export function ColumnForm({ workspace, column, onClose }: { workspace: Workspace; column?: OwnColumn; onClose: () => void }) {
  const [d, setD] = useState<OwnColumn>(column ?? { key: '', name: '', type: 'text', options: [], workshop: false })
  const [options, setOptions] = useState(column?.options.join('\n') ?? '')
  const set = (c: Partial<OwnColumn>) => setD({ ...d, ...c })
  return (
    <FormModal title={column ? `Coluna ${column.name}` : 'Nova coluna'} save={column ? 'Salvar' : 'Criar coluna'} onClose={onClose} onSave={async () => {
      const list = [...new Set(options.split('\n').map(o => o.trim()).filter(Boolean))]
      const done = { ...d, options: d.type === 'choice' ? list : [], workshop: d.workshop && d.type !== 'money' }
      if (column) await send('PUT', '/workspace', { ...workspace, columns: workspace.columns.map(c => c.key === column.key ? done : c) })
      else await send('PUT', '/workspace', { ...workspace, columns: [...workspace.columns, { ...done, key: `c_${Date.now().toString(36)}` }] })
      notify(column ? 'Coluna salva' : `Coluna ${d.name} criada`)
    }}>
      <Field label="Nome"><input data-foco required maxLength={40} className="campo" value={d.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Cor do puxador" /></Field>
      {!column && <div><span className="rotulo">O que vai nela</span><div role="group" aria-label="Tipo da coluna" className="grid grid-cols-3 gap-2">{(Object.keys(TYPES) as ColumnType[]).map(t => <button key={t} type="button" aria-pressed={d.type === t} onClick={() => set({ type: t })} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-borda aria-pressed:border-acao aria-pressed:bg-suave aria-pressed:font-semibold [&_svg]:size-4.5">{TYPE_ICON[t]}{TYPES[t]}</button>)}</div></div>}
      {d.type === 'choice' && <Field label="Opções" hint="Uma em cada linha"><textarea required className="campo" value={options} onChange={e => setOptions(e.target.value)} placeholder={'Cava\nPerfil\nSem puxador'} /></Field>}
      {d.type !== 'money' && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={d.workshop} onChange={e => set({ workshop: e.target.checked })} />A oficina também vê esta informação</label>}
    </FormModal>
  )
}

/** Escolher o que aparece e em que ordem. */
export function ColumnsPanel({ anchor, onClose, onNew }: { anchor: Element; onClose: () => void; onNew: () => void }) {
  const { data, save } = useWorkspace()
  if (!data) return null
  const all = allColumns(data).filter(c => c.key !== 'title'), keys = all.map(c => c.key)
  const swap = (a: number, b: number) => { const l = [...keys]; [l[a], l[b]] = [l[b], l[a]]; save({ order: l }) }
  return (
    <Floating anchor={anchor} label="Colunas" onClose={onClose} className="w-80">
      {all.map((c, n) => <div key={c.key} className="flex items-center rounded-lg hover:bg-suave">
        <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 px-2.5"><input type="checkbox" checked={!data.hidden.includes(c.key)} onChange={e => save({ hidden: e.target.checked ? data.hidden.filter(k => k !== c.key) : [...data.hidden, c.key] })} /><span className="truncate">{c.name}</span></label>
        <button className="icone size-9" aria-label={`Subir ${c.name}`} disabled={!n} onClick={() => swap(n, n - 1)}><ArrowUp className="size-4" /></button><button className="icone size-9" aria-label={`Descer ${c.name}`} disabled={n === all.length - 1} onClick={() => swap(n, n + 1)}><ArrowDown className="size-4" /></button>
      </div>)}
      <button role="menuitem" className="mt-1 flex min-h-10 w-full items-center gap-2.5 border-t border-linha px-2.5 font-semibold hover:bg-suave" onClick={() => { onClose(); onNew() }}><Plus className="size-4.5" />Nova coluna</button>
    </Floating>
  )
}

/** Tira a coluna. Os valores ficam guardados com os pedidos, então o Desfazer traz tudo de volta. */
export const withoutColumn = (w: Workspace, key: string): Partial<Workspace> => ({ columns: w.columns.filter(c => c.key !== key), order: w.order.filter(k => k !== key), hidden: w.hidden.filter(k => k !== key) })
export const TrashIcon = Trash2
