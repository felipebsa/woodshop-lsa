import { useState } from 'react'
import { confirm, Empty, Failed, Loading, notify, PageHeader, SearchInput, Tabs } from '@/components/ui'
import { attempt } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { finds, many, since } from '@/lib/format'
import { useParams } from '@/lib/nav'
import type { ShelfRow } from '@/lib/types'

const TYPES: Record<string, string> = { customer: 'Cliente', order: 'Pedido', material: 'Material', offcut: 'Sobra', payment: 'Recebimento', file: 'Arquivo' }

export function ShelfScreen() {
  const { get, set } = useParams()
  const where = get('v') || 'trash', search = get('q')
  const { data, error, retry } = useGet<ShelfRow[]>(`/shelf/${where}`)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const key = (r: ShelfRow) => `${r.type}-${r.id}`
  const found = (data ?? []).filter(r => finds(search, r.name, r.detail)), chosen = found.filter(r => picked.has(key(r)))
  const items = (rows: ShelfRow[]) => rows.map(r => ({ type: r.type, id: r.id }))
  const restore = (rows: ShelfRow[]) => attempt(async () => { await send('POST', '/shelf/restore', { items: items(rows) }); setPicked(new Set()); notify(rows.length > 1 ? `${rows.length} itens restaurados` : `${rows[0].name} voltou`, () => send('POST', `/shelf/${where}`, { items: items(rows) })) })
  const purge = async (rows: ShelfRow[] | null) => {
    const n = rows?.length ?? data!.length
    if (!(await confirm({ title: n === 1 && rows ? `Apagar ${rows[0].name} para sempre?` : `Apagar ${many(n, 'item', 'itens')} para sempre?`, text: 'Isto não tem volta. Pedidos apagados também somem dos relatórios.', yes: 'Apagar para sempre', bad: true }))) return
    attempt(async () => { const { kept } = await send<{ kept: number }>('POST', '/shelf/purge', rows ? { items: items(rows) } : undefined); setPicked(new Set()); notify(kept ? `Apagado. ${many(kept, 'material ficou', 'materiais ficaram')} porque faz parte de pedidos antigos` : 'Apagado') })
  }
  return (
    <>
      <PageHeader title="Lixeira e arquivo"><SearchInput value={search} onChange={q => set({ q })} placeholder="Buscar" />{where === 'trash' && !!data?.length && <button className="botao botao-leve text-ruim" onClick={() => purge(null)}>Esvaziar lixeira</button>}</PageHeader>
      <Tabs label="Onde" value={where} onChange={v => { setPicked(new Set()); set({ v: v === 'trash' ? null : v }) }} options={[{ id: 'trash', name: 'Lixeira' }, { id: 'archive', name: 'Arquivo' }]} />
      <p className="mb-3 mt-3 text-cinza">{where === 'trash' ? 'O que está aqui saiu das contas e da fila. Nada é apagado sozinho.' : 'Saiu das listas, mas continua valendo nos relatórios.'}</p>
      {error ? <Failed error={error} retry={retry} /> : !data ? <Loading /> : !found.length ? <Empty title={search ? `Nada encontrado para “${search}”` : where === 'trash' ? 'A lixeira está vazia' : 'O arquivo está vazio'} /> : <ul>{found.map(r => (
        <li key={key(r)} className="flex flex-wrap items-center gap-x-2 border-t border-linha py-1.5">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3"><input type="checkbox" checked={picked.has(key(r))} onChange={() => { const n = new Set(picked); if (n.has(key(r))) n.delete(key(r)); else n.add(key(r)); setPicked(n) }} /><span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span><span className="block truncate text-cinza">{TYPES[r.type]}{r.detail && `, ${r.detail}`}{r.orders > 0 && `, com ${many(r.orders, 'pedido', 'pedidos')}`}, {since(r.shelved_at)}</span></span></label>
          <button className="botao botao-linha" onClick={() => restore([r])}>Restaurar</button>{where === 'trash' && <button className="botao botao-leve text-ruim" onClick={() => purge([r])}>Apagar</button>}
        </li>))}</ul>}
      {chosen.length > 1 && <div role="toolbar" className="fixed inset-x-3 bottom-20 z-10 mx-auto flex w-fit items-center gap-1 rounded-xl border border-borda bg-cartao p-1.5 shadow-xl lg:bottom-5"><span className="px-2 font-semibold">{many(chosen.length, 'item', 'itens')}</span><button className="botao botao-leve" onClick={() => restore(chosen)}>Restaurar</button>{where === 'trash' && <button className="botao botao-leve text-ruim" onClick={() => purge(chosen)}>Apagar</button>}</div>}
    </>
  )
}
