import { useCallback, useEffect, useSyncExternalStore } from 'react'

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly fields: string[] = []) { super(message) }
}

type Entry = { data?: unknown; error?: ApiError; loading: boolean; watchers: Set<() => void>; version: object }
const cache = new Map<string, Entry>()
let onExpired = () => {}
export const whenExpired = (fn: () => void) => { onExpired = fn }

export async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    const form = body instanceof FormData
    response = await fetch(`/api${path}`, { method, headers: body === undefined || form ? undefined : { 'Content-Type': 'application/json' }, body: form ? body : body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError('Sem conexão. Confira a internet e tente de novo.', 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') onExpired()
    throw new ApiError(typeof data?.detail === 'string' ? data.detail : 'Algo deu errado. Tente de novo.', response.status, data?.fields)
  }
  return data as T
}

async function load(path: string) {
  const entry = cache.get(path)!
  if (entry.loading) return
  entry.loading = true
  try {
    entry.data = await call('GET', path)
    entry.error = undefined
  } catch (e) {
    entry.error = e as ApiError
  }
  entry.loading = false
  entry.version = {}
  entry.watchers.forEach(w => w())
}

/** Lê da API e mantém atualizado: a cada 20 s, ao voltar para a tela e depois de qualquer mudança feita aqui. */
export function useGet<T>(path: string | null): { data?: T; error?: ApiError; retry: () => void } {
  if (path && !cache.has(path)) cache.set(path, { loading: false, watchers: new Set(), version: {} })
  const entry = path ? cache.get(path)! : null
  const watch = useCallback((w: () => void) => { entry?.watchers.add(w); return () => entry?.watchers.delete(w) }, [entry])
  useSyncExternalStore(watch, () => entry?.version ?? null)
  useEffect(() => { if (path) load(path) }, [path])
  return { data: entry?.data as T | undefined, error: entry?.data === undefined ? entry?.error : undefined, retry: () => path && load(path) }
}

export async function refresh() {
  for (const [path, entry] of cache) if (!entry.watchers.size) cache.delete(path)
  // quem já estava carregando pode ter lido antes da mudança: espera e lê de novo
  await Promise.all([...cache].map(async ([path, entry]) => { while (entry.loading) await new Promise(r => setTimeout(r, 40)); await load(path) }))
}

/** Uma mudança, seguida da leitura de tudo o que está na tela. */
export async function send<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const result = await call<T>(method, path, body)
  await refresh()
  return result
}

export const forgetAll = () => cache.clear()

const tick = () => { if (document.visibilityState === 'visible') cache.forEach((entry, path) => entry.watchers.size && load(path)) }
setInterval(tick, 20_000)
document.addEventListener('visibilitychange', tick)
