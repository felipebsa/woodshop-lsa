import { LoaderCircle, Monitor, Smartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErrorText, Field } from '@/components/ui'
import { ApiError, call } from '@/lib/api'
import type { Config } from '@/lib/session'
import type { User } from '@/lib/types'

export function Login({ config, onEnter }: { config: Config; onEnter: (u: User) => void }) {
  const [login, setLogin] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function enter(l: string, p: string) {
    setBusy(true); setError('')
    try { onEnter(await call<User>('POST', '/login', { login: l, password: p })) } catch (e) { setError(e instanceof ApiError ? e.message : 'Algo deu errado. Tente de novo.'); setBusy(false) }
  }
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(26rem,38rem)]">
      {/* chapas de amostra em pé, como na baia da marcenaria */}
      <div aria-hidden className="relative flex overflow-hidden bg-anil max-lg:h-28 lg:min-h-dvh">
        {['#f4f3ef', '#c9a77a', '#8c9c7f', '#b98a5a', '#4b4d50', '#e7e0d2', '#f0812a'].map((c, n) => <span key={c} className="h-full flex-1 origin-bottom" style={{ background: c, flexGrow: [1.6, 1, 1.3, .8, 1.1, 1.4, .18][n], boxShadow: 'inset -5px 0 0 rgb(20 26 51 / .16), 12px 0 26px rgb(10 14 28 / .28)' }} />)}
      </div>
      <main className="flex flex-col justify-center px-6 py-10 sm:px-14">
        <a href={config.site_url || undefined} className="w-fit"><img src="/logo.svg" alt="LSA, voltar para o site" width="168" height="60" /></a>
        <h1 className="titulo mb-6 mt-9">Entrar</h1>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); enter(login, password) }} className="max-w-sm space-y-4">
          <Field label="Usuário"><input required autoCapitalize="none" autoComplete="username" className="campo" value={login} onChange={e => setLogin(e.target.value)} /></Field>
          <Field label="Senha"><input required type="password" autoComplete="current-password" className="campo" value={password} onChange={e => setPassword(e.target.value)} /></Field>
          {error && <ErrorText>{error}</ErrorText>}
          <button disabled={busy} className="botao botao-acao min-h-12 w-full">{busy && <LoaderCircle className="animate-spin" />}Entrar</button>
        </form>
        {config.demo && <div className="mt-8 max-w-sm border-t border-linha pt-5"><p className="text-cinza">Demonstração com dados inventados. Escolha um lado:</p>
          <div className="mt-3 space-y-2">{([['gestao', <Monitor key="i" />, 'Gestão', 'Quem organiza: pedidos, valores, prazos e compras. Melhor no computador.'], ['oficina', <Smartphone key="i" />, 'Oficina', 'Quem produz: o que fazer agora e os recados, sem valores. Feito para o celular.']] as const).map(([l, icon, name, text]) => <button key={l} disabled={busy} className="flex w-full items-start gap-3 rounded-xl border border-borda p-3.5 text-left hover:border-campo hover:bg-suave [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0" onClick={() => enter(l, 'marcenaria123')}>{icon}<span><span className="block font-semibold">{name}</span><span className="block text-cinza">{text}</span></span></button>)}</div></div>}
        <p className="mt-8 max-w-sm text-cinza">Esqueceu a senha? Quem cuida da gestão cria outra em Configurações, Equipe.</p>
      </main>
    </div>
  )
}
