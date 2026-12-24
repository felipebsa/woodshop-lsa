import { BarChart3, CalendarDays, Ellipsis, House, Layers, ListChecks, LogOut, MessagesSquare, Moon, Search, Settings2, ShoppingCart, Smartphone, SquareKanban, Sun, Table2, Trash2, TriangleAlert, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, Route, Switch, useLocation } from 'wouter'
import { IssueForm, OrderSheet } from '@/components/order-sheet'
import { dropDraft } from '@/components/order-form'
import { SearchBox } from '@/components/search'
import { confirm, Confirmation, Empty, Modal, Toast } from '@/components/ui'
import { call, forgetAll, useGet, whenExpired } from '@/lib/api'
import { useSheet } from '@/lib/nav'
import { Session, useSession, type Config } from '@/lib/session'
import type { Issue, User } from '@/lib/types'
import { Calendar } from '@/screens/calendar'
import { Customers, CustomerSheet } from '@/screens/customers'
import { Home } from '@/screens/home'
import { Login } from '@/screens/login'
import { Materials, MaterialSheet } from '@/screens/materials'
import { Notes } from '@/screens/notes'
import { Orders } from '@/screens/orders'
import { Print } from '@/screens/print'
import { Production } from '@/screens/production'
import { Purchases } from '@/screens/purchases'
import { Reports } from '@/screens/reports'
import { Appearance, PasswordForm, SettingsScreen } from '@/screens/settings'
import { ShelfScreen } from '@/screens/shelf'
import { Track } from '@/screens/track'
import { Workshop, WorkshopPreview } from '@/screens/workshop'

type Item = { href: string; name: string; icon: ComponentType<{ className?: string }> }
// as quatro primeiras ficam na barra de baixo do celular
const BOSS: Item[] = [
  { href: '/', name: 'Início', icon: House }, { href: '/pedidos', name: 'Pedidos', icon: Table2 }, { href: '/producao', name: 'Produção', icon: SquareKanban }, { href: '/calendario', name: 'Calendário', icon: CalendarDays },
  { href: '/recados', name: 'Recados', icon: MessagesSquare },
]
const STOCK: Item[] = [{ href: '/clientes', name: 'Clientes', icon: Users }, { href: '/materiais', name: 'Materiais', icon: Layers }, { href: '/compras', name: 'Compras', icon: ShoppingCart }, { href: '/relatorios', name: 'Relatórios', icon: BarChart3 }]
const BOSS_END: Item[] = [{ href: '/oficina', name: 'Ver como a oficina', icon: Smartphone }, { href: '/guardados', name: 'Lixeira e arquivo', icon: Trash2 }, { href: '/configuracoes', name: 'Configurações', icon: Settings2 }]
const WORKER: Item[] = [{ href: '/', name: 'Fila', icon: ListChecks }, { href: '/materiais', name: 'Materiais', icon: Layers }]

export function App() {
  const [path] = useLocation()
  const [config, setConfig] = useState<Config | null>(null), [user, setUser] = useState<User | null>(null), [failed, setFailed] = useState(false)
  const track = /^\/acompanhar\/([^/]+)$/.exec(path)
  const start = useCallback(() => {
    setFailed(false)
    Promise.all([call<Config>('GET', '/config'), call<User>('GET', '/me').catch(e => { if (e.status === 401) return null; throw e })]).then(([c, u]) => { setConfig(c); setUser(u) }, () => setFailed(true))
  }, [])
  const isTrack = !!track
  useEffect(() => { whenExpired(() => { forgetAll(); setUser(null) }); if (!isTrack) start() }, [start, isTrack])
  if (track) return <Track token={decodeURIComponent(track[1])} />
  if (failed) return <Empty title="Sem conexão com o sistema"><p>Confira a internet.</p><button className="botao botao-linha" onClick={start}>Tentar de novo</button></Empty>
  if (!config) return null
  if (!user) return <Login config={config} onEnter={u => { forgetAll(); setUser(u) }} />
  const leave = async () => {
    if (!(await confirm({ title: 'Sair do sistema?', text: `Você está como ${user.name}. Para voltar, vai precisar da senha.`, yes: 'Sair', no: 'Ficar' }))) return
    await call('POST', '/logout').catch(() => {})
    dropDraft()
    forgetAll(); setUser(null)
  }
  const print = /^\/imprimir\/(\d+)$/.exec(path)
  return <Session.Provider value={{ user, config, leave }}>{print ? <Print id={Number(print[1])} /> : <Shell />}<Confirmation /><Toast /></Session.Provider>
}

