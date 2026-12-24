import { Check } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** Janelinha presa a uma célula ou botão. Fecha ao clicar fora ou com Esc, e acompanha a célula se a tela rolar. */
export function Floating({ anchor, label, onClose, children, className = '' }: { anchor: Element; label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const closing = useRef(onClose)
  useEffect(() => { closing.current = onClose })
  useEffect(() => {
    const box = ref.current!
    const place = () => {
      const a = anchor.getBoundingClientRect()
      box.style.left = `${Math.max(8, Math.min(a.left, document.documentElement.clientWidth - box.offsetWidth - 8))}px`
      const below = innerHeight - a.bottom - 12, above = a.top - 12
      if (box.offsetHeight > below && above > below) { box.style.bottom = `${innerHeight - a.top + 4}px`; box.style.maxHeight = `${above}px` } else { box.style.top = `${a.bottom + 4}px`; box.style.maxHeight = `${below}px` }
    }
    box.showPopover()
    place()
    ;(box.querySelector<HTMLElement>('[aria-checked=true], input, button') ?? box).focus({ preventScroll: true })
    const toggled = (e: Event) => { if ((e as ToggleEvent).newState === 'closed') closing.current() }
    const scrolled = (e: Event) => { if (!box.contains(e.target as Node)) place() }
    box.addEventListener('toggle', toggled)
    document.addEventListener('scroll', scrolled, true)
    return () => { box.removeEventListener('toggle', toggled); document.removeEventListener('scroll', scrolled, true) }
  }, [anchor])
  return (
    <div ref={ref} popover="auto" role="menu" aria-label={label} className={`fixed inset-auto m-0 min-w-52 overflow-y-auto rounded-xl border border-borda bg-cartao p-1.5 text-tinta shadow-xl ${className}`}
      onKeyDown={e => {
        e.stopPropagation()
        const all = [...ref.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')], n = all.indexOf(document.activeElement as HTMLElement)
        if (e.key === 'ArrowDown') { e.preventDefault(); all[(n + 1) % all.length]?.focus() }
        if (e.key === 'ArrowUp') { e.preventDefault(); all.at(n - 1)?.focus() }
        if (e.key === 'Escape') { e.preventDefault(); ref.current!.hidePopover() }
      }}>{children}</div>
  )
}

export type Choice = { key: string; label: ReactNode; icon?: ReactNode; on?: boolean; bad?: boolean; line?: boolean; run: () => void }
export function PickList({ anchor, label, items, onClose }: { anchor: Element; label: string; items: (Choice | false | null | undefined)[]; onClose: () => void }) {
  return (
    <Floating anchor={anchor} label={label} onClose={onClose}>
      {items.map(i => i && <button key={i.key} type="button" role={i.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={i.on} onClick={() => { onClose(); i.run() }}
        className={`flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-suave focus-visible:bg-suave max-md:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0 ${i.bad ? 'text-ruim' : ''} ${i.line ? 'mt-1 border-t border-linha' : ''}`}>{i.icon}<span className="min-w-0 flex-1">{i.label}</span>{i.on && <Check />}</button>)}
    </Floating>
  )
}
