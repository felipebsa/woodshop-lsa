import { Check, ChevronDown, ChevronLeft, LoaderCircle, Plus, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ApiError } from '@/lib/api'
import { finds, readNumber } from '@/lib/format'

// ---------- pergunta antes de algo importante ----------
type Question = { title: string; text?: string; yes: string; no?: string; bad?: boolean }
type Asked = Question & { answer: (yes: boolean) => void }
let ask: ((q: Asked) => void) | null = null
export const confirm = (q: Question) => new Promise<boolean>(answer => (ask ? ask({ ...q, answer }) : answer(false)))

export function Confirmation() {
  const [q, setQ] = useState<Asked | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ask = setQ; return () => { ask = null } }, [])
  useEffect(() => { if (q && !ref.current?.open) ref.current?.showModal() }, [q])
  if (!q) return null
  const reply = (yes: boolean) => { ref.current?.close(); setQ(null); q.answer(yes) }
  return (
    <dialog ref={ref} role="alertdialog" aria-labelledby="pergunta" onCancel={e => { e.preventDefault(); reply(false) }} onPointerDown={e => e.target === e.currentTarget && reply(false)} className="w-[calc(100%-2rem)] max-w-md rounded-xl">
      <div className="p-6">
        <h2 id="pergunta" className="secao text-xl">{q.title}</h2>
        {q.text && <p className="mt-2 break-words text-cinza">{q.text}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button autoFocus onClick={() => reply(false)} className="botao botao-linha">{q.no ?? 'Cancelar'}</button>
          <button onClick={() => reply(true)} className={`botao ${q.bad ? 'botao-ruim' : 'botao-acao'}`}>{q.yes}</button>
        </div>
      </div>
    </dialog>
  )
}

// ---------- aviso com desfazer ----------
type Note = { text: string; undo?: () => Promise<unknown>; bad?: boolean }
let show: ((n: Note) => void) | null = null
export const notify = (text: string, undo?: () => Promise<unknown>) => show?.({ text, undo })
export const complain = (e: unknown) => show?.({ text: e instanceof ApiError ? e.message : 'Algo deu errado. Tente de novo.', bad: true })
// Com uma janela aberta, só o que está dentro dela recebe cliques: o aviso mora na janela da frente.
const front = () => [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ?? document.body

export function Toast() {
  const [note, setNote] = useState<Note | null>(null)
  const [home, setHome] = useState<HTMLElement>(() => document.body)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { show = n => { setHome(front()); setNote(n); setBusy(false) }; return () => { show = null } }, [])
  useEffect(() => {
    if (!note) return
    if (!home.isConnected) return setHome(front())
    ref.current?.hidePopover(); ref.current?.showPopover()
    const moved = () => setTimeout(() => setHome(front()))
    home.addEventListener('close', moved)
    const clock = setTimeout(() => setNote(null), note.undo ? 10_000 : 6000)
    return () => { clearTimeout(clock); home.removeEventListener('close', moved) }
  }, [note, home])
  async function undo() {
    setBusy(true)
    try { await note!.undo!(); setNote(null) } catch (e) { complain(e) }
  }
  return createPortal(
    <div ref={ref} popover="manual" role="status" className={`fixed inset-x-4 top-auto bottom-24 m-0 mx-auto w-fit max-w-[calc(100%-2rem)] border-0 bg-transparent p-0 lg:bottom-6 ${note ? '' : 'hidden'}`}>
      {note && (
        <p className={`flex items-center gap-3 rounded-lg py-1 pl-4 pr-1 shadow-lg ${note.bad ? 'bg-[#a82a18] text-white' : 'bg-tinta text-fundo'}`}>
          <span className="py-2 pr-2">{note.text}</span>
          {note.undo && <button disabled={busy} onClick={undo} className="min-h-10 rounded-md px-3 font-semibold underline underline-offset-4">Desfazer</button>}
        </p>
      )}
    </div>, home)
}

