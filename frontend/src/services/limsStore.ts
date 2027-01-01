import { SEED_FAST2CARE_TEMPLATES } from '../data/seedLabTemplates'
import { evaluateFieldValue } from '../utils/clinicalFlags'
import {
  DEFAULT_ROLE_PERMISSIONS,
  type ActivityCategory,
  type ActivityLogItem,
  type AuditRecord,
  type AuditVerdictStatus,
  type LabRequest,
  type LabRequestStatus,
  type LabTemplate,
  type PatientRecord,
  type PaymentMethod,
  type PermissionKey,
  type StaffRole,
  type StaffUser,
} from '../types/lims'

const STORAGE_KEYS = {
  users: 'f2c_lims_users_v1',
  session: 'f2c_lims_session_v1',
  templates: 'f2c_lims_templates_v1',
  patients: 'f2c_lims_patients_v1',
  requests: 'f2c_lims_requests_v1',
  syncQueue: 'f2c_offline_sync_queue_v1',
  activityLogs: 'f2c_activity_logs_v1',
  activityOutbox: 'f2c_activity_outbox_v1',
  auditRecords: 'f2c_audit_records_v1',
} as const

export const TEMPLATES_UPDATED_EVENT = 'f2c:templates-updated'
export const LIMS_DATA_UPDATED_EVENT = 'f2c:lims-updated'
export const NEW_NOTIFICATION_EVENT = 'f2c:new-notification'

export type SyncQueueItem = {
  id: string
  entity: 'patient' | 'lab_request' | 'template' | 'user'
  action: 'create' | 'update'
  recordId: string
  createdAt: string
}

type StoredUserRecord = StaffUser & {
  password: string
}

export type DemoAccountHint = {
  username: string
  password: string
  role: StaffRole
  fullName: string
}

const SEED_USERS: readonly StoredUserRecord[] = [
  {
    id: 'usr-admin-01',
    username: 'admin',
    password: 'fast2care123',
    fullName: 'General Manager (Admin)',
    phone: '0904 547 8249',
    role: 'admin',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.admin],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-reception-01',
    username: 'reception',
    password: 'fast2care123',
    fullName: 'Amina Sani (Reception)',
    phone: '0904 547 8249',
    role: 'reception',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.reception],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-scientist-01',
    username: 'scientist',
    password: 'fast2care123',
    fullName: 'MLS Ibrahim Musa',
    phone: '0813 416 3228',
    role: 'lab_scientist',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.lab_scientist],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-tech-01',
    username: 'tech',
    password: 'fast2care123',
    fullName: 'Zainab Abdullahi (Lab Tech)',
    phone: '0813 416 3228',
    role: 'lab_technician',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.lab_technician],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-radiology-01',
    username: 'radiologist',
    password: 'fast2care123',
    fullName: 'Dr. Hauwa Aliyu (Radiologist)',
    phone: '0904 547 8249',
    role: 'radiologist',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.radiologist],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-pharmacy-01',
    username: 'pharmacy',
    password: 'fast2care123',
    fullName: 'Pharm. Fatima Bello',
    phone: '0813 416 3228',
    role: 'pharmacist',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.pharmacist],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'usr-auditor-01',
    username: 'auditor',
    password: 'fast2care123',
    fullName: 'Mal. Kabir Danjuma (Auditor)',
    phone: '0904 547 8249',
    role: 'auditor',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.auditor],
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
] as const

export const DEMO_ACCOUNT_HINTS: readonly DemoAccountHint[] = SEED_USERS.map((u) => ({
  username: u.username,
  password: u.password,
  role: u.role,
  fullName: u.fullName,
}))

function toPublicUser(record: StoredUserRecord): StaffUser {
  const { password: _unused, ...publicUser } = record
  void _unused
  return publicUser
}

