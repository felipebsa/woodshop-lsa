import { Archive, Camera, Copy, Ellipsis, FileText, Link2, Pencil, Pin, PinOff, Printer, Trash2, TriangleAlert, Undo2, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { StepsBar, PaidBar } from '@/components/grid'
import { MemoForm, MemoLine, MemoNote } from '@/components/memos'
import { Due, reason, StateTag, Swatch, WhatsIcon } from '@/components/bits'
import { OrderForm } from '@/components/order-form'
import { OwnFields, SharedFields } from '@/components/own-fields'
import { complain, confirm, Failed, Field, FormModal, Loading, Menu, Modal, notify, NumberInput, Tabs } from '@/components/ui'
import { arrivedFromCustomer, attempt, finishStage, moveTo, put, resolveIssue, setPinned, setStatus, shrink, startStage, undoLast } from '@/lib/actions'
import { send, useGet } from '@/lib/api'
import { fillMessage, firstName, longDay, METHODS, moment, money, near, shortDay, since, SOURCES, today, whatsapp, withUnit } from '@/lib/format'
import { useSheet } from '@/lib/nav'
import { useSession } from '@/lib/session'
import type { OrderSheet as Order, Settings } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="border-t border-linha px-5 py-4"><div className="mb-2 flex min-h-8 items-center justify-between gap-3"><h3 className="secao">{title}</h3>{action}</div>{children}</section>
}

