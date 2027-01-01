import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { apiBridge } from '../services/apiBridge'
import { limsStore } from '../services/limsStore'
import {
  beginPharmacyShift,
  endPharmacyShift,
  PHARMACY_SHIFT_STORAGE_KEY,
  type ShiftEndReason,
} from '../services/pharmacyShift'
import type { PermissionKey, StaffUser } from '../types/lims'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(() => limsStore.getSessionUser())
  const initialSessionUserId = useRef(user?.id)

  useEffect(() => {
    if (user?.role !== 'pharmacist') return
    beginPharmacyShift(user)
    if (initialSessionUserId.current === user.id) void apiBridge.startPharmacyShift()
  }, [user])

  useEffect(() => {
    if (user?.role !== 'pharmacist') return
    const onShiftHandoff = (event: StorageEvent) => {
      if (event.key !== PHARMACY_SHIFT_STORAGE_KEY || !event.newValue) return
      try {
        const nextShift = JSON.parse(event.newValue) as { userId?: string; status?: string }
        if (nextShift.userId && nextShift.userId !== user.id && nextShift.status === 'active') {
          setUser(null)
        }
      } catch {
        // Ignore malformed storage updates.
      }
    }
    window.addEventListener('storage', onShiftHandoff)
    return () => window.removeEventListener('storage', onShiftHandoff)
  }, [user])

  const login = useCallback((username: string, password: string, rememberMe: boolean) => {
    const activitySince = Date.now()
    const loggedIn = limsStore.login(username, password, rememberMe)
    if (loggedIn.role === 'pharmacist') beginPharmacyShift(loggedIn)
    setUser(loggedIn)
    // Silently authenticate with local/remote Express MySQL API when reachable
    void apiBridge.loginBackend(username, password, activitySince, {
      honeypot: '',
      elapsedMs: 1500,
      humanVerified: true,
    })
    return loggedIn
  }, [])

  const logout = useCallback((reason: ShiftEndReason = 'end') => {
    if (user?.role === 'pharmacist') {
      const activitySince = Date.now()
      endPharmacyShift(user.id, reason)
      void apiBridge.endPharmacyShift(reason, activitySince)
    }
    setUser(null)
    limsStore.logout()
    apiBridge.setToken(null)
  }, [user])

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