function Shell() {
  const { user, config, leave } = useSession()
  const boss = user.role === 'manager'
  const [path] = useLocation()
  const sheet = useSheet()
  const [searching, setSearching] = useState(false), [more, setMore] = useState(false), [warning, setWarning] = useState(false)
  const issues = useGet<Issue[]>(boss ? '/issues' : null)
  useEffect(() => { setMore(false); scrollTo(0, 0) }, [path])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (boss && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearching(true) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [boss])
  const main = boss ? BOSS : WORKER
  const current = (i: Item) => (path === i.href ? 'page' as const : undefined)
  const logo = <a href={config.site_url || '/'} title="Ir para o site da LSA" className="block w-fit"><img src="/logo.svg" alt="LSA, ir para o site" width="104" height="37" /></a>
  const side = (i: Item) => <Link key={i.href} href={i.href} aria-current={current(i)} className="aba w-full"><i.icon />{i.name}{i.href === '/recados' && !!issues.data?.length && <span className="num ml-auto rounded-full bg-alerta-suave px-2 text-sm font-semibold text-alerta">{issues.data.length}</span>}</Link>
  const bottom = boss ? main.slice(0, 4) : main
  return (
    <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-linha bg-lado p-3 lg:flex">
        <div className="mb-4 px-1 pt-1">{logo}</div>
        {boss && <button className="mb-3 flex min-h-10 items-center gap-2 rounded-lg border border-borda bg-cartao px-3 text-cinza hover:border-campo" onClick={() => setSearching(true)}><Search className="size-4" />Buscar<kbd className="ml-auto text-sm">Ctrl K</kbd></button>}
        <nav aria-label="Telas" className="space-y-0.5">{main.map(side)}{boss && <><span className="block px-3 pb-1 pt-5 text-sm text-cinza">Cadastros e contas</span>{STOCK.map(side)}</>}</nav>
        <div className="mt-auto space-y-0.5 pt-4">{boss ? BOSS_END.map(side) : <button className="aba w-full" onClick={() => setWarning(true)}><TriangleAlert />Avisar a gestão</button>}
          <div className="mt-2 flex items-center border-t border-linha pl-3 pt-2"><span className="min-w-0 flex-1 truncate font-semibold">{user.name}</span><ThemeButton /><button className="icone" aria-label="Sair" title="Sair" onClick={leave}><LogOut /></button></div></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-10 flex items-center border-b border-linha bg-fundo px-4 py-2 lg:hidden">{logo}<span className="ml-auto flex">{boss ? <button className="icone" aria-label="Buscar" onClick={() => setSearching(true)}><Search /></button> : <ThemeButton />}</span></header>
        <main className="mx-auto max-w-[110rem] px-4 pb-28 pt-6 lg:px-8 lg:pb-12 lg:pt-8">
          {boss ? <Switch>
            <Route path="/"><Home /></Route><Route path="/calendario"><Calendar /></Route><Route path="/recados"><Notes /></Route><Route path="/oficina"><WorkshopPreview /></Route><Route path="/pedidos"><Orders /></Route><Route path="/producao"><Production /></Route><Route path="/materiais"><Materials /></Route><Route path="/compras"><Purchases /></Route><Route path="/clientes"><Customers /></Route><Route path="/relatorios"><Reports /></Route><Route path="/guardados"><ShelfScreen /></Route><Route path="/configuracoes"><SettingsScreen /></Route>
            <Route><Empty title="Esta página não existe"><Link href="/" className="botao botao-linha">Ir para o início</Link></Empty></Route>
          </Switch> : <Switch><Route path="/materiais"><Materials /></Route><Route><Workshop /></Route></Switch>}
        </main>
        <nav aria-label="Telas" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-linha bg-fundo pb-[env(safe-area-inset-bottom)] lg:hidden">
          {bottom.map(i => <Link key={i.href} href={i.href} aria-current={current(i)} className="relative flex min-h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[.8125rem] text-cinza aria-[current=page]:font-semibold aria-[current=page]:text-acao"><i.icon className="size-5.5" />{i.name}{i.href === '/recados' && !!issues.data?.length && <span aria-label={`${issues.data.length} avisos`} className="absolute left-1/2 top-2 ml-2 size-2.5 rounded-full bg-laranja" />}</Link>)}
          {!boss && <button className="flex min-h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[.8125rem] text-cinza" onClick={() => setWarning(true)}><TriangleAlert className="size-5.5" />Avisar</button>}
          <button aria-current={boss && ![...bottom.map(b => b.href)].includes(path) ? 'page' : undefined} className="flex min-h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[.8125rem] text-cinza aria-[current=page]:font-semibold aria-[current=page]:text-acao" onClick={() => setMore(true)}><Ellipsis className="size-5.5" />Mais</button>
        </nav>
      </div>
      {more && <More onClose={() => setMore(false)} items={boss ? [...BOSS.slice(4), ...STOCK, ...BOSS_END] : []} />}
      {searching && <SearchBox onClose={() => setSearching(false)} />}
      {warning && <IssueForm onClose={() => setWarning(false)} />}
      {sheet.kind === 'pedido' && <OrderSheet key={sheet.id} id={sheet.id} />}
      {sheet.kind === 'cliente' && boss && <CustomerSheet key={sheet.id} id={sheet.id} />}
      {sheet.kind === 'material' && <MaterialSheet key={sheet.id} id={sheet.id} />}
    </div>
  )
}