export function OrderSheet({ id }: { id: number }) {
  const sheet = useSheet()
  const { user } = useSession()
  const boss = user.role === 'manager'
  const { data: o, error, retry } = useGet<Order>(`/orders/${id}`)
  const settings = useGet<Settings>(boss ? '/settings' : null)
  const [form, setForm] = useState<'edit' | 'pay' | 'warn' | 'memo' | null>(null), [tab, setTab] = useState('resumo'), [photo, setPhoto] = useState<number | null>(null), [sending, setSending] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const columns = useWorkspace(boss).data?.columns ?? []
  if (!o) return <Modal side title={`Pedido #${id}`} onClose={sheet.close}><div className="p-5">{error ? <Failed error={error} retry={retry} /> : <Loading />}</div></Modal>

  const active = o.status === 'active', open = !o.shelf, owes = boss ? Math.max(0, o.price! - o.paid!) : 0
  const prefs = settings.data?.preferences
  const link = o.share_token ? `${location.origin}/acompanhar/${o.share_token}` : ''
  const talk = (template?: string) => template ? whatsapp(o.customer.phone, fillMessage(template, { cliente: firstName(o.customer), pedido: o.title, valor: money(o.price ?? 0), entrega: o.due_date ? shortDay(o.due_date) : 'a combinar', link })) : null
  const quoteLink = talk(prefs?.message_quote), readyLink = talk(prefs?.message_ready), trackLink = talk(prefs?.message_track)
  const place = o.address || o.customer.address, phone = whatsapp(o.customer.phone)
  const images = o.files.filter(f => f.mime.startsWith('image/')), documents = o.files.filter(f => !f.mime.startsWith('image/'))
  const close = () => setForm(null)
  // a gestão tem mais assuntos e vê um por vez; a oficina lê tudo corrido
  const on = (t: string) => !boss || tab === t

  async function upload(files: FileList | null) {
    if (!files?.length) return
    const list = [...files]
    try {
      for (const [n, file] of list.entries()) {
        setSending(list.length - n)
        const data = new FormData()
        data.append('file', await shrink(file))
        await send('POST', `/orders/${id}/files`, data)
      }
      notify(list.length > 1 ? `${list.length} arquivos anexados` : 'Arquivo anexado')
    } catch (e) { complain(e) }
    setSending(0)
    if (input.current) input.current.value = ''
  }
  const share = () => attempt(async () => {
    const after = await send<Order>('POST', `/orders/${id}/share?on=true`)
    try { await navigator.clipboard.writeText(`${location.origin}/acompanhar/${after.share_token}`); notify('Link copiado. Mostra só o andamento, sem valores.') } catch { notify('Link criado. Ele aparece em Detalhes.') }
  })
  const unshare = async () => { if (await confirm({ title: 'Desligar o link?', text: 'Quem já recebeu não consegue mais abrir. Depois dá para criar outro.', yes: 'Desligar' })) attempt(() => send('POST', `/orders/${id}/share?on=false`)) }
  async function finish() {
    if (o!.current!.user_id !== user.id && !(await confirm({ title: `${o!.current!.user ?? 'Outra pessoa'} está nesta etapa`, text: `Terminar ${o!.current!.name.toLowerCase()} no lugar de quem começou?`, yes: 'Terminar' }))) return
    finishStage(o!)
  }
  async function trash() {
    if (o!.started && active && !(await confirm({ title: 'Mandar para a lixeira?', text: 'A oficina já começou este pedido. O material usado não volta para o estoque.', yes: 'Mandar para a lixeira', bad: true }))) return
    if (await put('trash', [{ type: 'order', id }], o!.title)) sheet.close()
  }
  const approve = () => { if (o.due_date) setStatus(o, 'active'); else { notify('Escolha a data de entrega antes de aprovar'); setForm('edit') } }

  return (
    <Modal side title={<span className="num font-normal text-cinza">#{o.id}</span>} onClose={sheet.close} actions={boss && open && <>
      <button className="icone" aria-label="Editar" title="Editar" onClick={() => setForm('edit')}><Pencil /></button>
      <Menu label="Mais opções" icon={<Ellipsis />} items={[
        o.can_undo && { label: 'Desfazer o último passo', icon: <Undo2 />, run: () => { undoLast(o) } },
        active && !o.started && { label: o.pinned ? 'Voltar à ordem normal' : 'Passar na frente', icon: o.pinned ? <PinOff /> : <Pin />, run: () => { setPinned([id], !o.pinned) } },
        { label: 'Imprimir ficha', icon: <Printer />, run: () => { window.open(`/imprimir/${id}`, '_blank') } },
        (active || o.status === 'delivered') && { label: 'Link para o cliente acompanhar', icon: <Link2 />, run: () => { share() } },
        { label: 'Fazer uma cópia', icon: <Copy />, run: () => { attempt(async () => { const copy = await send<Order>('POST', `/orders/${id}/duplicate`); sheet.open('pedido', copy.id); notify('Cópia salva como orçamento') }) } },
        o.status === 'quote' && { label: 'O cliente não quis', icon: <X />, run: () => { setStatus(o, 'lost') } },
        o.status === 'delivered' && { label: 'Voltar para a produção', icon: <Undo2 />, run: () => { setStatus(o, 'active') } },
        { label: 'Arquivar', icon: <Archive />, run: async () => { if (active && !(await confirm({ title: 'Arquivar um pedido em produção?', text: 'Ele sai da fila da oficina. Dá para trazer de volta em Lixeira e arquivo.', yes: 'Arquivar' }))) return; if (await put('archive', [{ type: 'order', id }], o.title)) sheet.close() } },
        { label: 'Excluir', icon: <Trash2 />, bad: true, run: () => { trash() } },
      ]} />
    </>}>
      <div className="px-5 pb-5 pt-4">
        <h2 className="titulo break-words">{o.title}</h2>
        <p className="mt-1.5">{boss ? <button className="ligacao text-left" onClick={() => sheet.open('cliente', o.customer.id)}>{o.customer.name}</button> : o.customer.name}{o.customer.kind === 'company' && <span className="text-cinza">, serviço para empresa</span>}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2"><StateTag order={o} /><Due order={o} />{o.pinned && active && <span className="selo"><Pin className="size-3.5" />Na frente</span>}</div>
        {!open && <p className="mt-3 rounded-lg bg-suave px-3 py-2">Este pedido está {o.shelf === 'trash' ? 'na Lixeira' : 'no Arquivo'}. Para mudar, restaure por lá.</p>}
        {active && open && <p className="mt-3 text-cinza">{reason(o)}</p>}
        {o.issues.map(i => (
          <div key={i.id} className="mt-3 flex items-start gap-2 rounded-lg bg-ruim-suave py-1.5 pl-3 pr-1.5 text-ruim"><TriangleAlert className="mt-1.5 size-4 shrink-0" /><p className="min-w-0 flex-1 break-words py-1 font-medium">{i.text}</p>{boss && <button className="botao" onClick={() => resolveIssue(i.id)}>Resolver</button>}</div>
        ))}
        {open && <div className="mt-4 flex flex-wrap gap-2">
          {boss && o.status === 'quote' && <button className="botao botao-acao" onClick={approve}>Cliente aprovou</button>}
          {o.status === 'quote' && quoteLink && <a className="botao botao-linha" target="_blank" rel="noopener" href={quoteLink}><WhatsIcon />Enviar orçamento</a>}
          {boss && o.status === 'lost' && <button className="botao botao-acao" onClick={() => setStatus(o, 'quote')}>Reabrir orçamento</button>}
          {active && o.customer_material && !o.customer_material_arrived && <button className="botao botao-acao" onClick={() => arrivedFromCustomer(o, true)}>Material do cliente chegou</button>}
          {active && o.current && !o.current.started_at && (o.state === 'ready' || boss && o.state === 'waiting') && <button className={`botao ${o.state === 'ready' ? 'botao-acao max-sm:min-h-13 max-sm:w-full' : 'botao-linha'}`} onClick={() => startStage(o, boss)}>Começar {o.current.name.toLowerCase()}</button>}
          {active && o.current?.started_at && <button className="botao botao-acao max-sm:min-h-13 max-sm:w-full" onClick={finish}>Terminei {o.current.name.toLowerCase()}</button>}
          {boss && active && o.state === 'done' && <button className="botao botao-acao" onClick={() => setStatus(o, 'delivered')}>Cliente retirou</button>}
          {active && (o.state === 'done' || o.current?.is_delivery) && readyLink && <a className="botao botao-linha" target="_blank" rel="noopener" href={readyLink}><WhatsIcon />Avisar que está pronto</a>}
          {!boss && active && <button className="botao botao-linha" onClick={() => setForm('warn')}><TriangleAlert />Avisar problema</button>}
          {!boss && o.can_undo && <button className="botao botao-leve" onClick={() => undoLast(o)}><Undo2 />Desfazer último passo</button>}
        </div>}
        {!boss && <><SharedFields order={o} />{o.memos.length > 0 && <div className="mt-4 space-y-2">{o.memos.map(m => <MemoNote key={m.id} memo={m} />)}</div>}</>}
        {boss && active && tab === 'resumo' && <div className="mt-5 grid grid-cols-2 gap-6"><StepsBar order={o} /><button className="text-left" onClick={() => setTab('dinheiro')}><PaidBar order={o} /></button></div>}
      </div>
      {boss && <div className="sticky top-0 z-10 shrink-0 border-t border-linha bg-cartao px-4 py-1.5"><Tabs label="Partes do pedido" value={tab} onChange={setTab} options={[{ id: 'resumo', name: 'Resumo' }, { id: 'dinheiro', name: 'Dinheiro' }, { id: 'fotos', name: 'Fotos', ...(o.files.length ? { count: o.files.length } : {}) }, { id: 'detalhes', name: 'Detalhes' }]} /></div>}

      {boss && on('resumo') && <Section title="Recados para a oficina" action={open && <button className="botao botao-linha" onClick={() => setForm('memo')}>Deixar recado</button>}>
        {o.memos.map(m => <MemoLine key={m.id} memo={m} about={m.about === 'customer' ? `Em todos os pedidos de ${o.customer.name}` : undefined} />)}
        {!o.memos.length && <p className="text-cinza">O que você escrever aqui aparece no celular de quem faz este pedido.</p>}
      </Section>}

      {on('resumo') && <><Section title="Etapas">
        <ol>{o.stages.map((s, n) => (
          <li key={s.id} className="flex gap-3">
            <span aria-hidden className="flex flex-col items-center"><span className={`mt-1.5 size-3 shrink-0 rounded-full ${s.finished_at ? 'bg-acao' : s.started_at ? 'bg-laranja' : 'border-2 border-borda'}`} />{n < o.stages.length - 1 && <span className={`my-1 w-0.5 flex-1 rounded ${s.finished_at ? 'bg-acao' : 'bg-linha'}`} />}</span>
            <span className="min-w-0 flex-1 pb-3"><span className="font-semibold">{s.name}</span>{s.hours > 0 && <span className="num text-cinza">, {withUnit(s.hours, 'hora')}</span>}
              <span className="block text-cinza">{s.finished_at ? `${s.user ?? 'Alguém'} terminou ${moment(s.finished_at)}` : s.started_at ? `${s.user ?? 'Alguém'} começou ${moment(s.started_at)}` : o.current?.id === s.id ? 'A próxima' : 'Espera a etapa anterior'}</span></span>
            {boss && active && open && o.current?.id !== s.id && <button className="botao botao-leve" aria-label={`Passar o pedido para ${s.name}`} onClick={() => moveTo(o, { id: s.stage_id, name: s.name })}>Passar para cá</button>}
          </li>
        ))}</ol>
      </Section>

      {(o.materials.length > 0 || o.customer_material) && <Section title="Material">
        {o.customer_material && <p className="mb-2">{o.customer_material_arrived ? 'O material do cliente já chegou.' : 'O cliente vai trazer a chapa.'}{active && open && o.customer_material_arrived && !o.started && <> <button className="ligacao text-cinza" onClick={() => arrivedFromCustomer(o, false)}>Ainda não chegou</button></>}</p>}
        <ul>{o.materials.map(m => {
          const short = o.missing.find(x => x.material_id === m.material_id)
          return (
            <li key={m.material_id} className="item"><Swatch color={m.color} />
              <span className="min-w-0 flex-1"><button className="ligacao text-left" onClick={() => sheet.open('material', m.material_id)}>{m.name}</button>
                <span className={`block text-sm ${short ? 'font-medium text-alerta' : 'text-cinza'}`}>{short ? `Falta ${withUnit(short.quantity, short.unit)}${short.arrives_on ? `, chega ${near(short.arrives_on)}` : short.to_buy ? ', precisa comprar' : ', comprado e sem data'}` : m.used >= m.quantity ? 'Já saiu do estoque' : !active ? m.place : m.place ? `Tem no estoque, ${m.place}` : 'Tem no estoque'}</span></span>
              <span className="num font-semibold">{withUnit(m.quantity, m.unit)}</span></li>
          )
        })}</ul>
      </Section>}

      {o.checklist.length > 0 && <Section title="Lista de conferência">{o.checklist.map((t, n) => <label key={n} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={t.done} disabled={!open} onChange={e => attempt(() => send('POST', `/orders/${id}/checklist`, { index: n, done: e.target.checked }))} /><span className={t.done ? 'text-cinza line-through' : ''}>{t.text}</span></label>)}</Section>}
      {o.notes && <Section title="Sobre o móvel"><p className="whitespace-pre-wrap break-words">{o.notes}</p></Section>}

      </>}

      {on('fotos') && <Section title="Fotos e arquivos" action={open && <button className="botao botao-linha" disabled={!!sending} onClick={() => input.current?.click()}><Camera />{sending ? `Enviando ${sending}…` : 'Anexar'}</button>}>
        <input ref={input} type="file" hidden multiple accept="image/*,application/pdf" onChange={e => upload(e.target.files)} />
        {!o.files.length && <p className="text-cinza">Guarde aqui o plano de corte, as medidas e fotos do móvel pronto.</p>}
        {images.length > 0 && <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{images.map(f => <button key={f.id} onClick={() => setPhoto(f.id)} aria-label={`Abrir ${f.name}`} className="aspect-square overflow-hidden rounded-lg bg-suave"><img src={`/api/files/${f.id}`} alt="" loading="lazy" className="size-full object-cover" /></button>)}</div>}
        {documents.map(f => <div key={f.id} className="item"><FileText className="size-5 shrink-0 text-cinza" /><a href={`/api/files/${f.id}`} target="_blank" rel="noopener" className="ligacao min-w-0 flex-1 truncate">{f.name}</a>{boss && <button className="icone" aria-label={`Excluir ${f.name}`} onClick={() => put('trash', [{ type: 'file', id: f.id }], f.name)}><Trash2 /></button>}</div>)}
      </Section>}

      {boss && on('dinheiro') && <Section title="Dinheiro" action={open && <button className="botao botao-linha" onClick={() => setForm('pay')}>Registrar recebimento</button>}>
        <dl className="[&>div]:flex [&>div]:justify-between [&>div]:py-1">
          <div><dt>Preço</dt><dd className="num font-semibold">{money(o.price!)}</dd></div><div><dt>Recebido</dt><dd className="num">{money(o.paid!)}</dd></div>{owes > 0 && <div className="font-semibold"><dt>Falta receber</dt><dd className="num">{money(owes)}</dd></div>}
        </dl>
        {o.payments!.map(p => <div key={p.id} className="item py-1"><span className="flex-1">{METHODS[p.method]}, {shortDay(p.paid_on)}</span><span className="num">{money(p.amount)}</span><button className="icone" aria-label={`Excluir recebimento de ${money(p.amount)}`} onClick={() => put('trash', [{ type: 'payment', id: p.id }], 'Recebimento')}><Trash2 /></button></div>)}
        {o.costs && <details className="mt-2 border-t border-linha pt-2"><summary className="min-h-9 py-1.5 text-cinza">Custo e lucro previsto</summary><dl className="[&>div]:flex [&>div]:justify-between [&>div]:py-1">
          <div><dt>Material</dt><dd className="num">{money(o.costs.material)}</dd></div><div><dt>Mão de obra</dt><dd className="num">{money(o.costs.labor)}</dd></div>{o.costs.extra > 0 && <div><dt>Frete e terceiros</dt><dd className="num">{money(o.costs.extra)}</dd></div>}<div className="font-semibold"><dt>Lucro previsto</dt><dd className="num">{money(o.costs.profit)}</dd></div>
        </dl></details>}
      </Section>}

      {on('detalhes') && <>
      {boss && columns.length > 0 && open && <Section title="Suas colunas"><OwnFields key={o.id} order={o} columns={columns} /></Section>}
      <Section title="Detalhes"><dl className="space-y-2 [&_dd]:min-w-0 [&_dd]:break-words [&>div]:grid [&>div]:grid-cols-[7.5rem_1fr] [&>div]:gap-3 [&_dt]:text-cinza">
        <div><dt>Entrega</dt><dd>{o.due_date ? longDay(o.due_date) : 'Sem data'}</dd></div>
        {active && o.forecast && o.state !== 'done' && <div><dt>Previsão</dt><dd>{longDay(o.forecast)}</dd></div>}
        {place && <div><dt>Endereço</dt><dd><a className="ligacao" target="_blank" rel="noopener" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}>{place}</a></dd></div>}
        {o.customer.phone && <div><dt>Telefone</dt><dd>{phone ? <a className="ligacao" target="_blank" rel="noopener" href={phone}>{o.customer.phone}</a> : o.customer.phone}</dd></div>}
        <div><dt>Chegou por</dt><dd>{SOURCES[o.source]}{o.external_ref && `, nº ${o.external_ref}`}</dd></div>
        {boss && link && <div><dt>Link do cliente</dt><dd><a className="ligacao break-all" href={link} target="_blank" rel="noopener">{link}</a><span className="mt-1 flex flex-wrap gap-x-4">{trackLink && <a className="ligacao" target="_blank" rel="noopener" href={trackLink}>Enviar no WhatsApp</a>}<button className="ligacao text-cinza" onClick={unshare}>Desligar</button></span></dd></div>}
      </dl></Section>

      <details className="border-t border-linha px-5 py-4"><summary className="secao min-h-8">Histórico</summary><ul className="mt-2 space-y-2.5">{o.events.map(e => <li key={e.id} className="break-words">{e.text}<span className="block text-sm text-cinza">{e.user ? `${e.user}, ` : ''}{since(e.created_at)}</span></li>)}</ul></details>
      </>}

      {form === 'edit' && <OrderForm order={o} onClose={close} onSaved={close} />}
      {form === 'pay' && <PaymentForm id={id} owes={owes} onClose={close} />}
      {form === 'memo' && <MemoForm about={{ order: o }} onClose={close} />}
      {form === 'warn' && <IssueForm order={o} onClose={close} />}
      {photo && <PhotoViewer files={images} at={photo} boss={boss} onMove={setPhoto} onClose={() => setPhoto(null)} />}
    </Modal>
  )
}