function readStoredUsers(): StoredUserRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.users)
    if (raw) {
      const parsed = JSON.parse(raw) as StoredUserRecord[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Sync default seeded staff accounts so strict RBAC updates apply automatically
        let changed = false
        for (const seed of SEED_USERS) {
          const existing = parsed.find((u) => u.username === seed.username)
          if (!existing) {
            parsed.push({ ...seed, permissions: [...seed.permissions] })
            changed = true
          } else if (existing.id === seed.id) {
            const expected = DEFAULT_ROLE_PERMISSIONS[existing.role]
            if (
              expected &&
              JSON.stringify([...existing.permissions].sort()) !==
                JSON.stringify([...expected].sort())
            ) {
              existing.permissions = [...expected]
              changed = true
            }
          }
        }
        if (changed) writeStoredUsers(parsed)
        return parsed
      }
    }
  } catch {
    // Fall back to seeded accounts
  }
  const initial = SEED_USERS.map((u) => ({ ...u, permissions: [...u.permissions] }))
  try {
    window.localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(initial))
  } catch {
    // Ignore storage quota errors
  }
  return initial
}

function writeStoredUsers(users: StoredUserRecord[]) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users))
  } catch {
    // Ignore storage quota errors
  }
}

function cloneTemplates(items: readonly LabTemplate[]): LabTemplate[] {
  return items.map((tpl) => ({
    ...tpl,
    fields: tpl.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })),
  }))
}

function readStoredTemplates(): LabTemplate[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.templates)
    if (raw) {
      const parsed = JSON.parse(raw) as LabTemplate[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        let changed = false
        // Upgrade previously-draft radiology seeds that are now active with official prices
        for (let i = 0; i < parsed.length; i += 1) {
          const curr = parsed[i]
          if (
            (curr.id === 'rad-chest-xray-report' || curr.id === 'rad-general-ultrasound-report') &&
            !curr.isActive &&
            curr.priceNgn === 0
          ) {
            const freshSeed = SEED_FAST2CARE_TEMPLATES.find((s) => s.id === curr.id)
            if (freshSeed) {
              parsed[i] = cloneTemplates([freshSeed])[0]
              changed = true
            }
          }
        }
        const known = new Set(parsed.map((template) => template.id))
        const additions = SEED_FAST2CARE_TEMPLATES.filter((template) => !known.has(template.id))
        if (additions.length > 0) {
          parsed.push(...cloneTemplates(additions))
          changed = true
        }
        if (changed) {
          window.localStorage.setItem(STORAGE_KEYS.templates, JSON.stringify(parsed))
        }
        return parsed
      }
    }
  } catch {
    // Fall back to official Fast2Care seed templates
  }
  const initial = cloneTemplates(SEED_FAST2CARE_TEMPLATES)
  try {
    window.localStorage.setItem(STORAGE_KEYS.templates, JSON.stringify(initial))
  } catch {
    // Ignore storage quota errors
  }
  return initial
}

function writeStoredTemplates(templates: LabTemplate[]) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.templates, JSON.stringify(templates))
    window.dispatchEvent(new Event(TEMPLATES_UPDATED_EVENT))
    window.dispatchEvent(new Event(LIMS_DATA_UPDATED_EVENT))
  } catch {
    // Ignore storage quota errors
  }
}

function enqueueOfflineSync(
  entity: SyncQueueItem['entity'],
  action: SyncQueueItem['action'],
  recordId: string,
) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.syncQueue)
    const queue: SyncQueueItem[] = raw ? (JSON.parse(raw) as SyncQueueItem[]) : []
    queue.push({
      id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity,
      action,
      recordId,
      createdAt: new Date().toISOString(),
    })
    window.localStorage.setItem(STORAGE_KEYS.syncQueue, JSON.stringify(queue.slice(-200)))
  } catch {
    // Ignore storage quota errors
  }
}

function buildSeedPatients(): PatientRecord[] {
  return [
    {
      id: 'pt-seed-01',
      mrn: 'F2C-PT-1001',
      fullName: 'Sadiq Abdullahi',
      gender: 'male',
      age: 29,
      phone: '0803 412 8821',
      address: 'Rijiyar Zaki, Kano',
      referringHospital: 'Walk-In Self Request',
      createdAt: '2026-12-28T07:45:00.000Z',
    },
    {
      id: 'pt-seed-02',
      mrn: 'F2C-PT-1002',
      fullName: 'Hafsat Muhammad',
      gender: 'female',
      age: 24,
      phone: '0814 509 3310',
      address: 'BUK New Site, Kano',
      referringHospital: 'BUK Clinic Referral',
      createdAt: '2026-12-28T08:05:00.000Z',
    },
  ]
}

