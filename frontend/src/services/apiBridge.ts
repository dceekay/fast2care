import { limsStore } from './limsStore'
import { pharmacyDb } from './pharmacyDb'

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:3001'

const TOKEN_KEY = 'f2c_api_bearer_token_v1'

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

  async loginBackend(username: string, password: string): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe: true }),
      })
      if (!res.ok) return null
      const data = (await res.json()) as { token?: string }
      if (data.token) {
        this.setToken(data.token)
        return data.token
      }
      return null
    } catch {
      return null
    }
  },

  async syncPharmacyToMySql(): Promise<{ syncedMedicines: number; syncedSales: number }> {
    const token = this.getToken()
    if (!token) {
      throw new Error('Sign in while online first so your MySQL API token is active.')
    }
    const [medicines, sales] = await Promise.all([
      pharmacyDb.listMedicines(),
      pharmacyDb.listSales(),
    ])
    const res = await fetch(`${API_BASE}/api/pharmacy/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ medicines, sales }),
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
    const logs = limsStore.listActivityLogs()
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
    return (await res.json()) as { syncedLogs: number; syncedVerdicts: number }
  },

  async syncAllToMySql(canSyncPharmacy: boolean): Promise<{
    syncedMedicines: number
    syncedSales: number
    syncedLogs: number
    syncedVerdicts: number
  }> {
    let syncedMedicines = 0
    let syncedSales = 0
    if (canSyncPharmacy) {
      const rx = await this.syncPharmacyToMySql()
      syncedMedicines = rx.syncedMedicines
      syncedSales = rx.syncedSales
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
