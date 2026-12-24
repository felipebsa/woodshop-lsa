import { useMemo } from 'react'
import { useLocation, useSearch } from 'wouter'

export type Kind = 'pedido' | 'cliente' | 'material'
const SHEETS: Kind[] = ['pedido', 'cliente', 'material']

/** Filtros e fichas moram no endereço: o voltar do navegador fecha a ficha e devolve a lista como estava. */
export function useParams() {
  const search = useSearch()
  const [path, navigate] = useLocation()
  const params = useMemo(() => new URLSearchParams(search), [search])
  const set = (changes: Record<string, string | null>, replace = true) => {
    const next = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k)
    navigate(`${path}${next.size ? `?${next}` : ''}`, { replace })
  }
  return { get: (k: string) => params.get(k) ?? '', set }
}

export function useSheet() {
  const { get, set } = useParams()
  const kind = SHEETS.find(k => get(k))
  const none = { pedido: null, cliente: null, material: null }
  return {
    kind, id: kind ? Number(get(kind)) : 0,
    open: (k: Kind, id: number) => set({ ...none, [k]: String(id) }, false),
    close: () => set(none),
  }
}
