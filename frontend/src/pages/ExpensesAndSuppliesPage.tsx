import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Fuel,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { apiBridge } from '../services/apiBridge'
import {
  OPS_DATA_UPDATED_EVENT,
  opsStore,
  type ExpenseCategory,
  type ExpenseRecord,
  type FacilityDepartment,
  type SupplyCategory,
  type SupplyItem,
  type SupplyMovement,
} from '../services/opsStore'
import type { PaymentMethod } from '../types/lims'

type OpsTab = 'expenses' | 'supplies'

const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Fuel & Generator',
  'Food & Welfare',
  'Pharmacy Restock',
  'Lab & Clinic Supplies',
  'Utilities & Internet',
  'Maintenance & Repairs',
  'Cleaning & Waste',
  'Transport & Dispatch',
  'Salaries & Allowance',
  'Other',
] as const

const SUPPLY_CATEGORIES: readonly SupplyCategory[] = [
  'Lab Consumables',
  'Safety & Waste',
  'Pharmacy Packaging',
  'Cleaning & Hygiene',
  'Office & Printing',
  'Other',
] as const

const DEPARTMENTS: readonly FacilityDepartment[] = [
  'Laboratory',
  'Radiology',
  'Pharmacy',
  'Reception',
  'General Facility',
] as const

type QuickExpensePreset = {
  label: string
  category: ExpenseCategory
  title: string
  reason: string
  defaultVendor: string
  icon: 'fuel' | 'food' | 'restock' | 'supplies' | 'power' | 'clean' | 'wallet'
}

const QUICK_EXPENSE_PRESETS: readonly QuickExpensePreset[] = [
  {
    label: 'Fuel / Gen',
    category: 'Fuel & Generator',
    title: 'Generator Fuel Purchase',
    reason: 'Petrol / diesel for backup generator at Rijiyar Zaki branch',
    defaultVendor: 'Filling Station',
    icon: 'fuel',
  },
  {
    label: 'Staff Food',
    category: 'Food & Welfare',
    title: 'Staff Meal & Water',
    reason: 'Daily staff lunch / drinking water welfare',
    defaultVendor: 'Local Food Vendor',
    icon: 'food',
  },
  {
    label: 'Stock Restock',
    category: 'Pharmacy Restock',
    title: 'Pharmacy Stock Purchase',
    reason: 'Payment for pharmacy medicine restock delivery',
    defaultVendor: 'Pharmaceutical Distributor',
    icon: 'restock',
  },
  {
    label: 'Gloves & Syringes',
    category: 'Lab & Clinic Supplies',
    title: 'Lab Gloves, Syringes & Consumables',
    reason: 'Purchase of examination gloves, syringes, EDTA tubes & cotton wool',
    defaultVendor: 'Medical Supplies Vendor',
    icon: 'supplies',
  },
  {
    label: 'NEPA / Data',
    category: 'Utilities & Internet',
    title: 'Electricity Token / Internet Data',
    reason: 'Prepaid electricity units or facility internet subscription',
    defaultVendor: 'KEDCO / ISP',
    icon: 'power',
  },
  {
    label: 'Cleaning & Waste',
    category: 'Cleaning & Waste',
    title: 'Cleaning & Medical Waste Disposal',
    reason: 'Detergents, disinfectants, waste bags & biohazard disposal',
    defaultVendor: 'Sanitation / Waste Service',
    icon: 'clean',
  },
  {
    label: 'Transport / Dispatch',
    category: 'Transport & Dispatch',
    title: 'Dispatch & Logistics',
    reason: 'Delivery rider or transport fare for clinic errands',
    defaultVendor: 'Dispatch Rider',
    icon: 'wallet',
  },
] as const

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  transfer: 'Bank Transfer',
  card: 'POS Card',
}

export function ExpensesAndSuppliesPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<OpsTab>('expenses')
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => opsStore.listExpenses())
  const [supplies, setSupplies] = useState<SupplyItem[]>(() => opsStore.listSupplies())
  const [movements, setMovements] = useState<SupplyMovement[]>(() => opsStore.listSupplyMovements())

  // Expense form state
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Fuel & Generator')
  const [expTitle, setExpTitle] = useState('')
  const [expReason, setExpReason] = useState('')
  const [expAmount, setExpAmount] = useState('')
  const [expMethod, setExpMethod] = useState<PaymentMethod>('cash')
  const [expPaidTo, setExpPaidTo] = useState('')
  const amountInputRef = useRef<HTMLInputElement | null>(null)

  // Expense ledger filters
  const [expSearch, setExpSearch] = useState('')
  const [expCatFilter, setExpCatFilter] = useState<'all' | ExpenseCategory>('all')
  const [expMethodFilter, setExpMethodFilter] = useState<'all' | PaymentMethod>('all')

  // Supplies view & modals
  const [supplyView, setSupplyView] = useState<'items' | 'movements'>('items')
  const [supplySearch, setSupplySearch] = useState('')
  const [supplyDeptFilter, setSupplyDeptFilter] = useState<'all' | FacilityDepartment>('all')
  const [showAddSupply, setShowAddSupply] = useState(false)

  // Add supply form state
  const [supName, setSupName] = useState('')
  const [supCat, setSupCat] = useState<SupplyCategory>('Lab Consumables')
  const [supDept, setSupDept] = useState<FacilityDepartment>('Laboratory')
  const [supUnit, setSupUnit] = useState('Pack')
  const [supQty, setSupQty] = useState('10')
  const [supReorder, setSupReorder] = useState('3')
  const [supUnitCost, setSupUnitCost] = useState('5000')
  const [supDateAdded, setSupDateAdded] = useState(() => new Date().toISOString().slice(0, 10))
  const [supRecordExpense, setSupRecordExpense] = useState(true)
  const [supPayMethod, setSupPayMethod] = useState<PaymentMethod>('cash')

  // Supply movement (Add Stock / Issue Out) modal state
  const [moveTarget, setMoveTarget] = useState<{ item: SupplyItem; type: 'in' | 'out' } | null>(null)
  const [moveQty, setMoveQty] = useState('5')
  const [moveDate, setMoveDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [moveDept, setMoveDept] = useState<FacilityDepartment>('Laboratory')
  const [moveReason, setMoveReason] = useState('')
  const [moveUnitCost, setMoveUnitCost] = useState('')
  const [moveRecordExpense, setMoveRecordExpense] = useState(true)
  const [movePayMethod, setMovePayMethod] = useState<PaymentMethod>('cash')
  const [movePaidTo, setMovePaidTo] = useState('')

  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3800)
  }, [])

  const reload = useCallback(() => {
    setExpenses(opsStore.listExpenses())
    setSupplies(opsStore.listSupplies())
    setMovements(opsStore.listSupplyMovements())
  }, [])

  useEffect(() => {
    window.addEventListener(OPS_DATA_UPDATED_EVENT, reload)
    return () => window.removeEventListener(OPS_DATA_UPDATED_EVENT, reload)
  }, [reload])

  const applyQuickPreset = (preset: QuickExpensePreset) => {
    setExpCategory(preset.category)
    setExpTitle(preset.title)
    setExpReason(preset.reason)
    setExpPaidTo(preset.defaultVendor)
    window.setTimeout(() => amountInputRef.current?.focus(), 40)
  }

  const handleRecordExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return
    const amt = Math.round(Number(expAmount) || 0)
    if (amt <= 0) {
      showToast('err', 'Please enter an expense amount greater than ₦0.')
      return
    }
    const cleanTitle = expTitle.trim() || expCategory
    const cleanReason = expReason.trim() || cleanTitle
    setConfirmConfig({
      tone: 'confirm',
      title: 'Record this expense in the ledger?',
      message: 'This voucher will be saved to the working ledger and synced for Admin & Auditor review.',
      details: [
        { label: 'Date', value: expDate },
        { label: 'Category', value: expCategory },
        { label: 'Expense', value: cleanTitle },
        { label: 'Reason', value: cleanReason },
        { label: 'Payment Method', value: PAYMENT_LABEL[expMethod] },
        { label: 'Amount', value: formatNaira(amt), highlight: true },
      ],
      confirmLabel: 'Yes, Record Expense',
      cancelLabel: 'Review',
      onConfirm: () => {
        try {
          const saved = opsStore.addExpense(
            {
              date: expDate,
              category: expCategory,
              title: cleanTitle,
              reason: cleanReason,
              amountNgn: amt,
              paymentMethod: expMethod,
              paidTo: expPaidTo,
            },
            user,
          )
          setConfirmConfig(null)
          setExpTitle('')
          setExpReason('')
          setExpAmount('')
          setExpPaidTo('')
          reload()
          if (navigator.onLine && apiBridge.getToken()) {
            void apiBridge.syncOpsToMySql().catch(() => {})
          }
          showToast('ok', `Recorded ${saved.voucherNo} (${formatNaira(saved.amountNgn)}).`)
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not record expense.')
        }
      },
    })
  }

  const handleAddSupplySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !supName.trim()) return
    const qtyNum = Math.max(0, Math.round(Number(supQty) || 0))
    const costNum = Math.max(0, Math.round(Number(supUnitCost) || 0))
    setConfirmConfig({
      tone: 'confirm',
      title: 'Add this item to Facility Supplies?',
      message:
        supRecordExpense && qtyNum * costNum > 0
          ? `This will add the item AND automatically record ${formatNaira(qtyNum * costNum)} in the Expenses Ledger.`
          : 'This item will be tracked in your facility consumables inventory.',
      details: [
        { label: 'Item Name', value: supName.trim() },
        { label: 'Department', value: supDept },
        { label: 'Opening Stock', value: `${qtyNum} ${supUnit.trim() || 'Pack'}` },
        { label: 'Total Cost', value: formatNaira(qtyNum * costNum), highlight: true },
      ],
      confirmLabel: 'Yes, Save Item',
      cancelLabel: 'Edit',
      onConfirm: () => {
        try {
          const item = opsStore.addSupplyItem(
            {
              name: supName.trim(),
              category: supCat,
              department: supDept,
              unit: supUnit.trim() || 'Pack',
              stockQty: qtyNum,
              reorderLevel: Math.max(0, Math.round(Number(supReorder) || 3)),
              unitCostNgn: costNum,
              dateAdded: supDateAdded,
              recordExpense: supRecordExpense,
              paymentMethod: supPayMethod,
            },
            user,
          )
          setConfirmConfig(null)
          setShowAddSupply(false)
          setSupName('')
          reload()
          if (navigator.onLine && apiBridge.getToken()) {
            void apiBridge.syncOpsToMySql().catch(() => {})
          }
          showToast('ok', `Added ${item.name} (${item.stockQty} ${item.unit}).`)
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not add item.')
        }
      },
    })
  }

  const openMovementModal = (item: SupplyItem, type: 'in' | 'out') => {
    setMoveTarget({ item, type })
    setMoveQty(type === 'in' ? '5' : '1')
    setMoveDate(new Date().toISOString().slice(0, 10))
    setMoveDept(item.department)
    setMoveReason('')
    setMoveUnitCost(String(item.unitCostNgn))
    setMoveRecordExpense(type === 'in')
    setMovePayMethod('cash')
    setMovePaidTo('')
  }

  const handleMovementSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !moveTarget) return
    const qtyNum = Math.max(1, Math.round(Number(moveQty) || 0))
    const costNum = Math.max(0, Math.round(Number(moveUnitCost) || 0))
    const isIn = moveTarget.type === 'in'
    setConfirmConfig({
      tone: isIn ? 'confirm' : 'warning',
      title: isIn ? 'Confirm Supply Restock?' : 'Confirm Issuing Consumables?',
      message:
        isIn && moveRecordExpense && qtyNum * costNum > 0
          ? `Adds +${qtyNum} ${moveTarget.item.unit} and records ${formatNaira(qtyNum * costNum)} in the Expenses Ledger.`
          : isIn
            ? `Adds +${qtyNum} ${moveTarget.item.unit} to ${moveTarget.item.name}.`
            : `Deducts ${qtyNum} ${moveTarget.item.unit} from ${moveTarget.item.name} for ${moveDept}.`,
      details: [
        { label: 'Item', value: moveTarget.item.name },
        { label: 'Date', value: moveDate },
        {
          label: 'Stock Change',
          value: `${moveTarget.item.stockQty} → ${isIn ? moveTarget.item.stockQty + qtyNum : moveTarget.item.stockQty - qtyNum} ${moveTarget.item.unit}`,
          highlight: true,
        },
        ...(isIn ? [{ label: 'Total Cost', value: formatNaira(qtyNum * costNum) }] : []),
      ],
      confirmLabel: isIn ? `Yes, Add +${qtyNum}` : `Yes, Issue ${qtyNum}`,
      cancelLabel: 'Cancel',
      onConfirm: () => {
        try {
          opsStore.recordSupplyMovement(
            {
              supplyId: moveTarget.item.id,
              type: moveTarget.type,
              qty: qtyNum,
              date: moveDate,
              department: moveDept,
              reason: moveReason,
              unitCostNgn: costNum,
              recordExpense: isIn && moveRecordExpense,
              paymentMethod: movePayMethod,
              paidTo: movePaidTo,
            },
            user,
          )
          setConfirmConfig(null)
          setMoveTarget(null)
          reload()
          if (navigator.onLine && apiBridge.getToken()) {
            void apiBridge.syncOpsToMySql().catch(() => {})
          }
          showToast(
            'ok',
            isIn
              ? `Added +${qtyNum} ${moveTarget.item.unit} to ${moveTarget.item.name}.`
              : `Issued ${qtyNum} ${moveTarget.item.unit} of ${moveTarget.item.name}.`,
          )
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not update supply stock.')
        }
      },
    })
  }

  // Ledger summary metrics
  const expStats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    const thisMonth = today.slice(0, 7)
    let todayTotal = 0
    let monthTotal = 0
    let cashTotal = 0
    let transferTotal = 0
    let allTotal = 0
    for (const e of expenses) {
      allTotal += e.amountNgn
      if (e.date === today) todayTotal += e.amountNgn
      if (e.date.startsWith(thisMonth)) monthTotal += e.amountNgn
      if (e.paymentMethod === 'cash') cashTotal += e.amountNgn
      else transferTotal += e.amountNgn
    }
    return { todayTotal, monthTotal, cashTotal, transferTotal, allTotal }
  }, [expenses])

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase()
    const list = expenses.filter((e) => {
      if (expCatFilter !== 'all' && e.category !== expCatFilter) return false
      if (expMethodFilter !== 'all' && e.paymentMethod !== expMethodFilter) return false
      if (!q) return true
      return (
        e.voucherNo.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.reason.toLowerCase().includes(q) ||
        e.paidTo.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      )
    })
    // Compute running cumulative balance (oldest -> newest, displayed newest first)
    const chronological = [...list].reverse()
    let running = 0
    const runningMap = new Map<string, number>()
    for (const e of chronological) {
      running += e.amountNgn
      runningMap.set(e.id, running)
    }
    return list.map((e) => ({ ...e, runningTotalNgn: runningMap.get(e.id) ?? e.amountNgn }))
  }, [expenses, expSearch, expCatFilter, expMethodFilter])

  const filteredSupplies = useMemo(() => {
    const q = supplySearch.trim().toLowerCase()
    return supplies.filter((s) => {
      if (supplyDeptFilter !== 'all' && s.department !== supplyDeptFilter) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      )
    })
  }, [supplies, supplySearch, supplyDeptFilter])

  const lowSuppliesCount = useMemo(
    () => supplies.filter((s) => s.stockQty <= s.reorderLevel).length,
    [supplies],
  )

  return (
    <div className="portal-page">
      <div className="portal-page-header studio-header-row">
        <div>
          <p className="portal-kicker">OPERATIONS LEDGER &amp; CONSUMABLES</p>
          <h1>Expenses &amp; Facility Supplies</h1>
          <p className="portal-sub">
            Record daily expenses with 1-click presets and track clinic consumables like gloves,
            syringes, waste bins, and printing rolls.
          </p>
        </div>

        <div className="studio-card-actions">
          <button
            type="button"
            className="btn-login-submit inline"
            onClick={() => {
              setTab('supplies')
              setShowAddSupply(true)
            }}
          >
            <Plus size={15} />
            <span>Add Supply Item</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className={toast.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'} role="status">
          <CheckCircle2 size={16} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <span>Today’s Expenses</span>
          <strong className="mono-num">{formatNaira(expStats.todayTotal)}</strong>
          <small>Spent today across all categories</small>
        </div>
        <div className="dash-kpi-card">
          <span>This Month’s Expenses</span>
          <strong className="mono-num">{formatNaira(expStats.monthTotal)}</strong>
          <small>
            Cash {formatNaira(expStats.cashTotal)} · Transfer/POS{' '}
            {formatNaira(expStats.transferTotal)}
          </small>
        </div>
        <div className="dash-kpi-card">
          <span>Total Ledger Entries</span>
          <strong className="mono-num">{expenses.length}</strong>
          <small>Cumulative: {formatNaira(expStats.allTotal)}</small>
        </div>
        <div className="dash-kpi-card">
          <span>Facility Supplies</span>
          <strong className="mono-num">{supplies.length} items</strong>
          <small style={{ color: lowSuppliesCount > 0 ? '#b91c1c' : undefined }}>
            {lowSuppliesCount > 0 ? `${lowSuppliesCount} running low` : 'All supplies well stocked'}
          </small>
        </div>
      </div>

      {/* Main Module Tabs */}
      <div className="rx-tabs-bar" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={tab === 'expenses' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('expenses')}
        >
          <Receipt size={16} />
          <span>Expenses Ledger ({expenses.length})</span>
        </button>
        <button
          type="button"
          className={tab === 'supplies' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('supplies')}
        >
          <Package size={16} />
          <span>Facility Supplies ({supplies.length})</span>
          {lowSuppliesCount > 0 && <em className="rx-tab-count mono-num">{lowSuppliesCount}</em>}
        </button>
      </div>

      {tab === 'expenses' ? (
        <div className="reception-grid">
          {/* Left: Quick 1-Click Presets + Record Expense Form */}
          <form className="portal-card" onSubmit={handleRecordExpense}>
            <div className="studio-header-row" style={{ marginBottom: 10 }}>
              <div>
                <h2 style={{ margin: 0 }}>Record Expense</h2>
                <p className="portal-sub">Tap a quick preset below or enter any custom expense.</p>
              </div>
            </div>

            {/* Quick 1-Click Expense Presets */}
            <div className="studio-cat-pills" style={{ marginBottom: 14 }}>
              {QUICK_EXPENSE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={
                    expTitle === preset.title ? 'studio-cat-pill active' : 'studio-cat-pill'
                  }
                  onClick={() => applyQuickPreset(preset)}
                >
                  {preset.icon === 'fuel' ? (
                    <Fuel size={13} />
                  ) : preset.icon === 'food' ? (
                    <Utensils size={13} />
                  ) : preset.icon === 'restock' ? (
                    <Package size={13} />
                  ) : preset.icon === 'supplies' ? (
                    <Sparkles size={13} />
                  ) : preset.icon === 'power' ? (
                    <Zap size={13} />
                  ) : preset.icon === 'clean' ? (
                    <Trash2 size={13} />
                  ) : (
                    <Wallet size={13} />
                  )}
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <div className="studio-meta-grid">
              <div className="form-field">
                <label htmlFor="exp-date">Date *</label>
                <input
                  id="exp-date"
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="exp-cat">Category *</label>
                <select
                  id="exp-cat"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="exp-title">Expense Title *</label>
                <input
                  id="exp-title"
                  type="text"
                  placeholder="e.g. Generator Fuel, Staff Lunch"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="exp-amount">Amount (₦) *</label>
                <input
                  ref={amountInputRef}
                  id="exp-amount"
                  type="number"
                  min={1}
                  placeholder="e.g. 15000"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-field" style={{ marginTop: 10 }}>
              <label htmlFor="exp-reason">Reason / Details *</label>
              <input
                id="exp-reason"
                type="text"
                placeholder="Why was this money spent?"
                value={expReason}
                onChange={(e) => setExpReason(e.target.value)}
                required
              />
            </div>

            <div className="form-field" style={{ marginTop: 10 }}>
              <label htmlFor="exp-paidto">Paid To (Vendor / Staff)</label>
              <input
                id="exp-paidto"
                type="text"
                placeholder="e.g. Total Filling Station, Mallam Bala"
                value={expPaidTo}
                onChange={(e) => setExpPaidTo(e.target.value)}
              />
            </div>

            <div className="form-field" style={{ marginTop: 12 }}>
              <label>Method of Payment</label>
              <div className="studio-cat-pills">
                {(
                  [
                    ['cash', 'Cash', Banknote],
                    ['transfer', 'Bank Transfer', Smartphone],
                    ['card', 'POS Card', CreditCard],
                  ] as const
                ).map(([key, label, PayIcon]) => (
                  <button
                    key={key}
                    type="button"
                    className={expMethod === key ? 'studio-cat-pill active' : 'studio-cat-pill'}
                    onClick={() => setExpMethod(key)}
                  >
                    <PayIcon size={14} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="reception-total-bar" style={{ marginTop: 16 }}>
              <div>
                <span>Voucher Amount</span>
                <strong className="mono-num">
                  {formatNaira(Math.max(0, Math.round(Number(expAmount) || 0)))}
                </strong>
              </div>
              <button type="submit" className="btn-login-submit inline">
                <CheckCircle2 size={15} />
                <span>Record Expense</span>
              </button>
            </div>
          </form>

          {/* Right: Working Expense Ledger */}
          <div className="portal-card">
            <div className="studio-header-row" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Working Expense Ledger ({filteredExpenses.length})</h2>
              <div className="studio-search-box" style={{ minWidth: 210 }}>
                <Search size={15} />
                <input
                  type="search"
                  placeholder="Search vouchers, reasons…"
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="studio-cat-pills" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className={expMethodFilter === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setExpMethodFilter('all')}
              >
                All Methods
              </button>
              {(['cash', 'transfer', 'card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={expMethodFilter === m ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setExpMethodFilter(m)}
                >
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
              <select
                aria-label="Filter by expense category"
                value={expCatFilter}
                onChange={(e) => setExpCatFilter(e.target.value as 'all' | ExpenseCategory)}
                style={{
                  minHeight: 32,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: '1px solid rgba(30,40,109,0.16)',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <option value="all">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {filteredExpenses.length === 0 ? (
              <p className="portal-sub">
                No expenses recorded yet. Tap a 1-click preset on the left (Fuel, Food, Restock…) to
                add your first voucher.
              </p>
            ) : (
              <div className="queue-list">
                {filteredExpenses.map((e) => (
                  <div key={e.id} className="queue-row">
                    <div>
                      <div className="queue-top-tags">
                        <span className="mono-num studio-code">{e.voucherNo}</span>
                        <span className="studio-dept">{e.category}</span>
                        <span className="studio-dept">{PAYMENT_LABEL[e.paymentMethod]}</span>
                        <span className="mono-num studio-dept">{e.date}</span>
                      </div>
                      <strong>
                        {e.title} — <span className="mono-num">{formatNaira(e.amountNgn)}</span>
                      </strong>
                      <span className="queue-sub">
                        Reason: {e.reason} · Paid to {e.paidTo} · By {e.recordedBy}
                      </span>
                      <span className="queue-sub mono-num">
                        Running Ledger Total: <strong>{formatNaira(e.runningTotalNgn)}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="portal-card">
          <div className="studio-header-row" style={{ marginBottom: 14 }}>
            <div className="studio-cat-pills">
              <button
                type="button"
                className={supplyView === 'items' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setSupplyView('items')}
              >
                Current Supplies ({supplies.length})
              </button>
              <button
                type="button"
                className={supplyView === 'movements' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setSupplyView('movements')}
              >
                Stock Movements ({movements.length})
              </button>
            </div>
            <div className="studio-search-box" style={{ minWidth: 230 }}>
              <Search size={15} />
              <input
                type="search"
                placeholder="Search gloves, syringes, waste bin…"
                value={supplySearch}
                onChange={(e) => setSupplySearch(e.target.value)}
              />
            </div>
          </div>

          {supplyView === 'items' ? (
            <>
              <div className="studio-cat-pills" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className={supplyDeptFilter === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setSupplyDeptFilter('all')}
                >
                  All Departments
                </button>
                {DEPARTMENTS.map((dept) => (
                  <button
                    key={dept}
                    type="button"
                    className={
                      supplyDeptFilter === dept ? 'studio-cat-pill active' : 'studio-cat-pill'
                    }
                    onClick={() => setSupplyDeptFilter(dept)}
                  >
                    {dept}
                  </button>
                ))}
              </div>

              <div className="queue-list">
                {filteredSupplies.map((item) => {
                  const low = item.stockQty <= item.reorderLevel
                  return (
                    <div key={item.id} className="queue-row">
                      <div>
                        <div className="queue-top-tags">
                          <span className="mono-num studio-code">{item.code}</span>
                          <span className="studio-dept">{item.department}</span>
                          <span className="studio-dept">{item.category}</span>
                          {low && <span className="flag-pill flag-high">Running Low</span>}
                        </div>
                        <strong>{item.name}</strong>
                        <span className="queue-sub mono-num">
                          In Stock: <strong>{item.stockQty}</strong> {item.unit} (Alert below{' '}
                          {item.reorderLevel}) · Est. Cost {formatNaira(item.unitCostNgn)}/unit ·
                          Last Restocked {item.lastRestockedAt}
                        </span>
                      </div>
                      <div className="studio-card-actions">
                        <button
                          type="button"
                          className="btn-portal-ghost accent"
                          onClick={() => openMovementModal(item, 'in')}
                        >
                          <Plus size={14} />
                          <span>Add Stock</span>
                        </button>
                        <button
                          type="button"
                          className="btn-portal-ghost"
                          disabled={item.stockQty <= 0}
                          onClick={() => openMovementModal(item, 'out')}
                        >
                          <Minus size={14} />
                          <span>Issue / Use</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : movements.length === 0 ? (
            <p className="portal-sub">No supply restock or issue movements recorded yet.</p>
          ) : (
            <div className="queue-list">
              {movements.map((m) => (
                <div key={m.id} className="queue-row">
                  <div>
                    <div className="queue-top-tags">
                      <span
                        className={
                          m.type === 'in'
                            ? 'req-status-pill st-completed'
                            : 'req-status-pill st-pending'
                        }
                      >
                        {m.type === 'in' ? `+${m.qty} Added` : `−${m.qty} Issued`}
                      </span>
                      <span className="studio-dept">{m.department}</span>
                      <span className="mono-num studio-dept">{m.date}</span>
                    </div>
                    <strong>{m.supplyName}</strong>
                    <span className="queue-sub mono-num">
                      Stock: {m.previousQty} → {m.newQty} {m.unit}
                      {m.type === 'in' ? ` · Cost ${formatNaira(m.totalCostNgn)}` : ''} · By{' '}
                      {m.actorName}
                    </span>
                    <span className="queue-sub">Reason: {m.reason}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add New Supply Item Modal */}
      {showAddSupply && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add Facility Supply Item"
        >
          <div className="studio-modal">
            <div className="studio-modal-head">
              <div>
                <span className="portal-kicker">FACILITY INVENTORY</span>
                <h2>Add New Supply / Consumable</h2>
              </div>
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => setShowAddSupply(false)}
              >
                Close
              </button>
            </div>

            <form className="studio-modal-body" onSubmit={handleAddSupplySubmit}>
              <div className="studio-meta-grid">
                <div className="form-field">
                  <label htmlFor="sup-name">Item Name *</label>
                  <input
                    id="sup-name"
                    type="text"
                    placeholder="e.g. Examination Gloves, 5ml Syringes, Waste Bin"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-cat">Category</label>
                  <select
                    id="sup-cat"
                    value={supCat}
                    onChange={(e) => setSupCat(e.target.value as SupplyCategory)}
                  >
                    {SUPPLY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="sup-dept">Department</label>
                  <select
                    id="sup-dept"
                    value={supDept}
                    onChange={(e) => setSupDept(e.target.value as FacilityDepartment)}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="sup-unit">Unit (Box / Pack / Piece)</label>
                  <input
                    id="sup-unit"
                    type="text"
                    value={supUnit}
                    onChange={(e) => setSupUnit(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-qty">Opening Units Added *</label>
                  <input
                    id="sup-qty"
                    type="number"
                    min={0}
                    value={supQty}
                    onChange={(e) => setSupQty(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-reorder">Low-Stock Alert Below</label>
                  <input
                    id="sup-reorder"
                    type="number"
                    min={0}
                    value={supReorder}
                    onChange={(e) => setSupReorder(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-cost">Unit Cost (₦)</label>
                  <input
                    id="sup-cost"
                    type="number"
                    min={0}
                    value={supUnitCost}
                    onChange={(e) => setSupUnitCost(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-date">Date Added</label>
                  <input
                    id="sup-date"
                    type="date"
                    value={supDateAdded}
                    onChange={(e) => setSupDateAdded(e.target.value)}
                  />
                </div>
              </div>

              <label className="remember-row" style={{ marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={supRecordExpense}
                  onChange={(e) => setSupRecordExpense(e.target.checked)}
                />
                <span>
                  Also record purchase cost (
                  {formatNaira(
                    Math.max(0, Math.round(Number(supQty) || 0)) *
                      Math.max(0, Math.round(Number(supUnitCost) || 0)),
                  )}
                  ) in the Expenses Ledger
                </span>
              </label>

              {supRecordExpense && (
                <div className="studio-cat-pills" style={{ marginTop: 8 }}>
                  {(['cash', 'transfer', 'card'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={supPayMethod === m ? 'studio-cat-pill active' : 'studio-cat-pill'}
                      onClick={() => setSupPayMethod(m)}
                    >
                      {PAYMENT_LABEL[m]}
                    </button>
                  ))}
                </div>
              )}

              <div className="studio-modal-foot">
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setShowAddSupply(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-login-submit inline">
                  Save Supply Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Stock / Issue Supply Modal */}
      {moveTarget && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Update Facility Supply"
        >
          <div className="studio-modal">
            <div className="studio-modal-head">
              <div>
                <span className="portal-kicker">
                  {moveTarget.type === 'in' ? 'RESTOCK SUPPLY' : 'ISSUE CONSUMABLES'}
                </span>
                <h2>
                  {moveTarget.type === 'in' ? 'Add Stock' : 'Issue / Use'} — {moveTarget.item.name}
                </h2>
              </div>
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => setMoveTarget(null)}
              >
                Close
              </button>
            </div>

            <form className="studio-modal-body" onSubmit={handleMovementSubmit}>
              <div className="studio-meta-grid">
                <div className="form-field">
                  <label htmlFor="mov-qty">
                    {moveTarget.type === 'in' ? 'Units Added' : 'Units Used'} ({moveTarget.item.unit}) *
                  </label>
                  <input
                    id="mov-qty"
                    type="number"
                    min={1}
                    max={moveTarget.type === 'out' ? moveTarget.item.stockQty : undefined}
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="mov-date">Date *</label>
                  <input
                    id="mov-date"
                    type="date"
                    value={moveDate}
                    onChange={(e) => setMoveDate(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="mov-dept">Department</label>
                  <select
                    id="mov-dept"
                    value={moveDept}
                    onChange={(e) => setMoveDept(e.target.value as FacilityDepartment)}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                {moveTarget.type === 'in' && (
                  <div className="form-field">
                    <label htmlFor="mov-cost">Unit Cost (₦)</label>
                    <input
                      id="mov-cost"
                      type="number"
                      min={0}
                      value={moveUnitCost}
                      onChange={(e) => setMoveUnitCost(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="form-field" style={{ marginTop: 10 }}>
                <label htmlFor="mov-reason">Reason / Note *</label>
                <input
                  id="mov-reason"
                  type="text"
                  placeholder={
                    moveTarget.type === 'in'
                      ? 'e.g. Bought from Kano medical market'
                      : 'e.g. Issued to Lab bench for morning shift'
                  }
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  required
                />
              </div>

              {moveTarget.type === 'in' && (
                <>
                  <div className="form-field" style={{ marginTop: 10 }}>
                    <label htmlFor="mov-vendor">Supplier / Vendor</label>
                    <input
                      id="mov-vendor"
                      type="text"
                      placeholder="Optional supplier name"
                      value={movePaidTo}
                      onChange={(e) => setMovePaidTo(e.target.value)}
                    />
                  </div>
                  <label className="remember-row" style={{ marginTop: 12 }}>
                    <input
                      type="checkbox"
                      checked={moveRecordExpense}
                      onChange={(e) => setMoveRecordExpense(e.target.checked)}
                    />
                    <span>
                      Auto-record{' '}
                      {formatNaira(
                        Math.max(1, Math.round(Number(moveQty) || 0)) *
                          Math.max(0, Math.round(Number(moveUnitCost) || 0)),
                      )}{' '}
                      in Expenses Ledger
                    </span>
                  </label>
                  {moveRecordExpense && (
                    <div className="studio-cat-pills" style={{ marginTop: 8 }}>
                      {(['cash', 'transfer', 'card'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={
                            movePayMethod === m ? 'studio-cat-pill active' : 'studio-cat-pill'
                          }
                          onClick={() => setMovePayMethod(m)}
                        >
                          {PAYMENT_LABEL[m]}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div className="studio-modal-foot">
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setMoveTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-login-submit inline">
                  {moveTarget.type === 'in' ? 'Record Restock' : 'Confirm Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />
    </div>
  )
}
