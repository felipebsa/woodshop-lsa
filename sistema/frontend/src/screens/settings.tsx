import { ArrowDown, ArrowUp, Monitor, Moon, Plus, Sun, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { complain, confirm, Failed, Field, FormModal, Loading, notify, NumberInput, PageHeader, Tabs } from '@/components/ui'
import { attempt } from '@/lib/actions'
import { forgetAll, refresh, send, useGet } from '@/lib/api'
import { useParams } from '@/lib/nav'
import { useSession } from '@/lib/session'
import type { Preferences, Settings as Data, Stage, User } from '@/lib/types'

const Box = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => <section className="grid gap-x-10 gap-y-4 border-t border-linha py-7 lg:grid-cols-[16rem_minmax(0,38rem)]"><div><h2 className="secao">{title}</h2>{text && <p className="mt-1 text-cinza">{text}</p>}</div><div>{children}</div></section>
const read = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }

export function Appearance() {
  const [theme, setTheme] = useState(read('lsa-tema')), [letter, setLetter] = useState(read('lsa-letra'))
  const save = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* navegador sem armazenamento */ } (window as unknown as { pintarTema: () => void }).pintarTema() }
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Cores" className="grid grid-cols-3 gap-2">{([['claro', 'Claro', <Sun />], ['escuro', 'Escuro', <Moon />], ['', 'Do aparelho', <Monitor />]] as const).map(([v, n, icon]) => <button key={n} type="button" aria-pressed={theme === v} onClick={() => { setTheme(v); save('lsa-tema', v) }} className="flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-lg border border-borda aria-pressed:border-acao aria-pressed:bg-suave aria-pressed:font-semibold [&_svg]:size-5">{icon}{n}</button>)}</div>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={letter === 'grande'} onChange={e => { const v = e.target.checked ? 'grande' : ''; setLetter(v); save('lsa-letra', v) }} />Letra maior</label>
    </div>
  )
}

