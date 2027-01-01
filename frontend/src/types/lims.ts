export type StaffRole =
  | 'admin'
  | 'reception'
  | 'lab_scientist'
  | 'lab_technician'
  | 'radiologist'
  | 'pharmacist'
  | 'auditor'

export type PermissionKey =
  | 'reception.read'
  | 'reception.create'
  | 'lab.read'
  | 'lab.create'
  | 'lab.result'
  | 'lab.approve'
  | 'lab.templates'
  | 'radiology.read'
  | 'radiology.result'
  | 'radiology.approve'
  | 'pharmacy.read'
  | 'pharmacy.dispense'
  | 'audit.review'
  | 'users.manage'

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Admin / Manager',
  reception: 'Reception Desk',
  lab_scientist: 'Lab Scientist (MLS)',
  lab_technician: 'Lab Technician',
  radiologist: 'Radiologist / Sonologist',
  pharmacist: 'Pharmacist',
  auditor: 'Auditor (Oversight)',
}

export const ALL_PERMISSIONS: readonly {
  key: PermissionKey
  label: string
  group: string
}[] = [
  { key: 'reception.read', label: 'View patients & reception queue', group: 'Reception' },
  { key: 'reception.create', label: 'Register walk-in & returning patients', group: 'Reception' },
  { key: 'lab.read', label: 'View laboratory queue', group: 'Laboratory' },
  { key: 'lab.create', label: 'Create lab test orders & receipts', group: 'Reception' },
  { key: 'lab.result', label: 'Collect samples & enter lab results', group: 'Laboratory' },
  { key: 'lab.approve', label: 'Approve & sign final lab reports (MLS)', group: 'Laboratory' },
  { key: 'lab.templates', label: 'Create & edit lab report templates', group: 'Lab Studio' },
  { key: 'radiology.read', label: 'View radiology & imaging queue', group: 'Radiology' },
  { key: 'radiology.result', label: 'Perform scans & enter radiology findings', group: 'Radiology' },
  { key: 'radiology.approve', label: 'Finalize & sign radiology reports', group: 'Radiology' },
  { key: 'pharmacy.read', label: 'View pharmacy stock & prescriptions', group: 'Pharmacy' },
  { key: 'pharmacy.dispense', label: 'Dispense medicines & update stock', group: 'Pharmacy' },
  { key: 'audit.review', label: 'Audit transactions, verify stock & flag discrepancies', group: 'Audit' },
  { key: 'users.manage', label: 'Manage staff accounts & role access', group: 'Admin' },
] as const

export const DEFAULT_ROLE_PERMISSIONS: Record<StaffRole, readonly PermissionKey[]> = {
  admin: [
    'reception.read',
    'reception.create',
    'lab.read',
    'lab.create',
    'lab.result',
    'lab.approve',
    'lab.templates',
    'radiology.read',
    'radiology.result',
    'radiology.approve',
    'pharmacy.read',
    'pharmacy.dispense',
    'audit.review',
    'users.manage',
  ],
  reception: ['reception.read', 'reception.create', 'lab.create'],
  lab_scientist: ['lab.read', 'lab.result', 'lab.approve', 'lab.templates'],
  lab_technician: ['lab.read', 'lab.result'],
  radiologist: ['radiology.read', 'radiology.result', 'radiology.approve'],
  pharmacist: ['pharmacy.read', 'pharmacy.dispense'],
  auditor: ['audit.review'],
}

export type StaffUser = {
  id: string
  username: string
  fullName: string
  phone: string
  role: StaffRole
  permissions: PermissionKey[]
  isActive: boolean
  createdAt: string
}

export type PatientRecord = {
  id: string
  mrn: string
  fullName: string
  gender: 'male' | 'female' | 'other'
  age: number | null
  phone: string
  address: string
  referringHospital: string
  createdAt: string
}

export type TemplateFormType =
  | 'numeric_table'
  | 'categorical_panel'
  | 'mixed_report'
  | 'narrative_report'

export type TemplateFieldType = 'text' | 'number' | 'select' | 'textarea' | 'section'

export type LabTemplateField = {
  key: string
  label: string
  type: TemplateFieldType
  unit?: string
  referenceRange?: string
  criticalLow?: number
  criticalHigh?: number
  options?: string[]
  required?: boolean
  placeholder?: string
}

export type LabTemplate = {
  id: string
  code: string
  name: string
  category: string
  formType: TemplateFormType
  specimen: string
  reportTitle: string
  priceNgn: number
  turnaroundTime: string
  fields: LabTemplateField[]
  notes: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type LabRequestStatus =
  | 'pending'
  | 'sample_collected'
  | 'in_progress'
  | 'pending_approval'
  | 'completed'
  | 'cancelled'

export type PaymentMethod = 'cash' | 'card' | 'transfer'

export type LabRequest = {
  id: string
  requestNumber: string
  patientId: string
  templateId: string
  status: LabRequestStatus
  paymentMethod: PaymentMethod
  discountNgn: number
  clinicalNotes: string
  referringHospital: string
  resultValues: Record<string, string | number | boolean>
  interpretation: string
  technicianNote: string
  criticalAlerts: string[]
  recordedBy: string
  preparedBy: string | null
  completedBy: string | null
  sampleCollectedAt: string | null
  completedAt: string | null
  createdAt: string
  patient: PatientRecord
  template: LabTemplate
}

export type ActivityCategory =
  | 'auth'
  | 'lab'
  | 'radiology'
  | 'pharmacy'
  | 'inventory'
  | 'pricing'
  | 'audit'
  | 'staff'
  | 'users'

export type ActivityLogItem = {
  id: string
  category: ActivityCategory
  severity: 'info' | 'warning' | 'flag'
  actorName: string
  actorRole: string
  action: string
  summary: string
  amountNgn?: number
  createdAt: string
}

export type AuditVerdictStatus = 'verified' | 'flagged'

export type AuditRecord = {
  id: string
  targetType: 'pharmacy_sale' | 'lab_request' | 'inventory_stock'
  targetId: string
  targetLabel: string
  status: AuditVerdictStatus
  expectedQty?: number
  countedQty?: number
  variance?: number
  note: string
  auditorName: string
  createdAt: string
}

export function getDefaultPortalRoute(role: StaffRole): string {
  switch (role) {
    case 'admin':
      return '/portal/dashboard'
    case 'reception':
      return '/portal/reception'
    case 'lab_scientist':
    case 'lab_technician':
      return '/portal/laboratory'
    case 'radiologist':
      return '/portal/radiology'
    case 'pharmacist':
      return '/portal/pharmacy'
    case 'auditor':
      return '/portal/audit'
  }
}
