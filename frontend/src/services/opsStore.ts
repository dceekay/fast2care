import type { PaymentMethod, StaffUser } from '../types/lims'
import { limsStore } from './limsStore'

export type ExpenseCategory =
  | 'Fuel & Generator'
  | 'Food & Welfare'
  | 'Pharmacy Restock'
  | 'Lab & Clinic Supplies'
  | 'Utilities & Internet'
  | 'Maintenance & Repairs'
  | 'Cleaning & Waste'
  | 'Transport & Dispatch'
  | 'Salaries & Allowance'
  | 'Other'

export type SupplyCategory =
  | 'Lab Consumables'
  | 'Safety & Waste'
  | 'Pharmacy Packaging'
  | 'Cleaning & Hygiene'
  | 'Office & Printing'
  | 'Other'

export type FacilityDepartment =
  | 'Laboratory'
  | 'Radiology'
  | 'Pharmacy'
  | 'Reception'
  | 'General Facility'

export type ExpenseRecord = {
  id: string
  voucherNo: string
  date: string // YYYY-MM-DD
  category: ExpenseCategory
  title: string
  reason: string
  amountNgn: number
  paymentMethod: PaymentMethod
  paidTo: string
  recordedBy: string
  syncStatus: 'pending' | 'synced'
  createdAt: string
}

export type SupplyItem = {
  id: string
  code: string
  name: string
  category: SupplyCategory
  department: FacilityDepartment
  unit: string
  stockQty: number
  reorderLevel: number
  unitCostNgn: number
  lastRestockedAt: string
  updatedAt: string
}

export type SupplyMovement = {
  id: string
  supplyId: string
  supplyName: string
  unit: string
  type: 'in' | 'out'
  qty: number
  previousQty: number
  newQty: number
  date: string // YYYY-MM-DD
  department: FacilityDepartment
  reason: string
  unitCostNgn: number
  totalCostNgn: number
  actorName: string
  createdAt: string
}

const KEYS = {
  expenses: 'f2c_ops_expenses_v1',
  supplies: 'f2c_ops_supplies_v1',
  movements: 'f2c_ops_supply_movements_v1',
} as const

export const OPS_DATA_UPDATED_EVENT = 'f2c:ops-updated'

const SEED_SUPPLIES: readonly SupplyItem[] = [
  {
    id: 'sup-gloves',
    code: 'SUP-001',
    name: 'Latex Examination Gloves (Medium/Large)',
    category: 'Lab Consumables',
    department: 'Laboratory',
    unit: 'Box (100s)',
    stockQty: 14,
    reorderLevel: 5,
    unitCostNgn: 6500,
    lastRestockedAt: '2026-12-20',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'sup-syringes-5ml',
    code: 'SUP-002',
    name: '5ml Disposable Syringes & Needles',
    category: 'Lab Consumables',
    department: 'Laboratory',
    unit: 'Pack (100s)',
    stockQty: 12,
    reorderLevel: 4,
    unitCostNgn: 5800,
    lastRestockedAt: '2026-12-20',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'sup-waste-bin',
    code: 'SUP-003',
    name: 'Biohazard Medical Waste Bin & Sharp Box (15L)',
    category: 'Safety & Waste',
    department: 'General Facility',
    unit: 'Piece',
    stockQty: 6,
    reorderLevel: 2,
    unitCostNgn: 4500,
    lastRestockedAt: '2026-12-15',
    updatedAt: '2026-12-15T09:00:00.000Z',
  },
  {
    id: 'sup-edta-tubes',
    code: 'SUP-004',
    name: 'EDTA Blood Collection Bottles (Purple Top)',
    category: 'Lab Consumables',
    department: 'Laboratory',
    unit: 'Pack (100s)',
    stockQty: 9,
    reorderLevel: 3,
    unitCostNgn: 7200,
    lastRestockedAt: '2026-12-22',
    updatedAt: '2026-12-22T09:00:00.000Z',
  },
  {
    id: 'sup-cotton-spirit',
    code: 'SUP-005',
    name: 'Absorbent Cotton Wool & Methylated Spirit',
    category: 'Lab Consumables',
    department: 'Laboratory',
    unit: 'Roll / Bottle',
    stockQty: 10,
    reorderLevel: 4,
    unitCostNgn: 2200,
    lastRestockedAt: '2026-12-22',
    updatedAt: '2026-12-22T09:00:00.000Z',
  },
  {
    id: 'sup-ultrasound-gel',
    code: 'SUP-006',
    name: 'Ultrasound Transmission Gel (5L Gallon)',
    category: 'Lab Consumables',
    department: 'Radiology',
    unit: 'Gallon',
    stockQty: 3,
    reorderLevel: 2,
    unitCostNgn: 9500,
    lastRestockedAt: '2026-12-18',
    updatedAt: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'sup-dispensing-bags',
    code: 'SUP-007',
    name: 'Pharmacy Dispensing Envelopes & Nylon Bags',
    category: 'Pharmacy Packaging',
    department: 'Pharmacy',
    unit: 'Bundle (500s)',
    stockQty: 8,
    reorderLevel: 3,
    unitCostNgn: 3000,
    lastRestockedAt: '2026-12-24',
    updatedAt: '2026-12-24T09:00:00.000Z',
  },
  {
    id: 'sup-a4-paper',
    code: 'SUP-008',
    name: 'A4 Printing Paper & Thermal Receipt Rolls',
    category: 'Office & Printing',
    department: 'Reception',
    unit: 'Ream / Pack',
    stockQty: 7,
    reorderLevel: 3,
    unitCostNgn: 6200,
    lastRestockedAt: '2026-12-24',
    updatedAt: '2026-12-24T09:00:00.000Z',
  },
] as const

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw) as T
      if (parsed !== null && parsed !== undefined) return parsed
    }
  } catch {
    // Ignore storage read error
  }
  return fallback
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    window.dispatchEvent(new Event(OPS_DATA_UPDATED_EVENT))
  } catch {
    // Ignore storage quota error
  }
}

