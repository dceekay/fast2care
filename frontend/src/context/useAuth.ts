import { createContext, useContext } from 'react'
import type { ShiftEndReason } from '../services/pharmacyShift'
import type { PermissionKey, StaffUser } from '../types/lims'

export type AuthContextValue = {
  user: StaffUser | null
  login: (username: string, password: string, rememberMe: boolean) => StaffUser
  logout: (reason?: ShiftEndReason) => void
  refreshUser: () => void
  hasPermission: (perm: PermissionKey | readonly PermissionKey[]) => boolean
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  login: () => {
    throw new Error('AuthProvider missing')
  },
  logout: () => {},
  refreshUser: () => {},
  hasPermission: () => false,
})

export function useAuth() {
  return useContext(AuthContext)
}
