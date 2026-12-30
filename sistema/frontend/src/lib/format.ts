export const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 })
export const amount = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
export const many = (n: number, one: string, more: string) => `${amount(n)} ${n === 1 ? one : more}`
const UNITS: Record<string, string> = { chapa: 'chapas', metro: 'metros', 'peça': 'peças', par: 'pares', lata: 'latas', litro: 'litros', rolo: 'rolos', caixa: 'caixas', hora: 'horas' }
export const withUnit = (n: number, unit: string) => `${amount(n)} ${n === 1 ? unit : UNITS[unit] ?? unit}`

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => isoDay(new Date())
const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00`)
export const addDays = (day: string, n: number) => { const d = noon(day); d.setDate(d.getDate() + n); return isoDay(d) }
export const daysUntil = (day: string) => Math.round((noon(day).getTime() - noon(today()).getTime()) / 864e5)
export const shortDay = (day: string) => {
  const d = noon(day), year = d.getFullYear() !== new Date().getFullYear() && Math.abs(daysUntil(day)) > 120
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).replace('.', '').replaceAll(' de ', ' ')
}
export const longDay = (day: string) => noon(day).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
export const weekDay = (day: string) => noon(day).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
export const monthName = (day: string) => noon(day).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
export const near = (day: string) => {
  const n = daysUntil(day)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n === -1) return 'ontem'
  if (n > 1 && n < 7) return `${weekDay(day)}, ${shortDay(day)}`
  return shortDay(day)
}
export const moment = (iso: string) => {
  const d = new Date(iso)
  return `${near(isoDay(d))}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}
export const since = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return `há ${minutes} min`
  if (minutes < 60 * 24) return `há ${Math.floor(minutes / 60)} h`
  return `há ${many(Math.floor(minutes / 1440), 'dia', 'dias')}`
}

/** Número digitado do jeito brasileiro: 1.234,50 ou 1234.5 */
export const readNumber = (text: string) => {
  const clean = text.replace(/[^\d,.-]/g, '')
  const n = Number(clean.includes(',') ? clean.replaceAll('.', '').replace(',', '.') : /^-?\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replaceAll('.', '') : clean)
  return Number.isFinite(n) ? n : 0
}

export const whatsapp = (phone: string, text = '') => {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  return `https://wa.me/${digits.length <= 11 ? '55' : ''}${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
export const fillMessage = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all)

/** Pessoa pelo primeiro nome, empresa pelo nome inteiro. */
export const firstName = (c: { name: string; kind: string }) => c.kind === 'company' ? c.name : c.name.split(' ')[0]

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const finds = (search: string, ...values: string[]) => { const text = plain(values.join(' ')); return plain(search).split(/\s+/).every(w => text.includes(w)) }

export const SOURCES: Record<string, string> = { whatsapp: 'WhatsApp', cortecloud: 'CorteCloud', site: 'Site', referral: 'Indicação', other: 'Outro' }
export const METHODS: Record<string, string> = { pix: 'Pix', cash: 'Dinheiro', card: 'Cartão', transfer: 'Transferência', other: 'Outro' }
export const CATEGORIES: Record<string, string> = { sheet: 'Chapas', edge: 'Fitas', hardware: 'Ferragens', other: 'Outros' }
export const STATUS: Record<string, string> = { quote: 'Orçamento', active: 'Em produção', delivered: 'Entregue', lost: 'Recusado' }