function readStoredPatients(): PatientRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.patients)
    if (raw) {
      const parsed = JSON.parse(raw) as PatientRecord[]
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall back to seed patients
  }
  const initial = buildSeedPatients()
  try {
    window.localStorage.setItem(STORAGE_KEYS.patients, JSON.stringify(initial))
  } catch {
    // Ignore
  }
  return initial
}

function writeStoredPatients(patients: PatientRecord[]) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.patients, JSON.stringify(patients))
    window.dispatchEvent(new Event(LIMS_DATA_UPDATED_EVENT))
  } catch {
    // Ignore
  }
}

function buildSeedRequests(): LabRequest[] {
  const patients = readStoredPatients()
  const templates = readStoredTemplates()
  const fbc = templates.find((t) => t.id === 'fbc') ?? templates[0]
  const mp = templates.find((t) => t.id === 'mp-widal') ?? templates[0]
  const pt1 = patients[0]
  const pt2 = patients[1] ?? patients[0]

  if (!fbc || !mp || !pt1) return []

  return [
    {
      id: 'req-seed-8842',
      requestNumber: 'F2C-KN-8842',
      patientId: pt1.id,
      templateId: fbc.id,
      status: 'completed',
      paymentMethod: 'transfer',
      discountNgn: 0,
      clinicalNotes: 'Routine fatigue & wellness check',
      referringHospital: pt1.referringHospital,
      resultValues: {
        hb: 13.8,
        pcv: 42,
        wbc: 6.2,
        rbc: 4.8,
        platelets: 245,
        neutrophils: 58,
        lymphocytes: 34,
        monocytes: 5,
        eosinophils: 3,
        film_comment: 'Normocytic, normochromic red blood cells. Platelets adequate.',
      },
      interpretation: 'All haematology parameters are within normal adult reference limits.',
      technicianNote: '5-part automated analyzer QC passed.',
      criticalAlerts: [],
      recordedBy: 'Amina Sani (Reception)',
      preparedBy: 'Zainab Abdullahi (Lab Tech)',
      completedBy: 'MLS Ibrahim Musa',
      sampleCollectedAt: '2026-12-28T07:55:00.000Z',
      completedAt: '2026-12-28T09:15:00.000Z',
      createdAt: '2026-12-28T07:48:00.000Z',
      patient: pt1,
      template: fbc,
    },
    {
      id: 'req-seed-1094',
      requestNumber: 'F2C-KN-1094',
      patientId: pt2.id,
      templateId: mp.id,
      status: 'sample_collected',
      paymentMethod: 'cash',
      discountNgn: 500,
      clinicalNotes: '2-day fever & headache (BUK student discount applied)',
      referringHospital: pt2.referringHospital,
      resultValues: {},
      interpretation: '',
      technicianNote: '',
      criticalAlerts: [],
      recordedBy: 'Amina Sani (Reception)',
      preparedBy: null,
      completedBy: null,
      sampleCollectedAt: '2026-12-28T08:15:00.000Z',
      completedAt: null,
      createdAt: '2026-12-28T08:08:00.000Z',
      patient: pt2,
      template: mp,
    },
  ]
}

function readStoredRequests(): LabRequest[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.requests)
    if (raw) {
      const parsed = JSON.parse(raw) as LabRequest[]
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall back to seed requests
  }
  const initial = buildSeedRequests()
  try {
    window.localStorage.setItem(STORAGE_KEYS.requests, JSON.stringify(initial))
  } catch {
    // Ignore
  }
  return initial
}

function writeStoredRequests(requests: LabRequest[]) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.requests, JSON.stringify(requests))
    window.dispatchEvent(new Event(LIMS_DATA_UPDATED_EVENT))
  } catch {
    // Ignore
  }
}

type StoredSession = {
  userId: string
  expiresAt: number
}