function ThemeButton() {
  const root = document.documentElement, [dark, setDark] = useState(root.dataset.tema === 'escuro')
  const ref = useRef<MutationObserver>(null)
  useEffect(() => { ref.current = new MutationObserver(() => setDark(root.dataset.tema === 'escuro')); ref.current.observe(root, { attributes: true }); return () => ref.current?.disconnect() }, [root])
  const flip = () => { try { localStorage.setItem('lsa-tema', dark ? 'claro' : 'escuro') } catch { /* segue sem lembrar */ } (window as unknown as { pintarTema: () => void }).pintarTema() }
  return <button className="icone" aria-label={dark ? 'Usar o modo claro' : 'Usar o modo escuro'} title={dark ? 'Modo claro' : 'Modo escuro'} onClick={flip}>{dark ? <Sun /> : <Moon />}</button>
}

function More({ onClose, items }: { onClose: () => void; items: Item[] }) {
  const { user, leave } = useSession()
  const [password, setPassword] = useState(false)
  return (
    <Modal title={user.name} onClose={onClose}>
      <div className="p-3">{items.map(i => <Link key={i.href} href={i.href} onClick={onClose} className="aba min-h-12 w-full"><i.icon />{i.name}</Link>)}
        {!items.length && <><div className="px-2 pb-3 pt-1"><Appearance /></div><button className="aba min-h-12 w-full border-t border-linha" onClick={() => setPassword(true)}><Settings2 />Trocar senha</button></>}
        <button className="aba min-h-12 w-full" onClick={leave}><LogOut />Sair</button></div>
      {password && <PasswordForm onClose={() => setPassword(false)} />}
    </Modal>
  )
}