export const opsStore = {
  listExpenses(): ExpenseRecord[] {
    const list = readJson<ExpenseRecord[]>(KEYS.expenses, [])
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  },

  listSupplies(): SupplyItem[] {
    const existing = readJson<SupplyItem[] | null>(KEYS.supplies, null)
    if (existing && Array.isArray(existing) && existing.length > 0) {
      return existing.sort((a, b) => a.name.localeCompare(b.name))
    }
    const seeded = SEED_SUPPLIES.map((s) => ({ ...s }))
    writeJson(KEYS.supplies, seeded)
    return seeded.sort((a, b) => a.name.localeCompare(b.name))
  },

  listSupplyMovements(): SupplyMovement[] {
    const list = readJson<SupplyMovement[]>(KEYS.movements, [])
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  getPendingCount(): number {
    return this.listExpenses().filter((e) => e.syncStatus === 'pending').length
  },

  addExpense(
    input: {
      date: string
      category: ExpenseCategory
      title: string
      reason: string
      amountNgn: number
      paymentMethod: PaymentMethod
      paidTo?: string
    },
    actor: StaffUser,
  ): ExpenseRecord {
    const amount = Math.max(0, Math.round(input.amountNgn))
    if (amount <= 0) throw new Error('Expense amount must be greater than ₦0.')
    const now = new Date().toISOString()
    const record: ExpenseRecord = {
      id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      voucherNo: `F2C-EXP-${Math.floor(1000 + Math.random() * 8999)}`,
      date: input.date.trim() || now.slice(0, 10),
      category: input.category,
      title: input.title.trim() || input.category,
      reason: input.reason.trim() || input.title.trim() || input.category,
      amountNgn: amount,
      paymentMethod: input.paymentMethod,
      paidTo: (input.paidTo ?? '').trim() || 'General Vendor',
      recordedBy: actor.fullName,
      syncStatus: 'pending',
      createdAt: now,
    }
    const existing = this.listExpenses()
    writeJson(KEYS.expenses, [record, ...existing])
    limsStore.logActivity({
      category: 'inventory',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Expense Recorded',
      summary: `${record.voucherNo} · ${record.title} (${record.category}) — ₦${record.amountNgn.toLocaleString('en-NG')} via ${record.paymentMethod.toUpperCase()} · Reason: ${record.reason}`,
      amountNgn: record.amountNgn,
    })
    return record
  },

  addSupplyItem(
    input: {
      name: string
      category: SupplyCategory
      department: FacilityDepartment
      unit: string
      stockQty: number
      reorderLevel: number
      unitCostNgn: number
      dateAdded?: string
      recordExpense?: boolean
      paymentMethod?: PaymentMethod
    },
    actor: StaffUser,
  ): SupplyItem {
    if (!input.name.trim()) throw new Error('Item name is required.')
    const supplies = this.listSupplies()
    const now = new Date().toISOString()
    const dateStr = input.dateAdded?.trim() || now.slice(0, 10)
    const qty = Math.max(0, Math.round(input.stockQty))
    const unitCost = Math.max(0, Math.round(input.unitCostNgn))

    const item: SupplyItem = {
      id: `sup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      code: `SUP-${String(supplies.length + 1).padStart(3, '0')}`,
      name: input.name.trim(),
      category: input.category,
      department: input.department,
      unit: input.unit.trim() || 'Pack',
      stockQty: qty,
      reorderLevel: Math.max(0, Math.round(input.reorderLevel)),
      unitCostNgn: unitCost,
      lastRestockedAt: dateStr,
      updatedAt: now,
    }

    writeJson(KEYS.supplies, [item, ...supplies])

    if (qty > 0) {
      const move: SupplyMovement = {
        id: `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        supplyId: item.id,
        supplyName: item.name,
        unit: item.unit,
        type: 'in',
        qty,
        previousQty: 0,
        newQty: qty,
        date: dateStr,
        department: item.department,
        reason: 'Opening supply stock added',
        unitCostNgn: unitCost,
        totalCostNgn: qty * unitCost,
        actorName: actor.fullName,
        createdAt: now,
      }
      writeJson(KEYS.movements, [move, ...this.listSupplyMovements()].slice(0, 400))

      if (input.recordExpense && qty * unitCost > 0) {
        this.addExpense(
          {
            date: dateStr,
            category: 'Lab & Clinic Supplies',
            title: `Purchased ${item.name} (×${qty})`,
            reason: `Opening supply purchase: ${qty} ${item.unit} for ${item.department}`,
            amountNgn: qty * unitCost,
            paymentMethod: input.paymentMethod ?? 'cash',
            paidTo: 'Medical Supplies Vendor',
          },
          actor,
        )
      }
    }

    limsStore.logActivity({
      category: 'inventory',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Facility Supply Added',
      summary: `${item.name} (${item.department}) · Opening stock ${qty} ${item.unit}.`,
      amountNgn: qty * unitCost,
    })

    return item
  },

  recordSupplyMovement(
    input: {
      supplyId: string
      type: 'in' | 'out'
      qty: number
      date: string
      department?: FacilityDepartment
      reason: string
      unitCostNgn?: number
      recordExpense?: boolean
      paymentMethod?: PaymentMethod
      paidTo?: string
    },
    actor: StaffUser,
  ): { item: SupplyItem; movement: SupplyMovement } {
    const supplies = this.listSupplies()
    const idx = supplies.findIndex((s) => s.id === input.supplyId)
    if (idx === -1) throw new Error('Supply item not found.')

    const qty = Math.max(1, Math.round(input.qty))
    const curr = supplies[idx]
    if (input.type === 'out' && qty > curr.stockQty) {
      throw new Error(`Only ${curr.stockQty} ${curr.unit} left in stock for ${curr.name}.`)
    }

    const now = new Date().toISOString()
    const dateStr = input.date.trim() || now.slice(0, 10)
    const nextQty = input.type === 'in' ? curr.stockQty + qty : curr.stockQty - qty
    const unitCost =
      typeof input.unitCostNgn === 'number' && input.unitCostNgn >= 0
        ? Math.round(input.unitCostNgn)
        : curr.unitCostNgn

    const updated: SupplyItem = {
      ...curr,
      stockQty: nextQty,
      unitCostNgn: input.type === 'in' ? unitCost : curr.unitCostNgn,
      lastRestockedAt: input.type === 'in' ? dateStr : curr.lastRestockedAt,
      updatedAt: now,
    }
    supplies[idx] = updated
    writeJson(KEYS.supplies, supplies)

    const movement: SupplyMovement = {
      id: `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      supplyId: updated.id,
      supplyName: updated.name,
      unit: updated.unit,
      type: input.type,
      qty,
      previousQty: curr.stockQty,
      newQty: nextQty,
      date: dateStr,
      department: input.department ?? updated.department,
      reason:
        input.reason.trim() ||
        (input.type === 'in' ? 'Consumables restocked' : `Issued to ${input.department ?? updated.department}`),
      unitCostNgn: unitCost,
      totalCostNgn: qty * unitCost,
      actorName: actor.fullName,
      createdAt: now,
    }
    writeJson(KEYS.movements, [movement, ...this.listSupplyMovements()].slice(0, 400))

    if (input.type === 'in' && input.recordExpense && qty * unitCost > 0) {
      this.addExpense(
        {
          date: dateStr,
          category: 'Lab & Clinic Supplies',
          title: `Restocked ${updated.name} (+${qty} ${updated.unit})`,
          reason: movement.reason,
          amountNgn: qty * unitCost,
          paymentMethod: input.paymentMethod ?? 'cash',
          paidTo: input.paidTo || 'Medical Supplies Vendor',
        },
        actor,
      )
    } else {
      limsStore.logActivity({
        category: 'inventory',
        actorName: actor.fullName,
        actorRole: actor.role,
        action: input.type === 'in' ? 'Supply Restocked' : 'Supply Issued',
        summary: `${input.type === 'in' ? '+' : '−'}${qty} ${updated.unit} of ${updated.name} (${curr.stockQty} → ${nextQty}) · ${movement.reason}`,
        amountNgn: input.type === 'in' ? qty * unitCost : undefined,
      })
    }

    return { item: updated, movement }
  },

  markExpensesSynced() {
    const list = this.listExpenses().map((e) => ({ ...e, syncStatus: 'synced' as const }))
    writeJson(KEYS.expenses, list)
  },
}
