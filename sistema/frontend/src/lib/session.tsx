import { createContext, useContext } from 'react'
import type { User } from './types'

export type Config = { demo: boolean; site_url: string }
export const Session = createContext<{ user: User; config: Config; leave: () => void }>(null!)
export const useSession = () => useContext(Session)
