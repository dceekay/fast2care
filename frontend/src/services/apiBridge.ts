import type { LabRequest, PatientRecord } from '../types/lims'
import { limsStore } from './limsStore'
import { opsStore } from './opsStore'
import { pharmacyDb } from './pharmacyDb'
import {
  applyServerPharmacyShift,
  type PharmacyShift,
  type ShiftEndReason,
} from './pharmacyShift'

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:3001'

const TOKEN_KEY = 'f2c_api_bearer_token_v1'

export type AdminNotification = {
  id: string
  type: 'low_stock' | 'high_sale' | string
  title: string
  body: string
  createdAt: string
}

export const apiBridge = {
  baseUrl: API_BASE,

  getToken(): string | null {
    try {
      return window.localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },

  setToken(token: string | null) {
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token)
      else window.localStorage.removeItem(TOKEN_KEY)
    } catch {
      // Ignore
    }
  },

  async checkHealth(): Promise<{ online: boolean; dbName?: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/health`, { method: 'GET' })
      if (!res.ok) return { online: false }
      const data = (await res.json()) as { status?: string; database?: string; dbName?: string }
      return {
        online: data.status === 'ok' && data.database === 'connected',
        dbName: data.dbName,
      }
    } catch {
      return { online: false }
    }
  },

  async loginBackend(
    username: string,
    password: string,
    activitySince = Date.now() - 30_000,
    botCheck?: { honeypot?: string; elapsedMs?: number; humanVerified?: boolean },
  ): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe: true, botCheck }),
      })
      if (!res.ok) return null
      const data = (await res.json()) as { token?: string; pharmacyShift?: PharmacyShift | null }
      if (data.token) {
        this.setToken(data.token)
        if (data.pharmacyShift) applyServerPharmacyShift(data.pharmacyShift)
        limsStore.markRecentShiftActivitySynced(activitySince)
        return data.token
      }
      return null
    } catch {
      return null
    }
  },

  async startPharmacyShift(activitySince = Date.now() - 10_000): Promise<PharmacyShift | null> {
    const token = this.getToken()
    if (!token) return null
    try {
      const res = await fetch(`${API_BASE}/api/pharmacy/shift/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return null
      const data = (await res.json()) as { shift?: PharmacyShift | null }
      if (data.shift) applyServerPharmacyShift(data.shift)
      limsStore.markRecentShiftActivitySynced(activitySince)
      return data.shift ?? null
    } catch {
      return null
    }
  },

  async getPharmacyShift(): Promise<PharmacyShift | null> {
    const token = this.getToken()
    if (!token) return null
    try {
      const res = await fetch(`${API_BASE}/api/pharmacy/shift`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return null
      const data = (await res.json()) as { shift?: PharmacyShift | null }
      if (data.shift) applyServerPharmacyShift(data.shift)
      return data.shift ?? null
    } catch {
      return null
    }
  },

  async recordPharmacyShiftActivity(): Promise<void> {
    const token = this.getToken()
    if (!token) return
    try {
      await fetch(`${API_BASE}/api/pharmacy/shift/activity`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch {
      // The local shift timestamp remains available offline.
    }
  },

  async endPharmacyShift(reason: ShiftEndReason, activitySince = Date.now() - 10_000): Promise<void> {
    const token = this.getToken()
    if (!token) return
    try {
      const res = await fetch(`${API_BASE}/api/pharmacy/shift/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      })
      if (res.ok) limsStore.markRecentShiftActivitySynced(activitySince)
    } catch {
      // The local shift and audit log remain available to sync after reconnecting.
    }
  },

  async getAdminNotifications(): Promise<AdminNotification[]> {
    const token = this.getToken()
    if (!token) return []
    try {
      const res = await fetch(`${API_BASE}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return []
      const data = (await res.json()) as { notifications?: AdminNotification[] }
      return Array.isArray(data.notifications) ? data.notifications : []
    } catch {
      return []
    }
  },

  async markAdminNotificationRead(id: string): Promise<boolean> {
    const token = this.getToken()
    if (!token) return false
    try {
      const res = await fetch(`${API_BASE}/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      return res.ok
    } catch {
      return false
    }
  },

  async syncPharmacyToMySql(): Promise<{ syncedMedicines: number; syncedSales: number }> {
    const token = this.getToken()
    if (!token) {
      throw new Error('Sign in while online first so your MySQL API token is active.')
    }
    const [medicines, sales, stockIntakes] = await Promise.all([
      pharmacyDb.listMedicines(),
      pharmacyDb.listSales(),
      pharmacyDb.listStockIntakes(),
    ])
    const res = await fetch(`${API_BASE}/api/pharmacy/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ medicines, sales, stockIntakes }),
    })
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(errBody.error || `Sync failed (HTTP ${res.status})`)
    }
    await pharmacyDb.markAllSynced()
    return (await res.json()) as { syncedMedicines: number; syncedSales: number }
  },

  async syncAuditToMySql(): Promise<{ syncedLogs: number; syncedVerdicts: number }> {
    const token = this.getToken()
    if (!token) {
      throw new Error('Sign in while online first so your MySQL API token is active.')
    }
    const logs = limsStore.listPendingActivityLogs()
    const verdicts = limsStore.listAuditRecords()
    const res = await fetch(`${API_BASE}/api/audit/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ logs, verdicts }),
    })
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(errBody.error || `Audit sync failed (HTTP ${res.status})`)
    }
    limsStore.markActivityLogsSynced(logs.map((log) => log.id))
    return (await res.json()) as { syncedLogs: number; syncedVerdicts: number }
  },

  getEventsStreamUrl(): string | null {
    const token = this.getToken()
    if (!token) return null
    return `${API_BASE}/api/events/stream?token=${encodeURIComponent(token)}`
  },

  async fetchRemoteLabRequests(): Promise<{
    requests: LabRequest[]
    pendingLabCount: number
    pendingRadiologyCount?: number
  } | null> {
    const token = this.getToken()
    if (!token) return null
    try {
      const res = await fetch(`${API_BASE}/api/lab/requests`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return null
      return (await res.json()) as {
        requests: LabRequest[]
        pendingLabCount: number
        pendingRadiologyCount?: number
      }
    } catch {
      return null
    }
  },

  async pushLabOrdersToMySql(patient: PatientRecord, orders: readonly LabRequest[]): Promise<void> {
    const token = this.getToken()
    if (!token || orders.length === 0) return
    try {
      await fetch(`${API_BASE}/api/lab/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          patient,
          orders: orders.map((o) => ({
            id: o.id,
            requestNumber: o.requestNumber,
            templateId: o.templateId,
            templateName: o.template.name,
            category: o.template.category,
            paymentMethod: o.paymentMethod,
            discountNgn: o.discountNgn,
            clinicalNotes: o.clinicalNotes,
            referringHospital: o.referringHospital,
            recordedBy: o.recordedBy,
          })),
        }),
      })
    } catch {
      // Offline fallback remains stored locally
    }
  },

  async markLabSampleCollectedRemote(requestId: string): Promise<void> {
    const token = this.getToken()
    if (!token) return
    try {
      await fetch(`${API_BASE}/api/lab/requests/${encodeURIComponent(requestId)}/collect`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch {
      // Offline fallback remains stored locally
    }
  },

  async saveLabResultsRemote(req: LabRequest): Promise<void> {
    const token = this.getToken()
    if (!token) return
    if (req.status !== 'in_progress' && req.status !== 'pending_approval' && req.status !== 'completed') {
      return
    }
    try {
      await fetch(`${API_BASE}/api/lab/requests/${encodeURIComponent(req.id)}/results`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          status: req.status,
          resultValues: req.resultValues,
          interpretation: req.interpretation,
          technicianNote: req.technicianNote,
          criticalAlerts: req.criticalAlerts,
          patientName: req.patient.fullName,
          templateName: req.template.name,
          requestNumber: req.requestNumber,
        }),
      })
    } catch {
      // Offline fallback remains stored locally
    }
  },

  async syncOpsToMySql(): Promise<{ syncedExpenses: number; syncedSupplies: number }> {
    const token = this.getToken()
    if (!token) return { syncedExpenses: 0, syncedSupplies: 0 }
    try {
      const expenses = opsStore.listExpenses()
      const supplies = opsStore.listSupplies()
      const res = await fetch(`${API_BASE}/api/ops/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ expenses, supplies }),
      })
      if (!res.ok) return { syncedExpenses: 0, syncedSupplies: 0 }
      opsStore.markExpensesSynced()
      return (await res.json()) as { syncedExpenses: number; syncedSupplies: number }
    } catch {
      return { syncedExpenses: 0, syncedSupplies: 0 }
    }
  },

  async syncAllToMySql(canSyncPharmacy: boolean): Promise<{
    syncedMedicines: number
    syncedSales: number
    syncedLogs: number
    syncedVerdicts: number
  }> {
    let syncedMedicines = 0
    let syncedSales = 0
    if (canSyncPharmacy && (await pharmacyDb.getPendingOutboxCount()) > 0) {
      const rx = await this.syncPharmacyToMySql()
      syncedMedicines = rx.syncedMedicines
      syncedSales = rx.syncedSales
    }
    if (opsStore.getPendingCount() > 0) {
      await this.syncOpsToMySql()
    }
    const audit = await this.syncAuditToMySql()
    return {
      syncedMedicines,
      syncedSales,
      syncedLogs: audit.syncedLogs,
      syncedVerdicts: audit.syncedVerdicts,
    }
  },
}
