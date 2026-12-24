// Marcar vários e arquivar, excluir ou mudar todos de uma vez. Igual em pedidos, clientes e materiais.
import { Archive, ListChecks, Trash2, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { put } from '@/lib/actions'

export function useSelection() {
  const [on, setOn] = useState(false), [picked, setPicked] = useState<Set<number>>(new Set())
  const last = useRef(0)
  return {
    on: on || picked.size > 0, picked, ids: [...picked],
    start: () => setOn(true),
    clear: () => { setOn(false); setPicked(new Set()) },
    set: (ids: number[]) => setPicked(new Set(ids)),
    /** Com Shift, marca tudo entre o último e este. */
    toggle(id: number, range: boolean, all: number[]) {
      const next = new Set(picked)
      if (range && all.includes(last.current)) { const [a, b] = [all.indexOf(last.current), all.indexOf(id)].sort((x, y) => x - y); all.slice(a, b + 1).forEach(i => next.add(i)) }
      else if (next.has(id)) next.delete(id); else next.add(id)
      last.current = id
      setPicked(next)
    },
  }
}
export type Selection = ReturnType<typeof useSelection>

export const SelectButton = ({ selection }: { selection: Selection }) => <button className="botao botao-linha" onClick={selection.start}><ListChecks />Selecionar vários</button>

export function Tick({ id, name, selection, all }: { id: number; name: string; selection: Selection; all: number[] }) {
  return <label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Marcar ${name}`} checked={selection.picked.has(id)} onClick={e => selection.toggle(id, e.shiftKey, all)} readOnly /></label>
}

/** Fica no lugar da barra da lista no computador e embaixo, perto do dedão, no celular. */
export function BulkBar({ selection, all, type, one, more, before, archived, children }: { selection: Selection; all: number[]; type: 'order' | 'customer' | 'material'; one: string; more: string; before?: (where: 'archive' | 'trash') => Promise<boolean>; archived?: boolean; children?: ReactNode }) {
  const n = selection.ids.length, everything = n > 0 && all.every(id => selection.picked.has(id))
  const shelve = async (where: 'archive' | 'trash') => {
    if (before && !(await before(where))) return
    if (await put(where, selection.ids.map(id => ({ type, id })), `${n} ${n === 1 ? one : more}`)) selection.clear()
  }
  return (
    <div role="toolbar" aria-label="Ações para os marcados" className="flex min-h-10 items-center gap-1 rounded-xl border border-borda bg-cartao px-2 max-md:fixed max-md:py-1 max-md:inset-x-3 max-md:bottom-19 max-md:z-10 max-md:flex-wrap max-md:shadow-xl">
      <label className="flex min-h-10 items-center gap-2.5 whitespace-nowrap px-2"><input type="checkbox" checked={everything} onChange={() => selection.set(everything ? [] : all)} />{n ? <strong className="num font-semibold">{n} {n === 1 ? 'marcado' : 'marcados'}</strong> : 'Marcar todos'}</label>
      <span className="flex flex-wrap gap-1 max-md:order-last md:ml-2">
        {children}
        {!archived && <button className="botao botao-leve" disabled={!n} onClick={() => shelve('archive')}><Archive />Arquivar</button>}
        <button className="botao botao-leve text-ruim" disabled={!n} onClick={() => shelve('trash')}><Trash2 />Excluir</button>
      </span>
      <button className="botao botao-leve ml-auto" onClick={selection.clear}><X />Cancelar</button>
    </div>
  )
}