// ---------- janelas ----------
export function Modal({ title, onClose, onBack, wide, side, actions, children }: { title: ReactNode; onClose: () => void; onBack?: () => void; wide?: boolean; side?: boolean; actions?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const dirty = useRef(false)
  const mine = (target: EventTarget) => (target as Element).closest('dialog') === ref.current
  const close = async () => {
    if (dirty.current && !(await confirm({ title: 'Sair sem salvar?', text: 'O que você preencheu nesta janela será perdido.', yes: 'Sair sem salvar', no: 'Continuar preenchendo', bad: true }))) return
    dirty.current = false
    onClose()
  }
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) { d.showModal(); (d.querySelector<HTMLElement>('[data-foco]') ?? d).focus() }
    const leaving = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault() }
    window.addEventListener('beforeunload', leaving)
    return () => { window.removeEventListener('beforeunload', leaving); d?.close() }
  }, [])
  const shape = side
    ? 'ficha mr-0 my-0 h-dvh max-h-none w-full max-w-[36rem]'
    : `${wide ? 'max-w-5xl max-md:h-dvh max-md:max-h-none max-md:max-w-none max-md:w-full md:rounded-xl' : 'max-w-lg rounded-xl w-[calc(100%-2rem)]'} max-h-[calc(100dvh-2rem)] w-full`
  return (
    <dialog ref={ref} tabIndex={-1} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); close() }} onPointerDown={e => e.target === e.currentTarget && close()}
      onInput={e => { if ((e.target as Element).closest('form[data-guarda]') && mine(e.target)) dirty.current = true }}
      className={`flex-col overflow-hidden outline-none open:flex ${shape}`}>
      <header className="flex shrink-0 items-center gap-1 border-b border-linha py-2 pl-5 pr-2">
        {onBack && <button onClick={onBack} className="icone -ml-3" aria-label="Voltar"><ChevronLeft /></button>}
        <h2 className="secao mr-auto min-w-0 truncate">{title}</h2>
        {actions}
        <button type="button" onClick={close} className="icone" aria-label="Fechar"><X /></button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
    </dialog>
  )
}

/** Formulário curto em janela: envia, mostra o erro ali mesmo e fecha quando dá certo. */
export function FormModal({ title, save = 'Salvar', onSave, onClose, children }: { title: string; save?: string; onSave: () => Promise<unknown>; onClose: () => void; children: ReactNode }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await onSave(); onClose() } catch (err) { setError(err instanceof ApiError ? err.message : 'Algo deu errado. Tente de novo.'); setBusy(false) }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form data-guarda onSubmit={submit} className="space-y-4 p-5">
        {children}
        {error && <ErrorText>{error}</ErrorText>}
        <div className="flex justify-end pt-1"><button disabled={busy} className="botao botao-acao max-sm:w-full">{busy && <LoaderCircle className="animate-spin" />}{save}</button></div>
      </form>
    </Modal>
  )
}

export const ErrorText = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-lg bg-ruim-suave px-3 py-2 font-medium text-ruim">{children}</p>

// ---------- campos ----------
export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="rotulo">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-cinza">{hint}</span>}</label>
}

