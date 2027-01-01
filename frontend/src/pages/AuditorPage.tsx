import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { LIMS_DATA_UPDATED_EVENT, limsStore } from '../services/limsStore'
import { sendAppNotification } from '../services/notifications'
import { OPS_DATA_UPDATED_EVENT, opsStore, type ExpenseRecord } from '../services/opsStore'
import {
  pharmacyDb,
  type PharmacyMedicine,
  type PharmacySale,
  type PharmacyStockIntake,
} from '../services/pharmacyDb'
import { playOneShotChime } from '../services/soundAlert'
import type { ActivityCategory, ActivityLogItem, AuditRecord, LabRequest } from '../types/lims'

type AuditTab = 'transactions' | 'stock' | 'logs'

type UnifiedTransaction = {
  key: string
  targetType: 'pharmacy_sale' | 'lab_request' | 'inventory_stock'
  targetId: string
  refCode: string
  title: string
  subtitle: string
  staffName: string
  paymentMethod: string
  amountNgn: number
  createdAt: string
}

const LOG_CATEGORIES: readonly ('all' | ActivityCategory)[] = [
  'all',
  'pharmacy',
  'lab',
  'radiology',
  'inventory',
  'pricing',
  'audit',
  'staff',
  'auth',
] as const

export function AuditorPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<AuditTab>('transactions')
  const [medicines, setMedicines] = useState<PharmacyMedicine[]>([])
  const [sales, setSales] = useState<PharmacySale[]>([])
  const [stockIntakes, setStockIntakes] = useState<PharmacyStockIntake[]>([])
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => opsStore.listExpenses())
  const [requests, setRequests] = useState<LabRequest[]>(() => limsStore.listRequests())
  const [audits, setAudits] = useState<AuditRecord[]>(() => limsStore.listAuditRecords())
  const [logs, setLogs] = useState<ActivityLogItem[]>(() => limsStore.listActivityLogs())

  // Local inputs for notes & physical stock count checks
  const [noteByKey, setNoteByKey] = useState<Record<string, string>>({})
  const [physicalCountByMed, setPhysicalCountByMed] = useState<Record<string, string>>({})
  const [logCategory, setLogCategory] = useState<'all' | ActivityCategory>('all')
  const [search, setSearch] = useState('')
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3400)
  }, [])

  const refreshSyncStores = useCallback(() => {
    setRequests(limsStore.listRequests())
    setAudits(limsStore.listAuditRecords())
    setLogs(limsStore.listActivityLogs())
    setExpenses(opsStore.listExpenses())
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadPharmacy() {
      try {
        const [meds, saleList, intakeList] = await Promise.all([
          pharmacyDb.listMedicines(),
          pharmacyDb.listSales(),
          pharmacyDb.listStockIntakes(),
        ])
        if (cancelled) return
        setMedicines(meds)
        setSales(saleList)
        setStockIntakes(intakeList)
      } catch {
        // Ignore if IndexedDB blocked
      }
    }
    void loadPharmacy()
    window.addEventListener(LIMS_DATA_UPDATED_EVENT, refreshSyncStores)
    window.addEventListener(OPS_DATA_UPDATED_EVENT, refreshSyncStores)
    return () => {
      cancelled = true
      window.removeEventListener(LIMS_DATA_UPDATED_EVENT, refreshSyncStores)
      window.removeEventListener(OPS_DATA_UPDATED_EVENT, refreshSyncStores)
    }
  }, [refreshSyncStores])

  const auditMap = useMemo(() => {
    const map = new Map<string, AuditRecord>()
    for (const a of audits) {
      map.set(`${a.targetType}:${a.targetId}`, a)
    }
    return map
  }, [audits])

  const transactions = useMemo<UnifiedTransaction[]>(() => {
    const rxTx: UnifiedTransaction[] = sales.map((s) => ({
      key: `pharmacy_sale:${s.id}`,
      targetType: 'pharmacy_sale',
      targetId: s.id,
      refCode: s.receiptNo,
      title: `Pharmacy Sale — ${s.customerName} (${s.items.length} item${s.items.length === 1 ? '' : 's'})`,
      subtitle: s.items.map((i) => `${i.name} ×${i.qty}`).join(', '),
      staffName: s.dispensedBy,
      paymentMethod: s.paymentMethod.toUpperCase(),
      amountNgn: s.netTotalNgn,
      createdAt: s.createdAt,
    }))

    const labTx: UnifiedTransaction[] = requests.map((r) => ({
      key: `lab_request:${r.id}`,
      targetType: 'lab_request',
      targetId: r.id,
      refCode: r.requestNumber,
      title: `Lab Order — ${r.patient.fullName} (${r.template.name})`,
      subtitle: `Status: ${r.status.replace('_', ' ')}${r.discountNgn > 0 ? ` · Discount ₦${r.discountNgn.toLocaleString('en-NG')}` : ''}`,
      staffName: r.recordedBy,
      paymentMethod: r.paymentMethod.toUpperCase(),
      amountNgn: Math.max(0, r.template.priceNgn - (r.discountNgn || 0)),
      createdAt: r.createdAt,
    }))

    const intakeTx: UnifiedTransaction[] = stockIntakes.map((i) => ({
      key: `inventory_stock:${i.id}`,
      targetType: 'inventory_stock',
      targetId: i.id,
      refCode: i.grnNumber,
      title: `Stock Intake (GRN) — ${i.medicineName} (+${i.unitsAdded} ${i.unit})`,
      subtitle: `Date Added: ${i.dateAdded} · Shelf: ${i.previousQty} → ${i.newQty} · Supplier: ${i.supplierName}${i.invoiceRef ? ` (Inv ${i.invoiceRef})` : ''} · Batch ${i.batchNumber}`,
      staffName: i.receivedBy,
      paymentMethod: 'GRN STOCK',
      amountNgn: i.totalCostNgn,
      createdAt: i.createdAt,
    }))

    const expenseTx: UnifiedTransaction[] = expenses.map((e) => ({
      key: `inventory_stock:${e.id}`,
      targetType: 'inventory_stock',
      targetId: e.id,
      refCode: e.voucherNo,
      title: `Expense — ${e.title} (${e.category})`,
      subtitle: `Date: ${e.date} · Reason: ${e.reason} · Paid to: ${e.paidTo}`,
      staffName: e.recordedBy,
      paymentMethod: `EXP · ${e.paymentMethod.toUpperCase()}`,
      amountNgn: e.amountNgn,
      createdAt: e.createdAt,
    }))

    const q = search.trim().toLowerCase()
    return [...rxTx, ...labTx, ...intakeTx, ...expenseTx]
      .filter((tx) => {
        if (!q) return true
        return (
          tx.refCode.toLowerCase().includes(q) ||
          tx.title.toLowerCase().includes(q) ||
          tx.subtitle.toLowerCase().includes(q) ||
          tx.staffName.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [sales, requests, stockIntakes, expenses, search])

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return medicines
    return medicines.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        (m.barcode ?? '').toLowerCase().includes(q),
    )
  }, [medicines, search])

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((l) => {
      if (logCategory !== 'all' && l.category !== logCategory) return false
      if (!q) return true
      return (
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q)
      )
    })
  }, [logs, logCategory, search])

  const summary = useMemo(() => {
    const verified = audits.filter((a) => a.status === 'verified').length
    const flagged = audits.filter((a) => a.status === 'flagged').length
    const uncheckedTx = transactions.filter((tx) => !auditMap.has(tx.key)).length
    const stockValuation = medicines.reduce(
      (sum, m) => sum + m.stockQty * m.sellingPriceNgn,
      0,
    )
    return { verified, flagged, uncheckedTx, stockValuation }
  }, [audits, transactions, auditMap, medicines])

  const handleVerdictTx = (tx: UnifiedTransaction, status: 'verified' | 'flagged') => {
    if (!user) return
    const note = (noteByKey[tx.key] ?? '').trim()
    setConfirmConfig({
      tone: status === 'flagged' ? 'danger' : 'success',
      title:
        status === 'flagged'
          ? 'Are you sure you want to flag this transaction?'
          : 'Are you sure this transaction is genuine?',
      message:
        status === 'flagged'
          ? 'Flagging sends an immediate discrepancy alert to the Admin Dashboard.'
          : 'This will mark the record as verified authentic in the audit ledger.',
      details: [
        { label: 'Reference', value: tx.refCode },
        { label: 'Amount', value: formatNaira(tx.amountNgn), highlight: true },
        { label: 'Recorded By', value: tx.staffName },
      ],
      confirmLabel: status === 'flagged' ? 'Yes, Flag Discrepancy' : 'Yes, Confirm Real',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        limsStore.saveAuditVerdict({
          targetType: tx.targetType,
          targetId: tx.targetId,
          targetLabel: `${tx.refCode} (${formatNaira(tx.amountNgn)})`,
          status,
          note:
            note ||
            (status === 'verified'
              ? 'Confirmed genuine against cash/POS slip.'
              : 'Discrepancy flagged for Admin review.'),
          actor: user,
        })
        setConfirmConfig(null)
        refreshSyncStores()
        if (status === 'flagged') {
          playOneShotChime('alert')
          void sendAppNotification({
            title: `Audit Discrepancy Flagged — ${tx.refCode}`,
            body: note || `Flagged ${tx.refCode} (${formatNaira(tx.amountNgn)}) for Admin review.`,
            tag: `audit-flag-${tx.targetId}`,
            url: '/portal/audit',
          })
        }
        showToast(
          status === 'verified'
            ? `Confirmed ${tx.refCode} as genuine.`
            : `Flagged ${tx.refCode} — alert sent to Admin Dashboard.`,
        )
      },
    })
  }

  const handleVerdictStock = (med: PharmacyMedicine, status: 'verified' | 'flagged') => {
    if (!user) return
    const rawCount = physicalCountByMed[med.id]
    const physical = rawCount !== undefined && rawCount !== '' ? Number(rawCount) : med.stockQty
    const variance = physical - med.stockQty
    const autoNote =
      variance === 0
        ? `Physical shelf count (${physical}) matches system stock (${med.stockQty}).`
        : `Physical shelf count (${physical}) vs system (${med.stockQty}) -> variance ${variance > 0 ? `+${variance}` : variance}.`

    setConfirmConfig({
      tone: status === 'flagged' ? 'danger' : 'success',
      title:
        status === 'flagged'
          ? 'Are you sure you want to flag this stock variance?'
          : 'Are you sure you want to confirm this shelf count?',
      message: autoNote,
      details: [
        { label: 'Medicine', value: med.name },
        { label: 'System Stock', value: `${med.stockQty}` },
        { label: 'Physical Count', value: `${physical}`, highlight: true },
      ],
      confirmLabel: status === 'flagged' ? 'Yes, Flag Variance' : 'Yes, Verify Count',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        limsStore.saveAuditVerdict({
          targetType: 'inventory_stock',
          targetId: med.id,
          targetLabel: `${med.name} (${med.sku})`,
          status,
          note: autoNote,
          expectedQty: med.stockQty,
          countedQty: physical,
          actor: user,
        })
        setConfirmConfig(null)
        refreshSyncStores()
        if (status === 'flagged') {
          playOneShotChime('alert')
          void sendAppNotification({
            title: `Stock Variance Flagged — ${med.name}`,
            body: autoNote,
            tag: `audit-stock-${med.id}`,
            url: '/portal/audit',
          })
        }
        showToast(
          status === 'verified'
            ? `Stock verified for ${med.name}.`
            : `Stock variance flagged for ${med.name} (${variance > 0 ? `+${variance}` : variance}).`,
        )
      },
    })
  }

  return (
    <div className="portal-page">
      <div className="portal-page-header studio-header-row">
        <div>
          <p className="portal-kicker">INDEPENDENT AUDIT &amp; INTERNAL CONTROL</p>
          <h1>Auditor Oversight &amp; Verification</h1>
          <p className="portal-sub">
            Review every Pharmacy sale, Lab order, and physical shelf count. Confirm genuine
            records or flag discrepancies directly to the Admin Dashboard.
          </p>
        </div>
      </div>

      {toast && (
        <div className="portal-alert ok" role="status">
          <Icon name="shieldCheck" />
          <span>{toast}</span>
        </div>
      )}

      {/* Auditor KPI Bar */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <span>Unchecked Transactions</span>
          <strong className="mono-num">{summary.uncheckedTx}</strong>
          <small>Awaiting auditor sign-off</small>
        </div>
        <div className="dash-kpi-card">
          <span>Confirmed Real</span>
          <strong className="mono-num" style={{ color: 'var(--brand-emerald)' }}>
            {summary.verified}
          </strong>
          <small>Verified genuine records</small>
        </div>
        <div className="dash-kpi-card">
          <span>Flagged Discrepancies</span>
          <strong className="mono-num" style={{ color: summary.flagged > 0 ? '#b91c1c' : undefined }}>
            {summary.flagged}
          </strong>
          <small>Escalated to Admin immediately</small>
        </div>
        <div className="dash-kpi-card">
          <span>System Stock Value</span>
          <strong className="mono-num">{formatNaira(summary.stockValuation)}</strong>
          <small>Across {medicines.length} pharmacy medicines</small>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="studio-header-row" style={{ marginBottom: 16 }}>
        <div className="studio-cat-pills">
          <button
            type="button"
            className={tab === 'transactions' ? 'studio-cat-pill active' : 'studio-cat-pill'}
            onClick={() => setTab('transactions')}
          >
            Transactions Audit ({transactions.length})
          </button>
          <button
            type="button"
            className={tab === 'stock' ? 'studio-cat-pill active' : 'studio-cat-pill'}
            onClick={() => setTab('stock')}
          >
            Physical Stock Check ({medicines.length})
          </button>
          <button
            type="button"
            className={tab === 'logs' ? 'studio-cat-pill active' : 'studio-cat-pill'}
            onClick={() => setTab('logs')}
          >
            Full Activity Log ({logs.length})
          </button>
        </div>

        <div className="studio-search-box" style={{ minWidth: 250 }}>
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search receipts, staff, medicines…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {tab === 'transactions' ? (
        <div className="portal-card">
          <h2>All Pharmacy &amp; Laboratory Transactions</h2>
          {transactions.length === 0 ? (
            <p className="portal-sub">No transactions found yet.</p>
          ) : (
            <div className="queue-list">
              {transactions.map((tx) => {
                const verdict = auditMap.get(tx.key)
                return (
                  <div key={tx.key} className="audit-row-card">
                    <div className="audit-row-main">
                      <div className="queue-top-tags">
                        <span className="mono-num studio-code">{tx.refCode}</span>
                        <span className="studio-dept">{tx.paymentMethod}</span>
                        {verdict ? (
                          <span
                            className={
                              verdict.status === 'verified'
                                ? 'flag-pill flag-normal'
                                : 'flag-pill flag-high'
                            }
                          >
                            {verdict.status === 'verified' ? '✓ Verified Real' : '⚑ Flagged'}
                          </span>
                        ) : (
                          <span className="req-status-pill st-pending">Unchecked</span>
                        )}
                      </div>
                      <strong>
                        {tx.title} — <span className="mono-num">{formatNaira(tx.amountNgn)}</span>
                      </strong>
                      <span className="queue-sub">
                        {tx.subtitle} · Recorded by <b>{tx.staffName}</b> ·{' '}
                        {new Date(tx.createdAt).toLocaleString('en-NG')}
                      </span>
                      {verdict && (
                        <span className="audit-verdict-note">
                          Audit note ({verdict.auditorName}): {verdict.note}
                        </span>
                      )}
                    </div>

                    <div className="audit-controls">
                      <input
                        type="text"
                        placeholder="Optional audit note…"
                        value={noteByKey[tx.key] ?? ''}
                        onChange={(e) =>
                          setNoteByKey((prev) => ({ ...prev, [tx.key]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-portal-ghost accent"
                        onClick={() => handleVerdictTx(tx, 'verified')}
                      >
                        ✓ Confirm Real
                      </button>
                      <button
                        type="button"
                        className="btn-portal-ghost danger"
                        onClick={() => handleVerdictTx(tx, 'flagged')}
                      >
                        ⚑ Flag
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : tab === 'stock' ? (
        <div className="portal-card">
          <h2>Physical Shelf Count vs. System Stock</h2>
          <p className="portal-sub" style={{ marginBottom: 14 }}>
            Count the actual packs on the shelf and enter the number below. Any mismatch highlights
            in red so you can flag it for Admin investigation.
          </p>
          <div className="queue-list">
            {filteredMeds.map((med) => {
              const verdict = auditMap.get(`inventory_stock:${med.id}`)
              const rawVal = physicalCountByMed[med.id]
              const hasTyped = rawVal !== undefined && rawVal !== ''
              const actual = hasTyped ? Number(rawVal) : med.stockQty
              const variance = actual - med.stockQty
              return (
                <div key={med.id} className="audit-row-card">
                  <div className="audit-row-main">
                    <div className="queue-top-tags">
                      <span className="mono-num studio-code">{med.sku}</span>
                      <span className="studio-dept">{med.category}</span>
                      {verdict && (
                        <span
                          className={
                            verdict.status === 'verified'
                              ? 'flag-pill flag-normal'
                              : 'flag-pill flag-high'
                          }
                        >
                          {verdict.status === 'verified' ? '✓ Count Verified' : '⚑ Variance Flagged'}
                        </span>
                      )}
                    </div>
                    <strong>{med.name}</strong>
                    <span className="queue-sub mono-num">
                      System Stock: <b>{med.stockQty}</b> {med.unit} · Unit Price:{' '}
                      {formatNaira(med.sellingPriceNgn)} · Batch {med.batchNumber}
                    </span>
                    {verdict && (
                      <span className="audit-verdict-note">
                        Last check ({verdict.auditorName}): {verdict.note}
                      </span>
                    )}
                  </div>

                  <div className="audit-controls">
                    <label className="audit-count-label">
                      <span>Physical Count</span>
                      <input
                        type="number"
                        min={0}
                        placeholder={String(med.stockQty)}
                        value={rawVal ?? ''}
                        onChange={(e) =>
                          setPhysicalCountByMed((prev) => ({ ...prev, [med.id]: e.target.value }))
                        }
                      />
                    </label>
                    {hasTyped && (
                      <span
                        className={
                          variance === 0 ? 'flag-pill flag-normal' : 'flag-pill flag-high'
                        }
                      >
                        {variance === 0
                          ? 'Match (0)'
                          : variance > 0
                            ? `Excess (+${variance})`
                            : `Missing (${variance})`}
                      </span>
                    )}
                    <button
                      type="button"
                      className="btn-portal-ghost accent"
                      onClick={() => handleVerdictStock(med, 'verified')}
                    >
                      ✓ Verify
                    </button>
                    <button
                      type="button"
                      className="btn-portal-ghost danger"
                      onClick={() => handleVerdictStock(med, 'flagged')}
                    >
                      ⚑ Flag Variance
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="portal-card">
          <div className="studio-header-row" style={{ marginBottom: 14 }}>
            <h2 style={{ margin: 0 }}>Complete Audit Trail</h2>
            <div className="studio-cat-pills">
              {LOG_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={logCategory === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setLogCategory(cat)}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="queue-list">
            {filteredLogs.map((log) => (
              <div key={log.id} className="queue-row">
                <div>
                  <div className="queue-top-tags">
                    <span className="mono-num studio-code">{log.category.toUpperCase()}</span>
                    <span
                      className={
                        log.severity === 'flag'
                          ? 'flag-pill flag-high'
                          : log.severity === 'warning'
                            ? 'req-status-pill st-pending_approval'
                            : 'flag-pill flag-normal'
                      }
                    >
                      {log.action}
                    </span>
                  </div>
                  <strong>{log.summary}</strong>
                  <span className="queue-sub">
                    By <b>{log.actorName}</b> ({log.actorRole}) ·{' '}
                    {new Date(log.createdAt).toLocaleString('en-NG')}
                  </span>
                </div>
                {log.amountNgn !== undefined && (
                  <span className="mono-num pick-price">{formatNaira(log.amountNgn)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <SweetConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />
    </div>
  )
}