export function PaymentForm({ id, owes, title, onClose }: { id: number; owes: number; title?: string; onClose: () => void }) {
  const [value, setValue] = useState(owes), [method, setMethod] = useState('pix'), [day, setDay] = useState(today())
  const half = Math.round(owes * 50) / 100
  return (
    <FormModal title="Registrar recebimento" onClose={onClose} onSave={async () => {
      const r = await send<{ payment_id: number }>('POST', `/orders/${id}/payments`, { amount: Math.round(value * 100) / 100, method, paid_on: day })
      notify(`${money(value)} registrados`, () => send('POST', '/shelf/trash', { items: [{ type: 'payment', id: r.payment_id }] }))
    }}>
      {title && <p className="text-cinza">{title}</p>}
      <Field label="Valor" hint={owes > 0 ? `Falta receber ${money(owes)}` : undefined}><NumberInput required prefix="R$" value={value} onChange={setValue} /></Field>
      {owes > 0 && <button type="button" className="botao botao-linha" onClick={() => setValue(half)}>Metade, {money(half)}</button>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Como pagou"><select className="campo" value={method} onChange={e => setMethod(e.target.value)}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Quando"><input required type="date" className="campo" value={day} max={today()} onChange={e => setDay(e.target.value)} /></Field>
      </div>
    </FormModal>
  )
}

export function IssueForm({ order, material, onClose }: { order?: { id: number; title: string }; material?: { id: number; name: string }; onClose: () => void }) {
  const [text, setText] = useState(material ? `${material.name} está acabando.` : ''), [blocks, setBlocks] = useState(false)
  return (
    <FormModal title="Avisar a gestão" save="Enviar aviso" onClose={onClose} onSave={async () => {
      await send('POST', '/issues', { order_id: order?.id ?? null, material_id: material?.id ?? null, text, blocks })
      notify('Aviso enviado para a gestão')
    }}>
      {(order ?? material) && <p className="text-cinza">Sobre {order?.title ?? material?.name}</p>}
      {!material && <div className="flex flex-wrap gap-2">{['Peça com defeito', 'Medida não bate', 'Máquina parada', 'Falta ferragem'].map(t => <button key={t} type="button" className="botao botao-linha" onClick={() => setText(v => v.includes(t) ? v : `${v.trim()} ${t}.`.trim())}>{t}</button>)}</div>}
      <Field label="O que aconteceu"><textarea required maxLength={500} className="campo" value={text} onChange={e => setText(e.target.value)} /></Field>
      {order && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={blocks} onChange={e => setBlocks(e.target.checked)} />O pedido precisa parar até resolver</label>}
    </FormModal>
  )
}

function PhotoViewer({ files, at, boss, onMove, onClose }: { files: Order['files']; at: number; boss: boolean; onMove: (id: number) => void; onClose: () => void }) {
  const n = files.findIndex(f => f.id === at), file = files[n]
  if (!file) return null
  return (
    <Modal wide title={file.name} onClose={onClose} actions={boss && <button className="icone" aria-label="Excluir foto" onClick={async () => { if (await put('trash', [{ type: 'file', id: file.id }], 'Foto')) onClose() }}><Trash2 /></button>}>
      <img src={`/api/files/${file.id}`} alt={file.name} className="max-h-[70dvh] w-full bg-suave object-contain" />
      <div className="flex items-center justify-between p-3 text-cinza"><button className="botao botao-linha" disabled={n === 0} onClick={() => onMove(files[n - 1].id)}>Anterior</button><span>{file.user && `${file.user}, `}{moment(file.created_at)}</span><button className="botao botao-linha" disabled={n === files.length - 1} onClick={() => onMove(files[n + 1].id)}>Próxima</button></div>
    </Modal>
  )
}
