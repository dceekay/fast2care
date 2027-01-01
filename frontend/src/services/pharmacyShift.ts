import type { StaffUser } from '../types/lims'
import { limsStore } from './limsStore'

const SHIFT_KEY = 'f2c_pharmacy_current_shift_v1'
const SHIFT_HISTORY_KEY = 'f2c_pharmacy_shift_history_v1'
const WELCOME_PREFIX = 'f2c_pharmacy_welcome_seen_v1:'
export const PHARMACY_SHIFT_STORAGE_KEY = SHIFT_KEY

export type ShiftEndReason = 'break' | 'end' | 'inactivity' | 'handoff'
export type PharmacyShift = {
  id: string
  userId: string
  fullName: string
  startedAt: string
  lastActiveAt: string
  status: 'active' | 'on_break' | 'closed'
  breakStartedAt?: string
  endedAt?: string
  endReason?: ShiftEndReason
}

function localDayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function readShift(): PharmacyShift | null {
  try {
    const raw = window.localStorage.getItem(SHIFT_KEY)
    if (!raw) return null
    const shift = JSON.parse(raw) as PharmacyShift
    return shift?.id && shift.userId ? shift : null
  } catch {
    return null
  }
}

function saveShift(shift: PharmacyShift) {
  try {
    window.localStorage.setItem(SHIFT_KEY, JSON.stringify(shift))
  } catch {
    // Keep the portal usable when local storage is unavailable.
  }
}

function appendHistory(shift: PharmacyShift) {
  try {
    const raw = window.localStorage.getItem(SHIFT_HISTORY_KEY)
    const parsed = raw ? (JSON.parse(raw) as PharmacyShift[]) : []
    const history = Array.isArray(parsed) ? parsed : []
    window.localStorage.setItem(SHIFT_HISTORY_KEY, JSON.stringify([shift, ...history].slice(0, 200)))
  } catch {
    // Shift closure should not block sign out.
  }
}

function closeCurrentShift(shift: PharmacyShift, reason: ShiftEndReason, at: Date) {
  const closed = { ...shift, status: 'closed' as const, endedAt: at.toISOString(), endReason: reason }
  saveShift(closed)
  appendHistory(closed)
  limsStore.logActivity({
    category: 'auth',
    severity: reason === 'inactivity' ? 'warning' : 'info',
    actorName: shift.fullName,
    actorRole: 'pharmacist',
    action: reason === 'handoff' ? 'Pharmacy Shift Handed Over' : 'Pharmacy Shift Ended',
    summary: `${shift.fullName}’s shift ended by ${reason} at ${at.toLocaleString('en-NG')}.`,
  })
  return closed
}

export function beginPharmacyShift(user: StaffUser, at = new Date()): PharmacyShift | null {
  if (user.role !== 'pharmacist') return null
  const prior = readShift()

  if (prior && prior.status !== 'closed') {
    if (prior.userId !== user.id) {
      closeCurrentShift(prior, 'handoff', at)
    } else if (
      localDayKey(new Date(prior.startedAt)) !== localDayKey(at) ||
      (prior.status === 'active' && at.getTime() - new Date(prior.lastActiveAt).getTime() > 30 * 60 * 1000)
    ) {
      closeCurrentShift(prior, 'inactivity', at)
    } else {
      const resumed = {
        ...prior,
        status: 'active' as const,
        lastActiveAt: at.toISOString(),
        breakStartedAt: undefined,
      }
      saveShift(resumed)
      if (prior.status === 'on_break') {
        limsStore.logActivity({
          category: 'auth',
          actorName: user.fullName,
          actorRole: user.role,
          action: 'Pharmacy Shift Resumed',
          summary: `${user.fullName} resumed the pharmacy shift at ${at.toLocaleString('en-NG')}.`,
        })
      }
      return resumed
    }
  }

  const shift: PharmacyShift = {
    id: `shift-${user.id}-${at.getTime().toString(36)}`,
    userId: user.id,
    fullName: user.fullName,
    startedAt: at.toISOString(),
    lastActiveAt: at.toISOString(),
    status: 'active',
  }
  saveShift(shift)
  limsStore.logActivity({
    category: 'auth',
    actorName: user.fullName,
    actorRole: user.role,
    action: 'Pharmacy Shift Started',
    summary: `${user.fullName} started a pharmacy shift at ${at.toLocaleString('en-NG')}.`,
  })
  return shift
}

export function getCurrentPharmacyShift(userId?: string) {
  const shift = readShift()
  return userId && shift?.userId !== userId ? null : shift
}

export function applyServerPharmacyShift(shift: PharmacyShift | null) {
  if (shift) saveShift(shift)
}

export function touchPharmacyShift(userId: string, at = new Date()) {
  const shift = readShift()
  if (!shift || shift.userId !== userId || shift.status !== 'active') return
  saveShift({ ...shift, lastActiveAt: at.toISOString() })
}

export function endPharmacyShift(userId: string, reason: ShiftEndReason, at = new Date()) {
  const shift = readShift()
  if (!shift || shift.userId !== userId || shift.status === 'closed') return
  if (reason === 'break') {
    const onBreak = { ...shift, status: 'on_break' as const, breakStartedAt: at.toISOString() }
    saveShift(onBreak)
    limsStore.logActivity({
      category: 'auth',
      actorName: shift.fullName,
      actorRole: 'pharmacist',
      action: 'Pharmacy Break Started',
      summary: `${shift.fullName} signed out for a break at ${at.toLocaleString('en-NG')}.`,
    })
    return
  }
  closeCurrentShift(shift, reason, at)
}

export function consumeDailyPharmacyWelcome(userId?: string, at = new Date()) {
  if (!userId) return false
  const key = `${WELCOME_PREFIX}${userId}`
  const today = localDayKey(at)
  try {
    if (window.localStorage.getItem(key) === today) return false
    window.localStorage.setItem(key, today)
  } catch {
    // The welcome may repeat when storage is disabled.
  }
  return true
}
