export type Role = 'manager' | 'worker'
export type User = { id: number; name: string; login: string; role: Role; active: boolean }
export type StageStep = { id: number; stage_id: number; name: string; is_delivery: boolean; hours: number; started_at: string | null; finished_at: string | null; user: string | null; user_id: number | null }
export type Missing = { material_id: number; name: string; unit: string; color: string; quantity: number; to_buy: number; arrives_on: string | null }
export type Status = 'quote' | 'active' | 'delivered' | 'lost'
export type State = 'doing' | 'ready' | 'waiting' | 'paused' | 'done' | null
export type Risk = '' | 'late' | 'risk' | 'soon'
export type Seen = { id: number; name: string; at: string }
export type Memo = { id: number; text: string; user: string | null; created_at: string; seen: Seen[] }
export type CellValue = string | number | boolean | null
export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'choice' | 'check'
export type OwnColumn = { key: string; name: string; type: ColumnType; options: string[]; workshop: boolean }
export type NumberId = 'late' | 'active' | 'waiting' | 'ready' | 'week' | 'quotes' | 'to_receive' | 'issues'
export type BlockId = 'urgent' | 'doing' | 'next' | 'week' | 'buy' | 'quotes' | 'owing' | 'done' | 'memos'
export type Workspace = { columns: OwnColumn[]; order: string[]; hidden: string[]; home: { numbers: NumberId[]; blocks: BlockId[] } }
export type Card = {
  id: number; title: string; status: Status; due_date: string | null; pinned: boolean; started: boolean
  customer: { id: number; name: string; kind: 'person' | 'company' }
  stages: StageStep[]; current: StageStep | null
  customer_material: boolean; customer_material_arrived: boolean; colors: string[]
  issues: { id: number; text: string; blocks: boolean }[]
  created_at: string; delivered_at: string | null; shelf: string | null
  state: State; risk: Risk; forecast: string | null; start_by: string | null; missing: Missing[]
  memos: (Memo & { about: 'order' | 'customer' })[]
  price?: number; paid?: number; custom?: Record<string, CellValue>
}
export type OrderMaterial = { material_id: number; name: string; unit: string; color: string; category: Category; place: string; quantity: number; used: number; unit_price?: number }
export type Service = { name: string; unit: string; quantity: number; price: number }
export type Pricing = { mode: 'project' | 'table'; margin: number; extra: number | string; services: Service[] }
export type Task = { text: string; done: boolean }
export type OrderSheet = Card & {
  customer: { id: number; name: string; kind: 'person' | 'company'; phone: string; address: string }
  source: string; external_ref: string; address: string; notes: string; checklist: Task[]; can_undo: boolean
  fields: { key: string; name: string; type: ColumnType; value: CellValue | undefined }[]
  materials: OrderMaterial[]
  files: { id: number; name: string; mime: string; user: string | null; created_at: string }[]
  events: { id: number; text: string; user: string | null; created_at: string }[]
  payments?: { id: number; amount: number; method: string; paid_on: string }[]
  pricing?: Pricing; costs?: { material: number; labor: number; extra: number; profit: number }; share_token?: string | null
}
export type Category = 'sheet' | 'edge' | 'hardware' | 'other'
export type Material = { id: number; name: string; category: Category; unit: string; stock: number; min_stock: number; color: string; place: string; shelf: string | null; price?: number; supplier?: string; reserved?: number; coming?: number; to_buy?: number }
export type Purchase = { id: number; material_id: number; name: string; unit: string; color: string; quantity: number; supplier: string; expected_on: string | null; arrived_at: string | null; created_at: string }
export type MaterialSheet = Material & {
  orders: { id: number; title: string; customer: string; due_date: string | null; quantity: number; short: number }[]
  coming: Purchase[]
  moves: { id: number; quantity: number; reason: string; created_at: string; user: string | null; order: { id: number; title: string } | null }[]
}
export type ToBuy = Material & { for_orders: number; for_minimum: number; buy_by: string | null; orders: { id: number; title: string; customer: string }[] }
export type Offcut = { id: number; material_id: number; name: string; color: string; width: number; height: number; place: string; used_at: string | null; created_at: string }
export type Customer = { id: number; name: string; kind: 'person' | 'company'; phone: string; address: string; notes: string; shelf: string | null; orders: number; active: number; total: number; owes: number }
export type Issue = { id: number; text: string; blocks: boolean; user: string | null; created_at: string; order: { id: number; title: string; customer: string } | null; material: { id: number; name: string } | null }
export type Stage = { id: number; name: string; hours_per_day: number; is_delivery: boolean }
export type Preferences = {
  work_days: number[]; hour_price: number | string; margin: number; waste: number; services: { name: string; unit: string; price: number | string }[]
  prices_are_examples: boolean; message_quote: string; message_ready: string; message_track: string
}
export type Settings = { preferences: Preferences; stages: Stage[]; demo: boolean }
export type Overview = {
  today: string; orders: Card[]; issues: Issue[]; to_buy: { id: number; name: string; unit: string; color: string; quantity: number; buy_by: string | null; orders: number }[]
  quiet_quotes: Card[]; owing: Card[]; to_receive: number; quotes: number
}
export type ShelfRow = { type: string; id: number; name: string; detail: string; orders: number; shelved_at: string }
