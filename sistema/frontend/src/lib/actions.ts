// O que se faz com um pedido, igual em todas as telas: sempre com aviso e, quando dá, com Desfazer.
import { complain, confirm, notify } from '@/components/ui'
import { ApiError, send } from './api'
import { near } from './format'
import type { Card, OrderSheet } from './types'

type Item = { type: 'order' | 'customer' | 'material' | 'offcut' | 'payment' | 'file'; id: number }

export async function attempt(run: () => Promise<unknown>) {
  try { await run(); return true } catch (e) { complain(e); return false }
}

const undoStep = (id: number) => () => send('POST', `/orders/${id}/undo`)

/** Tenta; se faltar material, explica e deixa a gestão decidir. */
async function withForce(path: string, body: object, boss: boolean) {
  try { await send('POST', path, body) } catch (e) {
    if (!(boss && e instanceof ApiError && e.status === 409 && /material/i.test(e.message))) throw e
    if (!(await confirm({ title: 'Começar mesmo assim?', text: `${e.message} O combinado é começar só com tudo completo. O que falta continua na lista de compras.`, yes: 'Começar mesmo assim' }))) return false
    await send('POST', path, { ...body, force: true })
  }
  return true
}

export const startStage = (o: Card, boss: boolean) => attempt(async () => {
  if (await withForce(`/orders/${o.id}/start`, {}, boss)) notify(`${o.current!.name} começou: ${o.title}`, undoStep(o.id))
})
export const finishStage = (o: Card) => attempt(async () => {
  const after = await send<OrderSheet>('POST', `/orders/${o.id}/finish`)
  notify(after.status === 'delivered' ? `${o.title} foi entregue` : after.current ? `${o.title} vai para ${after.current.name.toLowerCase()}` : `${o.title} está pronto`, undoStep(o.id))
})
export const moveTo = (o: Card, stage: { id: number; name: string } | null) => attempt(async () => {
  if (await withForce(`/orders/${o.id}/move`, { stage_id: stage?.id ?? null }, true)) notify(`${o.title}: ${stage ? stage.name.toLowerCase() : 'pronto'}`, undoStep(o.id))
})
/** Muda a entrega de um pedido. O que volta da API é como estava: serve para o Desfazer. */
export const setDue = (o: Card, day: string) => attempt(async () => {
  const before = await send<unknown[]>('POST', '/orders/cells', { changes: [{ id: o.id, due_date: day }] })
  notify(`${o.title}: entrega ${near(day)}`, before.length ? () => send('POST', '/orders/cells', { changes: before }) : undefined)
})
export const undoLast = (o: Card) => attempt(async () => { await undoStep(o.id)(); notify('Último passo desfeito') })

const DONE = { active: 'foi para a produção', quote: 'voltou para orçamento', delivered: 'foi entregue', lost: 'foi marcado como recusado' }
export const setStatus = (o: Card, status: keyof typeof DONE) => attempt(async () => {
  await send('POST', `/orders/${o.id}/status`, { status })
  notify(`${o.title} ${DONE[status]}`, undoStep(o.id))
})
export const setPinned = (ids: number[], pinned: boolean) => attempt(async () => {
  const before = await send<{ id: number; pinned: boolean }[]>('POST', '/orders/bulk', { ids, pinned })
  const changed = before.filter(b => b.pinned !== pinned).map(b => b.id)
  notify(pinned ? (ids.length > 1 ? `${ids.length} pedidos passaram na frente` : 'O pedido passou na frente') : 'Voltou para a ordem normal da fila',
    changed.length ? () => send('POST', '/orders/bulk', { ids: changed, pinned: !pinned }) : undefined)
})

/** Tira de uso, com Desfazer. Nada é apagado de verdade aqui. */
export const put = (where: 'archive' | 'trash', items: Item[], name: string) => attempt(async () => {
  await send('POST', `/shelf/${where}`, { items })
  notify(`${name}: ${where === 'archive' ? 'no Arquivo' : 'na Lixeira'}`, () => send('POST', '/shelf/restore', { items }))
})
export const arrivedFromCustomer = (o: Card, arrived: boolean) => attempt(async () => {
  await send('POST', `/orders/${o.id}/customer-material?arrived=${arrived}`)
  notify(arrived ? 'Material do cliente recebido' : 'Material do cliente ainda não chegou', () => send('POST', `/orders/${o.id}/customer-material?arrived=${!arrived}`))
})
export const resolveIssue = (id: number) => attempt(async () => {
  await send('POST', `/issues/${id}/resolve`)
  notify('Aviso resolvido', () => send('POST', `/issues/${id}/resolve?resolved=false`))
})

/** Foto de celular tem vários MB: diminui antes de enviar. */
export async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height))
    if (scale === 1 && file.size < 1_500_000 && /jpeg|png|webp/.test(file.type)) return file
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) })
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.85))
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }) : file
  } catch { return file }
}
