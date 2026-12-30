import { useEffect, useState } from 'react'
import { ApiError, call } from '@/lib/api'
import { longDay } from '@/lib/format'

type Data = { title: string; customer: string; due_date: string | null; delivered_at: string | null; stages: { name: string; state: 'done' | 'doing' | 'next' }[] }

/** O que o cliente vê pelo link, sempre no claro e com a marca. */
export function Track({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('')
  useEffect(() => { document.documentElement.dataset.tema = 'claro'; document.title = 'LSA: seu pedido'; call<Data>('GET', `/track/${encodeURIComponent(token)}`).then(setData, e => setError(e instanceof ApiError ? e.message : 'Algo deu errado.')) }, [token])
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 py-8">
      <img src="/logo-completa.svg" alt="LSA móveis sob medida" width="190" height="81" />
      {error && <p className="mt-12 text-lg">{error}</p>}
      {data && <>
        <p className="mt-12 text-cinza">Oi, {data.customer}. Seu pedido:</p><h1 className="mt-1 break-words font-display text-4xl font-semibold leading-tight tracking-[-.025em]">{data.title}</h1>
        <p className="mt-3 text-lg">{data.delivered_at ? 'Entregue. Obrigado pela confiança!' : data.due_date ? <>Entrega combinada para <strong>{longDay(data.due_date)}</strong>.</> : 'A data de entrega ainda vai ser combinada.'}</p>
        <ol className="mt-10">{data.stages.map((s, n) => <li key={n} className="flex gap-4"><span className="flex flex-col items-center"><span className={`mt-1 size-5 rounded-full ${s.state === 'done' ? 'bg-anil' : s.state === 'doing' ? 'bg-laranja' : 'border-2 border-borda'}`} />{n < data.stages.length - 1 && <span className={`my-1 min-h-9 w-1 flex-1 rounded ${s.state === 'done' ? 'bg-anil' : 'bg-linha'}`} />}</span><span className="pb-6 text-lg"><span className={s.state === 'next' ? 'text-cinza' : 'font-semibold'}>{s.name}</span><span className="block text-base text-cinza">{s.state === 'done' ? 'Pronto' : s.state === 'doing' ? 'Acontecendo agora' : 'Em breve'}</span></span></li>)}</ol>
      </>}
    </main>
  )
}
