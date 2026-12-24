// O que a gestão montou do jeito dela: colunas da planilha e blocos do início. Vale para todos os aparelhos da gestão.
import { useSyncExternalStore } from 'react'
import { notify } from '@/components/ui'
import { attempt } from './actions'
import { send, useGet } from './api'
import type { ColumnType, OwnColumn, Workspace } from './types'

export type Col = { key: string; name: string; type: ColumnType | 'title' | 'customer' | 'status' | 'paid' | 'progress'; width: number; own?: OwnColumn }

const BASE: Col[] = [
  { key: 'title', name: 'Pedido', type: 'title', width: 235 }, { key: 'customer', name: 'Cliente', type: 'customer', width: 160 }, { key: 'status', name: 'Situação', type: 'status', width: 178 },
  { key: 'due_date', name: 'Entrega', type: 'date', width: 112 }, { key: 'price', name: 'Valor', type: 'money', width: 112 }, { key: 'paid', name: 'Pago', type: 'paid', width: 112 }, { key: 'progress', name: 'Produção', type: 'progress', width: 116 },
]
const WIDTH: Record<ColumnType, number> = { text: 190, number: 110, money: 120, date: 125, choice: 145, check: 110 }

/** Todas as colunas, na ordem escolhida. O nome do pedido é sempre a primeira. */
export function allColumns(w: Workspace): Col[] {
  const all = [...BASE, ...w.columns.map(c => ({ key: c.key, name: c.name, type: c.type, width: Math.max(WIDTH[c.type], c.name.length * 8 + 48), own: c }))]
  const place = (c: Col) => { const n = w.order.indexOf(c.key); return c.key === 'title' ? -1 : n < 0 ? 1000 + all.indexOf(c) : n }
  return [...all].sort((a, b) => place(a) - place(b))
}

// o que já foi mudado aqui e ainda está a caminho: a tela responde na hora e dois cliques rápidos não se atropelam
let draft: Workspace | null = null, line: Promise<unknown> = Promise.resolve(), waiting = 0
const watchers = new Set<() => void>()
const setDraft = (w: Workspace | null) => { draft = w; watchers.forEach(f => f()) }
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }

export function useWorkspace(on = true) {
  const { data } = useGet<Workspace>(on ? '/workspace' : null), mine = useSyncExternalStore(watch, () => draft)
  const now = data && (mine ?? data)
  const save = (change: Partial<Workspace>, text?: string) => {
    const before = draft ?? data!, next = { ...before, ...change }
    setDraft(next); waiting++
    line = line.then(() => attempt(async () => {
      await send('PUT', '/workspace', next)
      if (text) notify(text, () => send('PUT', '/workspace', before))
    })).then(() => { if (!--waiting) setDraft(null) })
    return line
  }
  return { data: now, save }
}

export const TYPES: Record<ColumnType, string> = { text: 'Texto', number: 'Número', money: 'Dinheiro', date: 'Data', choice: 'Opções', check: 'Sim ou não' }