export function PasswordForm({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState('')
  return <FormModal title="Trocar senha" onClose={onClose} onSave={async () => { await send('POST', '/me/password', { current, new: next }); notify('Senha trocada. Os outros aparelhos vão pedir a nova.') }}>
    <Field label="Senha atual"><input data-foco required type="password" autoComplete="current-password" className="campo" value={current} onChange={e => setCurrent(e.target.value)} /></Field>
    <Field label="Senha nova" hint="Pelo menos 8 letras ou números"><input required minLength={8} maxLength={72} type="password" autoComplete="new-password" className="campo" value={next} onChange={e => setNext(e.target.value)} /></Field>
  </FormModal>
}

export function SettingsScreen() {
  const { data, error, retry } = useGet<Data>('/settings')
  const { get, set } = useParams(), tab = get('v') || 'voce'
  const [password, setPassword] = useState(false)
  if (error) return <Failed error={error} retry={retry} />
  if (!data) return <><PageHeader title="Configurações" /><Loading /></>
  return (
    <>
      <PageHeader title="Configurações" />
      <Tabs label="Assunto" value={tab} onChange={v => set({ v: v === 'voce' ? null : v })} options={[{ id: 'voce', name: 'Você' }, { id: 'equipe', name: 'Equipe' }, { id: 'oficina', name: 'Oficina' }, { id: 'precos', name: 'Preços' }, { id: 'mensagens', name: 'Mensagens' }]} />
      <div className="mt-3">
        {tab === 'voce' && <><Box title="Aparência" text="Vale só para este aparelho."><Appearance /></Box>
          <Box title="Sua conta"><button className="botao botao-linha" onClick={() => setPassword(true)}>Trocar senha</button></Box>
          {data.demo && <Box title="Dados de exemplo" text="Este sistema está em modo de demonstração."><button className="botao botao-linha" onClick={async () => { if (await confirm({ title: 'Voltar aos dados de exemplo?', text: 'Tudo o que foi cadastrado ou mudado aqui será apagado.', yes: 'Voltar ao começo', bad: true })) attempt(async () => { await send('POST', '/demo/reset'); forgetAll(); location.assign('/') }) }}>Voltar ao começo</button></Box>}</>}
        {tab === 'equipe' && <Box title="Equipe" text="Gestão vê tudo. Oficina vê a fila, os materiais, as sobras e os recados, sem valores."><Team /></Box>}
        {tab === 'oficina' && <Box title="Etapas" text="São as colunas do quadro. As horas por dia são quanto a equipe toda dá conta em cada uma, e a previsão de entrega sai daqui."><Stages stages={data.stages} /></Box>}
        {['oficina', 'precos', 'mensagens'].includes(tab) && <PreferencesForm key={tab + JSON.stringify(data.preferences)} saved={data.preferences} part={tab} />}
      </div>
      {password && <PasswordForm onClose={() => setPassword(false)} />}
    </>
  )
}

function Team() {
  const { user } = useSession()
  const { data } = useGet<User[]>('/team')
  const [form, setForm] = useState<User | 'new' | null>(null)
  return <><ul className="[&>li:first-child>button]:border-t-0">{data?.map(u => <li key={u.id}><button className="item hover:bg-lado" onClick={() => setForm(u)}><span className={`min-w-0 flex-1 ${u.active ? '' : 'text-cinza'}`}><span className="block font-semibold">{u.name}{u.id === user.id && ' (você)'}</span><span className="block text-cinza">entra como {u.login}</span></span><span className="selo">{u.active ? (u.role === 'manager' ? 'Gestão' : 'Oficina') : 'Sem acesso'}</span></button></li>)}</ul><button className="botao botao-linha mt-3" onClick={() => setForm('new')}><Plus />Adicionar pessoa</button>{form && <MemberForm member={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}</>
}
function MemberForm({ member, onClose }: { member?: User; onClose: () => void }) {
  const [d, setD] = useState({ name: member?.name ?? '', login: member?.login ?? '', role: member?.role ?? 'worker', active: member?.active ?? true, password: '' })
  return <FormModal title={member ? member.name : 'Adicionar pessoa'} onClose={onClose} onSave={async () => { await send(member ? 'PUT' : 'POST', member ? `/team/${member.id}` : '/team', { ...d, password: d.password || null }); notify('Equipe salva') }}>
    <Field label="Nome"><input data-foco required maxLength={80} className="campo" value={d.name} onChange={e => setD({ ...d, name: e.target.value })} /></Field>
    <Field label="Usuário para entrar" hint="Sem espaço nem acento. Ex.: bruno"><input required minLength={3} maxLength={40} pattern="[a-zA-Z0-9._\-]+" autoCapitalize="none" className="campo" value={d.login} onChange={e => setD({ ...d, login: e.target.value })} /></Field>
    <Field label="O que pode ver"><select className="campo" value={d.role} onChange={e => setD({ ...d, role: e.target.value as 'worker' })}><option value="worker">Oficina: fila, materiais e sobras, sem valores</option><option value="manager">Gestão: tudo</option></select></Field>
    <Field label={member ? 'Senha nova' : 'Senha'} hint={member ? 'Deixe vazio para manter a de hoje.' : 'Pelo menos 8 letras ou números'}><input required={!member} minLength={8} maxLength={72} autoComplete="new-password" className="campo" value={d.password} onChange={e => setD({ ...d, password: e.target.value })} /></Field>
    {member && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={d.active} onChange={e => setD({ ...d, active: e.target.checked })} />Pode entrar no sistema</label>}
  </FormModal>
}

function Stages({ stages }: { stages: Stage[] }) {
  const [list, setList] = useState<(Omit<Stage, 'id'> & { id: number | null; key: number })[]>([])
  const key = JSON.stringify(stages)
  useEffect(() => { setList(stages.map(s => ({ ...s, key: s.id }))) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key])
  const changed = JSON.stringify(list.map(({ key: _, ...s }) => s)) !== JSON.stringify(stages)
  const edit = (n: number, c: Partial<Stage>) => setList(list.map((s, i) => i === n ? { ...s, ...c } : s))
  const swap = (a: number, b: number) => { const l = [...list]; [l[a], l[b]] = [l[b], l[a]]; setList(l) }
  async function save(e: FormEvent) { e.preventDefault(); try { await send('PUT', '/stages', list.map(({ key: _, ...s }) => s)); notify('Etapas salvas') } catch (err) { complain(err) } }
  return (
    <form onSubmit={save}>
      <ul className="space-y-3">{list.map((s, n) => <li key={s.key} className="flex flex-wrap items-center gap-2"><input required maxLength={40} aria-label="Nome da etapa" className="campo min-w-0 flex-1 basis-36" value={s.name} onChange={e => edit(n, { name: e.target.value })} /><NumberInput className="w-32" label={`Horas por dia de ${s.name}`} suffix="h/dia" value={s.hours_per_day} onChange={v => edit(n, { hours_per_day: v })} />
        <span className="flex"><button type="button" className="icone" aria-label={`Subir ${s.name}`} disabled={!n} onClick={() => swap(n, n - 1)}><ArrowUp /></button><button type="button" className="icone" aria-label={`Descer ${s.name}`} disabled={n === list.length - 1} onClick={() => swap(n, n + 1)}><ArrowDown /></button><button type="button" className="icone" aria-label={`Tirar ${s.name}`} disabled={list.length === 1} onClick={() => setList(list.filter((_, i) => i !== n))}><Trash2 /></button></span></li>)}</ul>
      <Field label="Qual etapa entrega o pedido" hint="Quando ela termina, o pedido vai sozinho para Entregues." className="mt-5"><select className="campo" value={list.findIndex(s => s.is_delivery)} onChange={e => setList(list.map((s, n) => ({ ...s, is_delivery: n === Number(e.target.value) })))}><option value={-1}>Nenhuma, eu marco quando entregar</option>{list.map((s, n) => <option key={s.key} value={n}>{s.name}</option>)}</select></Field>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="botao botao-linha" onClick={() => setList([...list, { id: null, key: -Date.now(), name: '', hours_per_day: 8, is_delivery: false }])}><Plus />Nova etapa</button>{changed && <><button className="botao botao-acao">Salvar etapas</button><button type="button" className="botao botao-leve" onClick={() => refresh().then(() => setList(stages.map(s => ({ ...s, key: s.id }))))}>Descartar</button></>}</div>
    </form>
  )
}

function PreferencesForm({ saved, part }: { saved: Preferences; part: string }) {
  const [p, setP] = useState<Preferences>(() => ({ ...saved, hour_price: Number(saved.hour_price), services: saved.services.map(s => ({ ...s, price: Number(s.price) })), work_days: [...saved.work_days].sort() }))
  const [touched, setTouched] = useState(false)
  const set = (c: Partial<Preferences>) => { setTouched(true); setP({ ...p, ...c }) }
  async function save(e: FormEvent) { e.preventDefault(); try { await send('PUT', '/settings', { ...p, prices_are_examples: p.prices_are_examples && part !== 'precos' }); notify('Configurações salvas') } catch (err) { complain(err) } }
  const service = (n: number, c: object) => set({ services: p.services.map((s, i) => i === n ? { ...s, ...c } : s) })
  return (
    <form onSubmit={save}>
      {part === 'oficina' && <Box title="Dias de trabalho" text="A previsão pula os dias em que a oficina não abre."><div role="group" aria-label="Dias de trabalho" className="flex flex-wrap gap-2">{['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d, n) => <button key={d} type="button" aria-pressed={p.work_days.includes(n)} onClick={() => { const days = p.work_days.includes(n) ? p.work_days.filter(x => x !== n) : [...p.work_days, n].sort(); if (days.length) set({ work_days: days }) }} className="min-h-11 min-w-13 rounded-lg border border-borda px-3 text-cinza aria-pressed:border-acao aria-pressed:bg-acao aria-pressed:font-semibold aria-pressed:text-na-acao">{d}</button>)}</div></Box>}
      {part === 'precos' && <Box title="Como calcular o preço" text={saved.prices_are_examples ? 'Estes números são exemplos. Coloque os de vocês e salve.' : 'Entram na conta do preço sugerido. O preço final é sempre de quem faz o orçamento.'}>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Hora de trabalho"><NumberInput prefix="R$" value={Number(p.hour_price)} onChange={hour_price => set({ hour_price })} /></Field><Field label="Margem de lucro"><NumberInput suffix="%" value={p.margin} onChange={n => set({ margin: Math.min(80, Math.max(0, Math.round(n))) })} /></Field><Field label="Perda de material"><NumberInput suffix="%" value={p.waste} onChange={n => set({ waste: Math.min(60, Math.max(0, Math.round(n))) })} /></Field></div>
        <h3 className="mb-2 mt-6 font-semibold">Tabela de serviços avulsos</h3>
        <ul className="space-y-2">{p.services.map((s, n) => <li key={n} className="flex flex-wrap items-center gap-2 max-sm:pb-3"><input required aria-label="Serviço" maxLength={60} className="campo min-w-0 flex-1 max-sm:basis-full" value={s.name} onChange={e => service(n, { name: e.target.value })} /><NumberInput className="w-28" prefix="R$" label={`Preço de ${s.name}`} value={Number(s.price)} onChange={price => service(n, { price })} /><input required aria-label="Cobrado por" maxLength={20} className="campo w-24" value={s.unit} onChange={e => service(n, { unit: e.target.value })} /><button type="button" className="icone" aria-label={`Tirar ${s.name}`} onClick={() => set({ services: p.services.filter((_, i) => i !== n) })}><Trash2 /></button></li>)}</ul>
        <button type="button" className="botao botao-linha mt-3" onClick={() => set({ services: [...p.services, { name: '', unit: 'chapa', price: 0 }] })}><Plus />Novo serviço</button>
      </Box>}
      {part === 'mensagens' && <Box title="Mensagens do WhatsApp" text="O sistema troca {cliente}, {pedido}, {valor}, {entrega} e {link} pelos dados do pedido."><div className="space-y-4"><Field label="Enviar orçamento"><textarea maxLength={600} className="campo" value={p.message_quote} onChange={e => set({ message_quote: e.target.value })} /></Field><Field label="Pedido pronto"><textarea maxLength={600} className="campo" value={p.message_ready} onChange={e => set({ message_ready: e.target.value })} /></Field><Field label="Link para acompanhar"><textarea maxLength={600} className="campo" value={p.message_track} onChange={e => set({ message_track: e.target.value })} /></Field></div></Box>}
      {touched && <div className="sticky bottom-20 z-10 mx-auto flex w-fit gap-2 rounded-xl border border-borda bg-cartao p-1.5 shadow-xl lg:bottom-5"><button type="button" className="botao botao-leve" onClick={() => { setP({ ...saved, hour_price: Number(saved.hour_price), services: saved.services.map(s => ({ ...s, price: Number(s.price) })) }); setTouched(false) }}>Descartar</button><button className="botao botao-acao">Salvar mudanças</button></div>}
    </form>
  )
}
