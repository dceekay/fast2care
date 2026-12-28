import { useCallback, useState, type ReactNode } from 'react'
import { apiBridge } from '../services/apiBridge'
import { limsStore } from '../services/limsStore'
import type { PermissionKey, StaffUser } from '../types/lims'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(() => limsStore.getSessionUser())

  const login = useCallback((username: string, password: string, rememberMe: boolean) => {
    const loggedIn = limsStore.login(username, password, rememberMe)
    setUser(loggedIn)
    // Silently authenticate with local/remote Express MySQL API when reachable
    void apiBridge.loginBackend(username, password)
    return loggedIn
  }, [])

  const logout = useCallback(() => {
    limsStore.logout()
    apiBridge.setToken(null)
    setUser(null)
  }, [])

  const refreshUser = useCallback(() => {
    setUser(limsStore.getSessionUser())
  }, [])

  const hasPermission = useCallback(
    (perm: PermissionKey | readonly PermissionKey[]) => {
      if (!user) return false
      if (Array.isArray(perm)) {
        return perm.some((p) => user.permissions.includes(p))
      }
      return user.permissions.includes(perm as PermissionKey)
    },
    [user],
  )

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshUser, hasPermission }}>
      {children}
    </AuthContext.Provider>
  )
}