export const limsStore = {
  getSessionUser(): StaffUser | null {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEYS.session) ??
        window.sessionStorage.getItem(STORAGE_KEYS.session)
      if (!raw) return null
      const session = JSON.parse(raw) as StoredSession
      if (!session?.userId || Date.now() > session.expiresAt) {
        this.logout()
        return null
      }
      const user = readStoredUsers().find((u) => u.id === session.userId && u.isActive)
      return user ? toPublicUser(user) : null
    } catch {
      return null
    }
  },

  login(username: string, password: string, rememberMe: boolean): StaffUser {
    const cleanUser = username.trim().toLowerCase()
    const match = readStoredUsers().find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === password,
    )
    if (!match) {
      throw new Error('Incorrect username or password. Please check and try again.')
    }
    if (!match.isActive) {
      throw new Error('This staff account is disabled. Please contact the Admin.')
    }
    const ttlMs = rememberMe ? 5 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000
    const session: StoredSession = {
      userId: match.id,
      expiresAt: Date.now() + ttlMs,
    }
    const payload = JSON.stringify(session)
    window.localStorage.removeItem(STORAGE_KEYS.session)
    window.sessionStorage.removeItem(STORAGE_KEYS.session)
    if (rememberMe) {
      window.localStorage.setItem(STORAGE_KEYS.session, payload)
    } else {
      window.sessionStorage.setItem(STORAGE_KEYS.session, payload)
    }
    this.logActivity({
      category: 'auth',
      actorName: match.fullName,
      actorRole: match.role,
      action: 'Staff Sign In',
      summary: `${match.fullName} (@${match.username}) signed into the portal.`,
    })
    return toPublicUser(match)
  },

  logout(): void {
    window.localStorage.removeItem(STORAGE_KEYS.session)
    window.sessionStorage.removeItem(STORAGE_KEYS.session)
  },

  listUsers(): StaffUser[] {
    return readStoredUsers().map(toPublicUser)
  },

  createUser(input: {
    username: string
    password: string
    fullName: string
    phone: string
    role: StaffRole
    permissions?: PermissionKey[]
  }): StaffUser {
    const users = readStoredUsers()
    const cleanUsername = input.username.trim().toLowerCase()
    if (!cleanUsername || cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters.')
    }
    if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      throw new Error(`Username "${cleanUsername}" is already taken.`)
    }
    if (input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.')
    }
    const record: StoredUserRecord = {
      id: `usr-${Date.now().toString(36)}`,
      username: cleanUsername,
      password: input.password,
      fullName: input.fullName.trim() || cleanUsername,
      phone: input.phone.trim(),
      role: input.role,
      permissions: input.permissions?.length
        ? [...input.permissions]
        : [...DEFAULT_ROLE_PERMISSIONS[input.role]],
      isActive: true,
      createdAt: new Date().toISOString(),
    }
    users.push(record)
    writeStoredUsers(users)
    const actor = this.getSessionUser()
    this.logActivity({
      category: 'staff',
      actorName: actor?.fullName ?? 'Admin',
      actorRole: actor?.role ?? 'admin',
      action: 'Staff Created',
      summary: `Created account @${record.username} (${record.fullName}) with role ${record.role}.`,
    })
    return toPublicUser(record)
  },

  updateUser(
    id: string,
    patch: Partial<Pick<StaffUser, 'fullName' | 'phone' | 'role' | 'permissions' | 'isActive'>>,
  ): StaffUser {
    const users = readStoredUsers()
    const idx = users.findIndex((u) => u.id === id)
    if (idx === -1) throw new Error('Staff account not found.')
    users[idx] = { ...users[idx], ...patch }
    writeStoredUsers(users)
    const actor = this.getSessionUser()
    this.logActivity({
      category: 'staff',
      actorName: actor?.fullName ?? 'Admin',
      actorRole: actor?.role ?? 'admin',
      action: 'Staff Updated',
      summary: `Updated account @${users[idx].username} (${users[idx].role}, ${users[idx].isActive ? 'Active' : 'Disabled'}).`,
    })
    return toPublicUser(users[idx])
  },

  listTemplates(): LabTemplate[] {
    return readStoredTemplates()
  },

  updateTemplatePrice(id: string, nextPriceNgn: number, actor: StaffUser | null): LabTemplate {
    if (!actor || !actor.permissions.includes('users.manage')) {
      throw new Error('Only Admin accounts can change test prices.')
    }
    const cleanPrice = Math.round(Number(nextPriceNgn))
    if (!Number.isFinite(cleanPrice) || cleanPrice < 0) {
      throw new Error('Please enter a valid Naira price (0 or higher).')
    }
    const templates = readStoredTemplates()
    const idx = templates.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error('Lab template not found.')
    const prevPrice = templates[idx].priceNgn
    templates[idx] = {
      ...templates[idx],
      priceNgn: cleanPrice,
      updatedAt: new Date().toISOString(),
    }
    writeStoredTemplates(templates)
    this.logActivity({
      category: 'pricing',
      severity: 'warning',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Lab Price Changed',
      summary: `${templates[idx].name} price updated from ₦${prevPrice.toLocaleString('en-NG')} to ₦${cleanPrice.toLocaleString('en-NG')}.`,
      amountNgn: cleanPrice,
    })
    return templates[idx]
  },

  saveTemplate(
    input: Omit<LabTemplate, 'createdAt' | 'updatedAt'> & {
      createdAt?: string
      updatedAt?: string
    },
    actor: StaffUser | null,
  ): LabTemplate {
    if (!actor || !actor.permissions.includes('lab.templates')) {
      throw new Error('You do not have permission to edit lab templates.')
    }
    const canEditPrice = actor.permissions.includes('users.manage')
    const templates = readStoredTemplates()
    const now = new Date().toISOString()
    const existingIdx = templates.findIndex((t) => t.id === input.id)

    if (existingIdx >= 0) {
      const existing = templates[existingIdx]
      const priceNgn = canEditPrice
        ? Math.max(0, Math.round(Number(input.priceNgn) || 0))
        : existing.priceNgn
      const updated: LabTemplate = {
        ...existing,
        ...input,
        priceNgn,
        updatedAt: now,
      }
      templates[existingIdx] = updated
      writeStoredTemplates(templates)
      return updated
    }

    const created: LabTemplate = {
      ...input,
      id: input.id.trim() || `tpl-${Date.now().toString(36)}`,
      priceNgn: canEditPrice ? Math.max(0, Math.round(Number(input.priceNgn) || 0)) : 0,
      createdAt: now,
      updatedAt: now,
    }
    templates.unshift(created)
    writeStoredTemplates(templates)
    return created
  },

  resetTemplatesToDefault(actor: StaffUser | null): LabTemplate[] {
    if (!actor || !actor.permissions.includes('users.manage')) {
      throw new Error('Only Admin accounts can reset default templates and prices.')
    }
    const fresh = cloneTemplates(SEED_FAST2CARE_TEMPLATES)
    writeStoredTemplates(fresh)
    return fresh
  },

  listPatients(): PatientRecord[] {
    return readStoredPatients()
  },

  createPatient(input: {
    fullName: string
    gender: PatientRecord['gender']
    age: number | null
    phone: string
    address: string
    referringHospital: string
  }): PatientRecord {
    const patients = readStoredPatients()
    const nextNum = 1001 + patients.length
    const record: PatientRecord = {
      id: `pt-${Date.now().toString(36)}`,
      mrn: `F2C-PT-${nextNum}`,
      fullName: input.fullName.trim(),
      gender: input.gender,
      age: input.age,
      phone: input.phone.trim(),
      address: input.address.trim() || 'Rijiyar Zaki, Kano',
      referringHospital: input.referringHospital.trim() || 'Walk-In Self Request',
      createdAt: new Date().toISOString(),
    }
    patients.unshift(record)
    writeStoredPatients(patients)
    enqueueOfflineSync('patient', 'create', record.id)
    return record
  },

  listRequests(): LabRequest[] {
    return readStoredRequests()
  },

  findRequestByCode(codeOrId: string): LabRequest | null {
    const clean = codeOrId.trim().toUpperCase()
    if (!clean) return null
    return (
      readStoredRequests().find(
        (r) => r.requestNumber.toUpperCase() === clean || r.id.toUpperCase() === clean,
      ) ?? null
    )
  },

  createLabOrders(input: {
    patient: PatientRecord
    templateIds: readonly string[]
    paymentMethod: PaymentMethod
    discountNgn: number
    clinicalNotes: string
    referringHospital: string
    actor: StaffUser
  }): LabRequest[] {
    const templates = readStoredTemplates()
    const requests = readStoredRequests()
    const now = new Date().toISOString()
    const created: LabRequest[] = []
    const perOrderDiscount =
      input.templateIds.length > 0 ? Math.round(input.discountNgn / input.templateIds.length) : 0

    for (const tplId of input.templateIds) {
      const tpl = templates.find((t) => t.id === tplId)
      if (!tpl) continue
      const suffix = String(Math.floor(1000 + Math.random() * 8999))
      const req: LabRequest = {
        id: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        requestNumber: `F2C-KN-${suffix}`,
        patientId: input.patient.id,
        templateId: tpl.id,
        status: 'pending',
        paymentMethod: input.paymentMethod,
        discountNgn: Math.min(tpl.priceNgn, Math.max(0, perOrderDiscount)),
        clinicalNotes: input.clinicalNotes.trim(),
        referringHospital: input.referringHospital.trim() || input.patient.referringHospital,
        resultValues: {},
        interpretation: '',
        technicianNote: '',
        criticalAlerts: [],
        recordedBy: input.actor.fullName,
        preparedBy: null,
        completedBy: null,
        sampleCollectedAt: null,
        completedAt: null,
        createdAt: now,
        patient: input.patient,
        template: tpl,
      }
      requests.unshift(req)
      created.push(req)
      enqueueOfflineSync('lab_request', 'create', req.id)
    }

    writeStoredRequests(requests)
    const labCreated = created.filter((r) => r.template.category !== 'Radiology')
    const radCreated = created.filter((r) => r.template.category === 'Radiology')
    if (labCreated.length > 0) {
      const labNet = labCreated.reduce((sum, r) => sum + Math.max(0, r.template.priceNgn - r.discountNgn), 0)
      this.logActivity({
        category: 'lab',
        actorName: input.actor.fullName,
        actorRole: input.actor.role,
        action: 'Lab Order Created',
        summary: `Booked ${labCreated.length} lab test(s) for ${input.patient.fullName} (${input.paymentMethod.toUpperCase()}).`,
        amountNgn: labNet,
      })
    }
    if (radCreated.length > 0) {
      const radNet = radCreated.reduce((sum, r) => sum + Math.max(0, r.template.priceNgn - r.discountNgn), 0)
      this.logActivity({
        category: 'radiology',
        actorName: input.actor.fullName,
        actorRole: input.actor.role,
        action: 'Radiology Scan Ordered',
        summary: `Booked ${radCreated.length} scan(s) for ${input.patient.fullName} (${input.paymentMethod.toUpperCase()}).`,
        amountNgn: radNet,
      })
    }
    return created
  },

  markSampleCollected(requestId: string, actor: StaffUser): LabRequest {
    const requests = readStoredRequests()
    const idx = requests.findIndex((r) => r.id === requestId)
    if (idx === -1) throw new Error('Order not found.')
    const updated: LabRequest = {
      ...requests[idx],
      status: 'sample_collected',
      sampleCollectedAt: new Date().toISOString(),
      preparedBy: requests[idx].preparedBy ?? actor.fullName,
    }
    const isRadiology = updated.template.category === 'Radiology'
    requests[idx] = updated
    writeStoredRequests(requests)
    enqueueOfflineSync('lab_request', 'update', updated.id)
    this.logActivity({
      category: isRadiology ? 'radiology' : 'lab',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: isRadiology ? 'Scan Started' : 'Sample Collected',
      summary: `${isRadiology ? 'Imaging scan started' : 'Sample collected'} for ${updated.requestNumber} (${updated.patient.fullName}).`,
    })
    return updated
  },

  saveLabResults(input: {
    requestId: string
    resultValues: Record<string, string | number | boolean>
    interpretation: string
    technicianNote: string
    mode: 'draft' | 'submit_for_approval' | 'approve_and_sign'
    actor: StaffUser
  }): LabRequest {
    const requests = readStoredRequests()
    const idx = requests.findIndex((r) => r.id === input.requestId)
    if (idx === -1) throw new Error('Order not found.')
    const existing = requests[idx]
    const isRadiology = existing.template.category === 'Radiology'
    const canApproveOrder = isRadiology
      ? input.actor.permissions.includes('radiology.approve')
      : input.actor.permissions.includes('lab.approve')

    if (input.mode === 'approve_and_sign' && !canApproveOrder) {
      throw new Error(
        isRadiology
          ? 'Only an authorized Radiologist or Admin can approve & sign radiology reports.'
          : 'Only an authorized Lab Scientist (MLS) or Admin can approve & sign lab reports.',
      )
    }

    const alerts: string[] = []
    for (const field of existing.template.fields) {
      const evalRes = evaluateFieldValue(input.resultValues[field.key], field.referenceRange, {
        low: field.criticalLow,
        high: field.criticalHigh,
      })
      if (
        evalRes.level === 'low' ||
        evalRes.level === 'high' ||
        evalRes.level === 'critical' ||
        evalRes.level === 'abnormal'
      ) {
        alerts.push(`${field.label}: ${String(input.resultValues[field.key])} (${evalRes.label})`)
      }
    }

    let nextStatus: LabRequestStatus = 'in_progress'
    let completedBy = existing.completedBy
    let completedAt = existing.completedAt

    if (input.mode === 'submit_for_approval') {
      nextStatus = 'pending_approval'
    } else if (input.mode === 'approve_and_sign') {
      nextStatus = 'completed'
      completedBy = input.actor.fullName
      completedAt = new Date().toISOString()
    }

    const updated: LabRequest = {
      ...existing,
      status: nextStatus,
      resultValues: { ...input.resultValues },
      interpretation: input.interpretation.trim(),
      technicianNote: input.technicianNote.trim(),
      criticalAlerts: alerts,
      preparedBy: existing.preparedBy ?? input.actor.fullName,
      sampleCollectedAt: existing.sampleCollectedAt ?? new Date().toISOString(),
      completedBy,
      completedAt,
    }

    requests[idx] = updated
    writeStoredRequests(requests)
    enqueueOfflineSync('lab_request', 'update', updated.id)
    if (input.mode === 'draft' || input.mode === 'approve_and_sign' || input.mode === 'submit_for_approval') {
      this.logActivity({
        category: isRadiology ? 'radiology' : 'lab',
        severity: alerts.some((alert) => alert.includes('CRITICAL')) ? 'flag' : alerts.length > 0 ? 'warning' : 'info',
        actorName: input.actor.fullName,
        actorRole: input.actor.role,
        action: input.mode === 'approve_and_sign'
          ? isRadiology ? 'Radiology Report Signed' : 'Report Signed'
          : input.mode === 'submit_for_approval'
            ? isRadiology ? 'Submitted for Radiologist Approval' : 'Submitted for MLS Approval'
            : 'Results Draft Saved',
        summary: `${updated.requestNumber} · ${updated.template.name} for ${updated.patient.fullName}${alerts.length > 0 ? ` (${alerts.length} flagged value(s))` : ''}.`,
      })
    }
    return updated
  },

  getPendingSyncCount(): number {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.syncQueue)
      const parsed = raw ? (JSON.parse(raw) as SyncQueueItem[]) : []
      return Array.isArray(parsed) ? parsed.length : 0
    } catch {
      return 0
    }
  },

  logActivity(input: {
    category: ActivityCategory
    severity?: ActivityLogItem['severity']
    actorName: string
    actorRole: string
    action: string
    summary: string
    amountNgn?: number
  }): ActivityLogItem {
    const entry: ActivityLogItem = {
      id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      category: input.category,
      severity: input.severity ?? 'info',
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      summary: input.summary,
      amountNgn: input.amountNgn,
      createdAt: new Date().toISOString(),
    }
    try {
      const existing = this.listActivityLogs()
      const next = [entry, ...existing].slice(0, 500)
      window.localStorage.setItem(STORAGE_KEYS.activityLogs, JSON.stringify(next))
      const pending = this.getPendingActivityLogIds()
      if (!pending.includes(entry.id)) {
        window.localStorage.setItem(STORAGE_KEYS.activityOutbox, JSON.stringify([...pending, entry.id].slice(-500)))
      }
      window.dispatchEvent(new Event(LIMS_DATA_UPDATED_EVENT))
      window.dispatchEvent(new CustomEvent<ActivityLogItem>(NEW_NOTIFICATION_EVENT, { detail: entry }))
    } catch {
      // Ignore
    }
    return entry
  },

  listActivityLogs(): ActivityLogItem[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.activityLogs)
      if (raw) {
        const parsed = JSON.parse(raw) as ActivityLogItem[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // Fall back to starter log
    }
    return [
      {
        id: 'act-seed-01',
        category: 'lab',
        severity: 'info',
        actorName: 'MLS Ibrahim Musa',
        actorRole: 'lab_scientist',
        action: 'Report Signed',
        summary: 'Approved & signed F2C-KN-8842 (Full Blood Count for Sadiq Abdullahi)',
        amountNgn: 4000,
        createdAt: '2026-12-28T09:15:00.000Z',
      },
      {
        id: 'act-seed-02',
        category: 'lab',
        severity: 'info',
        actorName: 'Amina Sani (Reception)',
        actorRole: 'reception',
        action: 'Lab Order Created',
        summary: 'Booked F2C-KN-1094 (MP & Widal) with ₦500 BUK student discount',
        amountNgn: 2500,
        createdAt: '2026-12-28T08:08:00.000Z',
      },
    ]
  },

  getPendingActivityLogIds(): string[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.activityOutbox)
      if (raw !== null) {
        const parsed = JSON.parse(raw) as string[]
        return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
      }
      const existingIds = this.listActivityLogs().map((log) => log.id)
      window.localStorage.setItem(STORAGE_KEYS.activityOutbox, JSON.stringify(existingIds))
      return existingIds
    } catch {
      return []
    }
  },

  getPendingActivityLogCount(): number {
    return this.getPendingActivityLogIds().length
  },

  listPendingActivityLogs(): ActivityLogItem[] {
    const pendingIds = new Set(this.getPendingActivityLogIds())
    return this.listActivityLogs().filter((log) => pendingIds.has(log.id))
  },

  markActivityLogsSynced(ids: readonly string[]) {
    if (ids.length === 0) return
    const synced = new Set(ids)
    const remaining = this.getPendingActivityLogIds().filter((id) => !synced.has(id))
    try {
      window.localStorage.setItem(STORAGE_KEYS.activityOutbox, JSON.stringify(remaining))
    } catch {
      // Keep queued logs available for another sync attempt.
    }
  },

  markRecentShiftActivitySynced(sinceMs: number) {
    const serverManagedActions = new Set([
      'Staff Sign In',
      'Pharmacy Shift Started',
      'Pharmacy Shift Resumed',
      'Pharmacy Break Started',
      'Pharmacy Shift Ended',
      'Pharmacy Shift Handed Over',
      'Pharmacy Shift Auto-Closed',
    ])
    const ids = this.listPendingActivityLogs()
      .filter((log) => Date.parse(log.createdAt) >= sinceMs && serverManagedActions.has(log.action))
      .map((log) => log.id)
    this.markActivityLogsSynced(ids)
  },

  listAuditRecords(): AuditRecord[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.auditRecords)
      if (raw) {
        const parsed = JSON.parse(raw) as AuditRecord[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // Ignore
    }
    return []
  },

  saveAuditVerdict(input: {
    targetType: AuditRecord['targetType']
    targetId: string
    targetLabel: string
    status: AuditVerdictStatus
    expectedQty?: number
    countedQty?: number
    note: string
    actor: StaffUser
  }): AuditRecord {
    if (!input.actor.permissions.includes('audit.review')) {
      throw new Error('Only Auditors or Admins can record audit verifications.')
    }
    const variance =
      input.expectedQty !== undefined && input.countedQty !== undefined
        ? input.countedQty - input.expectedQty
        : undefined
    const record: AuditRecord = {
      id: `aud-${Date.now().toString(36)}`,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      status: input.status,
      expectedQty: input.expectedQty,
      countedQty: input.countedQty,
      variance,
      note: input.note.trim() || (input.status === 'verified' ? 'Confirmed authentic & accurate' : 'Discrepancy flagged for Admin review'),
      auditorName: input.actor.fullName,
      createdAt: new Date().toISOString(),
    }
    const records = this.listAuditRecords().filter(
      (r) => !(r.targetType === input.targetType && r.targetId === input.targetId),
    )
    records.unshift(record)
    try {
      window.localStorage.setItem(STORAGE_KEYS.auditRecords, JSON.stringify(records))
    } catch {
      // Ignore
    }
    this.logActivity({
      category: 'audit',
      severity: input.status === 'flagged' ? 'flag' : 'info',
      actorName: input.actor.fullName,
      actorRole: input.actor.role,
      action: input.status === 'flagged' ? 'Audit Discrepancy Flagged' : 'Audit Verified Real',
      summary: `${input.targetLabel}: ${record.note}${variance !== undefined && variance !== 0 ? ` (Variance: ${variance > 0 ? '+' : ''}${variance})` : ''}`,
    })
    return record
  },
}