/** Número com vírgula. Guarda o texto enquanto a pessoa digita e devolve o valor já lido. */
export function NumberInput({ value, onChange, prefix, suffix, label, ...rest }: { value: number; onChange: (n: number) => void; prefix?: string; suffix?: string; label?: string; className?: string; required?: boolean; id?: string }) {
  const show = (n: number) => (n ? String(n).replace('.', ',') : '')
  const [text, setText] = useState(show(value))
  const last = useRef(value)
  useEffect(() => { if (value !== last.current) { last.current = value; setText(show(value)) } }, [value])
  return (
    <span className={`relative block ${rest.className ?? ''}`}>
      {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza">{prefix}</span>}
      <input id={rest.id} required={rest.required} aria-label={label} inputMode="decimal" autoComplete="off" placeholder="0" value={text} className={`campo num ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-14' : ''}`}
        onFocus={e => e.target.select()} onChange={e => { setText(e.target.value); last.current = readNumber(e.target.value); onChange(last.current) }} />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-cinza">{suffix}</span>}
    </span>
  )
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  // o endereço muda depois de uma pausa; a letra aparece na hora
  const [text, setText] = useState(value)
  const clock = useRef(0)
  const mine = useRef(value)
  useEffect(() => { if (value !== mine.current) { mine.current = value; setText(value) } }, [value])
  const change = (v: string) => { setText(v); clearTimeout(clock.current); clock.current = window.setTimeout(() => { mine.current = v; onChange(v) }, 220) }
  return (
    <span className="relative block w-full sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cinza" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={text} onChange={e => change(e.target.value)} className="campo pl-9 [&::-webkit-search-cancel-button]:hidden" />
      {text && <button type="button" onClick={() => change('')} className="icone absolute right-0.5 top-1/2 -translate-y-1/2" aria-label="Limpar busca"><X /></button>}
    </span>
  )
}

export type Option = { id: number; name: string; detail?: string; color?: string }
/** Escolher digitando, em listas longas. Com onCreate, o que não existe pode ser criado ali. */
export function Combo({ options, value, onPick, onCreate, placeholder, label, focus, required }: { options: Option[]; value: string; onPick: (o: Option) => void; onCreate?: (name: string) => void; placeholder: string; label: string; focus?: boolean; required?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const [at, setAt] = useState(0)
  const id = useId()
  const open = text !== null
  const found = open ? options.filter(o => finds(text, o.name, o.detail ?? '')).slice(0, 40) : []
  const creating = open && !!onCreate && !!text.trim() && !options.some(o => o.name.toLowerCase() === text.trim().toLowerCase())
  const pick = (n: number) => { if (n < found.length) onPick(found[n]); else if (creating) onCreate!(text!.trim()); else return; setText(null) }
  return (
    <span className="relative block">
      <input data-foco={focus || undefined} required={required} role="combobox" aria-expanded={open} aria-controls={id} aria-activedescendant={open ? `${id}-${at}` : undefined} aria-label={label} autoComplete="off" placeholder={placeholder} value={text ?? value} className="campo pr-9"
        onFocus={e => { setText(''); setAt(0); e.target.select() }} onBlur={() => setText(null)} onChange={e => { setText(e.target.value); setAt(0) }}
        onKeyDown={e => {
          const total = found.length + (creating ? 1 : 0)
          if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setText(''); setAt((at + 1) % Math.max(1, total)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((at - 1 + total) % Math.max(1, total)) }
          else if (e.key === 'Enter' && open) { e.preventDefault(); pick(at) }
          else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setText(null) }
        }} />
      <ChevronDown className="pointer-events-none absolute right-3 top-3 size-4 text-cinza" />
      {open && (
        <ul id={id} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-borda bg-cartao py-1 shadow-xl">
          {found.map((o, n) => (
            <li key={o.id} id={`${id}-${n}`} role="option" aria-selected={n === at} onPointerDown={e => { e.preventDefault(); pick(n) }} onPointerMove={() => setAt(n)} className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 ${n === at ? 'bg-suave' : ''}`}>
              {o.color && <span className="amostra" style={{ background: o.color }} />}
              <span className="min-w-0"><span className="block truncate">{o.name}</span>{o.detail && <span className="block truncate text-sm text-cinza">{o.detail}</span>}</span>
              {o.name === value && <Check className="ml-auto size-4 shrink-0" />}
            </li>
          ))}
          {creating && <li id={`${id}-${found.length}`} role="option" aria-selected={at === found.length} onPointerDown={e => { e.preventDefault(); pick(found.length) }} className={`flex cursor-pointer items-center gap-2 px-3 py-2 font-semibold ${at === found.length ? 'bg-suave' : ''}`}><Plus className="size-4 shrink-0" />Cadastrar “{text!.trim()}”</li>}
          {!found.length && !creating && <li className="px-3 py-2 text-cinza">Nada encontrado</li>}
        </ul>
      )}
    </span>
  )
}

export function Menu({ label, icon, items }: { label: string; icon: ReactNode; items: ({ label: string; icon?: ReactNode; bad?: boolean; run: () => void } | false | null | undefined)[] }) {
  const id = useId().replaceAll(/[^a-zA-Z0-9]/g, '')
  const button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null)
  // popover fica por cima de tudo; a posição segue o botão
  const place = () => {
    const b = button.current!.getBoundingClientRect(), l = list.current!
    l.style.right = `${Math.max(8, document.documentElement.clientWidth - b.right)}px`
    const below = window.innerHeight - b.bottom
    if (below < l.offsetHeight + 12 && b.top > below) { l.style.top = 'auto'; l.style.bottom = `${window.innerHeight - b.top + 4}px` } else { l.style.bottom = 'auto'; l.style.top = `${b.bottom + 4}px` }
  }
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} className="icone" aria-label={label} title={label}>{icon}</button>
      <div ref={list} id={id} popover="auto" onToggle={e => { if (e.newState === 'open') { place(); list.current?.querySelector('button')?.focus({ preventScroll: true }) } }} className="fixed inset-auto m-0 min-w-56 rounded-xl border border-borda bg-cartao p-1.5 text-tinta shadow-xl"
        onKeyDown={e => { const all = [...list.current!.querySelectorAll('button')], n = all.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'ArrowDown') { e.preventDefault(); all[(n + 1) % all.length].focus() } if (e.key === 'ArrowUp') { e.preventDefault(); all.at(n - 1)!.focus() } }}>
        {items.map(i => i && <button key={i.label} type="button" onClick={() => { list.current?.hidePopover(); i.run() }} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left hover:bg-suave max-md:min-h-11 [&_svg]:size-4.5 [&_svg]:shrink-0 ${i.bad ? 'text-ruim' : ''}`}>{i.icon}{i.label}</button>)}
      </div>
    </>
  )
}

// ---------- estados ----------
export const Loading = () => <div role="status" aria-label="Carregando" className="space-y-3 py-2">{[0, 1, 2, 3].map(n => <div key={n} className="h-14 animate-pulse rounded-lg bg-suave" style={{ opacity: 1 - n * 0.2 }} />)}</div>
export const Failed = ({ error, retry }: { error: ApiError; retry: () => void }) => <div className="py-6"><p className="font-semibold">{error.message}</p><button onClick={retry} className="botao botao-linha mt-3">Tentar de novo</button></div>
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="py-10 text-center"><p className="secao">{title}</p>{children && <div className="mx-auto mt-1.5 max-w-md text-cinza [&_.botao]:mt-4">{children}</div>}</div>

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3"><h1 className="titulo mr-auto">{title}</h1>{children}</header>
}
export function Tabs({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { id: string; name: string; count?: number }[]; label: string }) {
  return <div role="group" aria-label={label} className="fila-abas">{options.map(o => <button key={o.id} type="button" className="aba" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.name}{o.count !== undefined && <span className="num text-sm font-normal text-cinza">{o.count}</span>}</button>)}</div>
}
/** Lista comprida: mostra o começo e deixa pedir o resto. */
export function Long<T>({ items, first, children }: { items: T[]; first: number; children: (item: T, n: number) => ReactNode }) {
  const [limit, setLimit] = useState(first)
  return <>{items.slice(0, limit).map(children)}{items.length > limit && <button type="button" className="botao botao-linha mt-2 w-full" onClick={() => setLimit(limit + first * 2)}>Mostrar mais, faltam {items.length - limit}</button>}</>
}

export function Pages({ page, pages, total, onPage, one, more }: { page: number; pages: number; total: number; onPage: (n: number) => void; one: string; more: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-linha pt-3 text-cinza">
      <span className="num">{total} {total === 1 ? one : more}</span>
      {pages > 1 && <span className="flex items-center gap-2"><button className="botao botao-linha" disabled={page <= 1} onClick={() => onPage(page - 1)}>Anterior</button><span className="num">{page} de {pages}</span><button className="botao botao-linha" disabled={page >= pages} onClick={() => onPage(page + 1)}>Próxima</button></span>}
    </div>
  )
}
