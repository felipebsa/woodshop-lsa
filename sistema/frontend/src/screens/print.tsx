import qrcode from 'qrcode-generator'
import { useEffect, useMemo } from 'react'
import { Failed, Loading } from '@/components/ui'
import { useGet } from '@/lib/api'
import { longDay, withUnit } from '@/lib/format'
import type { OrderSheet } from '@/lib/types'

/** Ficha para colar nas peças: sem valores, com um código que abre o pedido no celular. */
export function Print({ id }: { id: number }) {
  const { data: o, error, retry } = useGet<OrderSheet>(`/orders/${id}`)
  useEffect(() => { document.documentElement.dataset.tema = 'claro' }, [])
  useEffect(() => { if (o) document.title = `Pedido ${o.id}, ${o.title}` }, [o])
  const code = useMemo(() => { const q = qrcode(0, 'M'); q.addData(`${location.origin}/?pedido=${id}`); q.make(); return q.createDataURL(6, 0) }, [id])
  if (!o) return <div className="p-8">{error ? <Failed error={error} retry={retry} /> : <Loading />}</div>
  return (
    <main className="mx-auto max-w-3xl p-8 text-base print:p-0">
      <p className="nao-imprime mb-8 flex gap-2"><button className="botao botao-acao" onClick={() => print()}>Imprimir</button><button className="botao botao-linha" onClick={() => close()}>Fechar</button></p>
      <header className="flex items-start justify-between gap-6 border-b-2 border-tinta pb-5"><div className="min-w-0"><img src="/logo.svg" alt="LSA" width="120" height="42" /><p className="num mt-5 text-lg">Pedido #{o.id}</p><h1 className="break-words font-display text-4xl font-semibold leading-tight tracking-tight">{o.title}</h1><p className="mt-1 text-xl">{o.customer.name}</p></div><figure className="shrink-0 text-center"><img src={code} alt="Código para abrir o pedido no celular" className="size-32" style={{ imageRendering: 'pixelated' }} /><figcaption className="mt-1.5 text-sm">Abrir no celular</figcaption></figure></header>
      <dl className="grid grid-cols-2 gap-5 border-b border-borda py-5 [&_dd]:font-semibold"><div><dt>Entrega</dt><dd className="text-xl first-letter:uppercase">{o.due_date ? longDay(o.due_date) : 'Sem data'}</dd></div><div><dt>Endereço</dt><dd>{o.address || o.customer.address || 'Retira na oficina'}</dd></div>{o.external_ref && <div><dt>Número no CorteCloud</dt><dd>{o.external_ref}</dd></div>}</dl>
      <div className="grid grid-cols-2 gap-8 py-5"><section><h2 className="secao mb-2">Etapas</h2>{o.stages.map(s => <p key={s.id} className="flex items-center gap-3 py-1.5"><span className="grid size-5 place-items-center border-2 border-tinta text-sm font-bold">{s.finished_at ? '×' : ''}</span>{s.name}</p>)}</section><section><h2 className="secao mb-2">Material</h2>{o.customer_material && <p className="py-1">Chapa trazida pelo cliente</p>}{o.materials.map(m => <p key={m.material_id} className="flex justify-between gap-3 py-1"><span>{m.name}{m.place && `, ${m.place}`}</span><span className="num font-semibold">{withUnit(m.quantity, m.unit)}</span></p>)}</section></div>
      {o.checklist.length > 0 && <section className="border-t border-borda py-5"><h2 className="secao mb-2">Conferir</h2>{o.checklist.map((t, n) => <p key={n} className="flex items-center gap-3 py-1.5"><span className="size-5 shrink-0 border-2 border-tinta" />{t.text}</p>)}</section>}
      {o.notes && <section className="border-t border-borda py-5"><h2 className="secao mb-2">Observações</h2><p className="whitespace-pre-wrap break-words">{o.notes}</p></section>}
    </main>
  )
}
