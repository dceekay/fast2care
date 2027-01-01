import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/ui/Icon'
import { formatNaira } from '../data/labTests'
import { LIMS_DATA_UPDATED_EVENT, limsStore } from '../services/limsStore'
import { OPS_DATA_UPDATED_EVENT, opsStore, type ExpenseRecord } from '../services/opsStore'
import {
  pharmacyDb,
  type PharmacyMedicine,
  type PharmacySale,
  type PharmacyStockIntake,
} from '../services/pharmacyDb'
import type { ActivityCategory, ActivityLogItem, AuditRecord, LabRequest } from '../types/lims'

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'all'

type ChartBucket = {
  label: string
  labNgn: number
  rxNgn: number
}

const LOG_FILTER_CATS: readonly ('all' | ActivityCategory)[] = [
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

function isInTimeframe(isoDate: string, tf: Timeframe, nowMs: number): boolean {
  if (tf === 'all') return true
  const t = Date.parse(isoDate)
  if (!Number.isFinite(t)) return false
  const now = new Date(nowMs)
  if (tf === 'daily') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    return t >= startOfToday
  }
  if (tf === 'weekly') {
    return t >= nowMs - 7 * 24 * 60 * 60 * 1000
  }
  // monthly: current calendar month
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  return t >= startOfMonth
}

function isInPreviousPeriod(isoDate: string, tf: Timeframe, nowMs: number): boolean {
  if (tf === 'all') return false
  const t = Date.parse(isoDate)
  if (!Number.isFinite(t)) return false
  const now = new Date(nowMs)
  if (tf === 'daily') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000
    return t >= startOfYesterday && t < startOfToday
  }
  if (tf === 'weekly') {
    const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000
    const fourteenDaysAgo = nowMs - 14 * 24 * 60 * 60 * 1000
    return t >= fourteenDaysAgo && t < sevenDaysAgo
  }
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime()
  return t >= startOfPrevMonth && t < startOfMonth
}

export function AdminDashboardPage() {
  const [timeframe, setTimeframe] = useState<Timeframe>('monthly')
  const [nowMs] = useState<number>(() => Date.now())
  const [logFilter, setLogFilter] = useState<'all' | ActivityCategory>('all')
  const [requests, setRequests] = useState<LabRequest[]>(() => limsStore.listRequests())
  const [patientsCount, setPatientsCount] = useState(() => limsStore.listPatients().length)
  const [templatesCount, setTemplatesCount] = useState(() => limsStore.listTemplates().length)
  const [audits, setAudits] = useState<AuditRecord[]>(() => limsStore.listAuditRecords())
  const [logs, setLogs] = useState<ActivityLogItem[]>(() => limsStore.listActivityLogs())
  const [medicines, setMedicines] = useState<PharmacyMedicine[]>([])
  const [sales, setSales] = useState<PharmacySale[]>([])
  const [stockIntakes, setStockIntakes] = useState<PharmacyStockIntake[]>([])
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => opsStore.listExpenses())

  const refreshSync = useCallback(() => {
    setRequests(limsStore.listRequests())
    setPatientsCount(limsStore.listPatients().length)
    setTemplatesCount(limsStore.listTemplates().length)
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
        // Ignore IndexedDB error
      }
    }
    void loadPharmacy()
    window.addEventListener(LIMS_DATA_UPDATED_EVENT, refreshSync)
    window.addEventListener(OPS_DATA_UPDATED_EVENT, refreshSync)
    return () => {
      cancelled = true
      window.removeEventListener(LIMS_DATA_UPDATED_EVENT, refreshSync)
      window.removeEventListener(OPS_DATA_UPDATED_EVENT, refreshSync)
    }
  }, [refreshSync])

  const analytics = useMemo(() => {
    const medCostById = new Map(medicines.map((m) => [m.id, m.costPriceNgn]))

    const filteredReqs = requests.filter((r) => isInTimeframe(r.createdAt, timeframe, nowMs))
    const filteredSales = sales.filter((s) => isInTimeframe(s.createdAt, timeframe, nowMs))

    const labRevenue = filteredReqs.reduce(
      (sum, r) => sum + Math.max(0, r.template.priceNgn - (r.discountNgn || 0)),
      0,
    )
    const rxRevenue = filteredSales.reduce((sum, s) => sum + s.netTotalNgn, 0)
    const combinedRevenue = labRevenue + rxRevenue

    const totalDiscounts =
      filteredReqs.reduce((sum, r) => sum + (r.discountNgn || 0), 0) +
      filteredSales.reduce((sum, s) => sum + (s.discountNgn || 0), 0)

    const rxEstCost = filteredSales.reduce(
      (sum, s) =>
        sum +
        s.items.reduce(
          (itemSum, item) => itemSum + (medCostById.get(item.medicineId) ?? 0) * item.qty,
          0,
        ),
      0,
    )
    const rxEstProfit = Math.max(0, rxRevenue - rxEstCost)

    // Previous period comparison for growth %
    const prevLab = requests
      .filter((r) => isInPreviousPeriod(r.createdAt, timeframe, nowMs))
      .reduce((sum, r) => sum + Math.max(0, r.template.priceNgn - (r.discountNgn || 0)), 0)
    const prevRx = sales
      .filter((s) => isInPreviousPeriod(s.createdAt, timeframe, nowMs))
      .reduce((sum, s) => sum + s.netTotalNgn, 0)
    const prevTotal = prevLab + prevRx
    const growthPct =
      timeframe === 'all'
        ? null
        : prevTotal > 0
          ? Math.round(((combinedRevenue - prevTotal) / prevTotal) * 100)
          : combinedRevenue > 0
            ? 100
            : 0

    const stockValue = medicines.reduce((sum, m) => sum + m.stockQty * m.sellingPriceNgn, 0)
    const lowStock = medicines.filter((m) => m.stockQty <= m.reorderLevel).length

    // Build chart buckets
    const buckets: ChartBucket[] = []
    const now = new Date(nowMs)
    if (timeframe === 'daily') {
      const blocks = [
        { label: '00–06h', from: 0, to: 6 },
        { label: '06–10h', from: 6, to: 10 },
        { label: '10–14h', from: 10, to: 14 },
        { label: '14–18h', from: 14, to: 18 },
        { label: '18–24h', from: 18, to: 24 },
      ]
      for (const b of blocks) {
        const labNgn = filteredReqs
          .filter((r) => {
            const h = new Date(r.createdAt).getHours()
            return h >= b.from && h < b.to
          })
          .reduce((s, r) => s + Math.max(0, r.template.priceNgn - (r.discountNgn || 0)), 0)
        const rxNgn = filteredSales
          .filter((sale) => {
            const h = new Date(sale.createdAt).getHours()
            return h >= b.from && h < b.to
          })
          .reduce((s, sale) => s + sale.netTotalNgn, 0)
        buckets.push({ label: b.label, labNgn, rxNgn })
      }
    } else if (timeframe === 'weekly') {
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
        const dayStr = d.toISOString().slice(0, 10)
        const label = d.toLocaleDateString('en-NG', { weekday: 'short' })
        const labNgn = requests
          .filter((r) => r.createdAt.slice(0, 10) === dayStr)
          .reduce((s, r) => s + Math.max(0, r.template.priceNgn - (r.discountNgn || 0)), 0)
        const rxNgn = sales
          .filter((sale) => sale.createdAt.slice(0, 10) === dayStr)
          .reduce((s, sale) => s + sale.netTotalNgn, 0)
        buckets.push({ label, labNgn, rxNgn })
      }
    } else {
      // Monthly or All-Time: last 6 calendar months
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        const label = d.toLocaleDateString('en-NG', { month: 'short' })
        const labNgn = requests
          .filter((r) => r.createdAt.slice(0, 7) === ym)
          .reduce((s, r) => s + Math.max(0, r.template.priceNgn - (r.discountNgn || 0)), 0)
        const rxNgn = sales
          .filter((sale) => sale.createdAt.slice(0, 7) === ym)
          .reduce((s, sale) => s + sale.netTotalNgn, 0)
        buckets.push({ label, labNgn, rxNgn })
      }
    }

    const maxBucket = Math.max(1000, ...buckets.map((b) => b.labNgn + b.rxNgn))

    return {
      labRevenue,
      rxRevenue,
      combinedRevenue,
      totalDiscounts,
      rxEstProfit,
      growthPct,
      stockValue,
      lowStock,
      filteredReqsCount: filteredReqs.length,
      filteredSalesCount: filteredSales.length,
      buckets,
      maxBucket,
    }
  }, [requests, sales, medicines, timeframe, nowMs])

  const flaggedAudits = useMemo(
    () => audits.filter((a) => a.status === 'flagged'),
    [audits],
  )

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs.slice(0, 40)
    return logs.filter((l) => l.category === logFilter).slice(0, 40)
  }, [logs, logFilter])

  return (
    <div className="portal-page">
      <div className="portal-page-header studio-header-row">
        <div>
          <p className="portal-kicker">FAST2CARE KANO · EXECUTIVE ANALYTICS &amp; AUDIT LOG</p>
          <h1>Center Growth &amp; Activity</h1>
          <p className="portal-sub">
            Switch between Daily, Weekly, Monthly, or All-Time performance across Laboratory and
            Pharmacy, with every staff action logged clearly.
          </p>
        </div>

        {/* Selectable Timeframe Switcher */}
        <div className="studio-cat-pills" role="group" aria-label="Analytics timeframe">
          {(
            [
              ['daily', 'Daily (Today)'],
              ['weekly', 'Last 7 Days'],
              ['monthly', 'Monthly Growth'],
              ['all', 'All Time'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={timeframe === key ? 'studio-cat-pill active' : 'studio-cat-pill'}
              onClick={() => setTimeframe(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Auditor Discrepancy Alert Banner */}
      {flaggedAudits.length > 0 && (
        <div className="portal-alert err" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="shieldCheck" />
            <span>
              <strong>{flaggedAudits.length} Auditor Discrepancy Alert(s):</strong>{' '}
              {flaggedAudits[0].targetLabel} — {flaggedAudits[0].note}
            </span>
          </div>
          <Link to="/portal/audit" className="btn-portal-ghost danger">
            Review in Audit
          </Link>
        </div>
      )}

      {/* Executive KPI Cards */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <span>Combined Revenue ({timeframe})</span>
          <strong className="mono-num">{formatNaira(analytics.combinedRevenue)}</strong>
          <small>
            {analytics.growthPct !== null
              ? `${analytics.growthPct >= 0 ? '▲ +' : '▼ '}${analytics.growthPct}% vs prior period`
              : `${analytics.filteredReqsCount} lab + ${analytics.filteredSalesCount} pharmacy`}
          </small>
        </div>

        <div className="dash-kpi-card">
          <span>Pharmacy Sales &amp; Est. Margin</span>
          <strong className="mono-num">{formatNaira(analytics.rxRevenue)}</strong>
          <small>
            Est. profit {formatNaira(analytics.rxEstProfit)} · {analytics.filteredSalesCount}{' '}
            receipt(s)
          </small>
        </div>

        <div className="dash-kpi-card">
          <span>Laboratory Revenue</span>
          <strong className="mono-num">{formatNaira(analytics.labRevenue)}</strong>
          <small>
            {analytics.filteredReqsCount} test(s) · Discounts{' '}
            {formatNaira(analytics.totalDiscounts)}
          </small>
        </div>

        <div className="dash-kpi-card">
          <span>Expenses ({timeframe})</span>
          <strong className="mono-num">
            {formatNaira(
              expenses
                .filter((e) => isInTimeframe(`${e.date}T12:00:00.000Z`, timeframe, nowMs))
                .reduce((sum, e) => sum + e.amountNgn, 0),
            )}
          </strong>
          <small>
            Net:{' '}
            {formatNaira(
              analytics.combinedRevenue -
                expenses
                  .filter((e) => isInTimeframe(`${e.date}T12:00:00.000Z`, timeframe, nowMs))
                  .reduce((sum, e) => sum + e.amountNgn, 0),
            )}{' '}
            · <Link to="/portal/expenses">Open Ledger →</Link>
          </small>
        </div>

        <div className="dash-kpi-card">
          <span>Pharmacy Stock &amp; Intakes</span>
          <strong className="mono-num">{formatNaira(analytics.stockValue)}</strong>
          <small>
            {medicines.length} items ({analytics.lowStock} low) ·{' '}
            {stockIntakes.reduce((sum, i) => sum + i.unitsAdded, 0)} units received ({stockIntakes.length} GRN) · {patientsCount} pts / {templatesCount} tests
          </small>
        </div>
      </div>

      {/* Revenue & Growth Chart */}
      <div className="portal-card" style={{ marginBottom: 22 }}>
        <div className="studio-header-row" style={{ marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0 }}>Lab vs. Pharmacy Revenue Trend</h2>
            <span className="portal-sub">
              Stacked Naira performance by{' '}
              {timeframe === 'daily'
                ? 'time block today'
                : timeframe === 'weekly'
                  ? 'day (last 7 days)'
                  : 'month (last 6 months)'}
            </span>
          </div>
          <div className="chart-legend">
            <span>
              <i style={{ background: '#1e286d' }} /> Laboratory
            </span>
            <span>
              <i style={{ background: '#058743' }} /> Pharmacy
            </span>
          </div>
        </div>

        <div className="growth-chart-grid">
          {analytics.buckets.map((b) => {
            const total = b.labNgn + b.rxNgn
            const labPct = Math.round((b.labNgn / analytics.maxBucket) * 100)
            const rxPct = Math.round((b.rxNgn / analytics.maxBucket) * 100)
            return (
              <div key={b.label} className="growth-bar-col">
                <span className="mono-num growth-bar-val">
                  {total > 0 ? `₦${Math.round(total / 1000)}k` : '₦0'}
                </span>
                <div className="growth-bar-track" aria-label={`${b.label}: ${formatNaira(total)}`}>
                  <div
                    className="growth-bar-seg rx"
                    style={{ height: `${rxPct}%` }}
                    title={`Pharmacy: ${formatNaira(b.rxNgn)}`}
                  />
                  <div
                    className="growth-bar-seg lab"
                    style={{ height: `${labPct}%` }}
                    title={`Laboratory: ${formatNaira(b.labNgn)}`}
                  />
                </div>
                <span className="growth-bar-label">{b.label}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Quick Navigation */}
      <div className="dash-quick-grid" style={{ marginBottom: 22 }}>
        <Link to="/portal/pharmacy" className="dash-quick-card">
          <Icon name="pill" />
          <strong>Pharmacy Counter</strong>
          <span>Dispense medicines, track shelves &amp; print receipts</span>
        </Link>
        <Link to="/portal/audit" className="dash-quick-card">
          <Icon name="shieldCheck" />
          <strong>Audit &amp; Verification</strong>
          <span>{flaggedAudits.length} flagged · verify transactions &amp; shelf counts</span>
        </Link>
        <Link to="/portal/studio" className="dash-quick-card">
          <Icon name="spark" />
          <strong>Lab Studio &amp; Custom Prices</strong>
          <span>Update test Naira prices live on the public Fast2Care site</span>
        </Link>
        <Link to="/portal/users" className="dash-quick-card">
          <Icon name="lock" />
          <strong>Staff &amp; Roles (RBAC)</strong>
          <span>Manage Admin, Reception, MLS, Tech, Pharmacist &amp; Auditor</span>
        </Link>
      </div>

      {/* Complete Admin Activity Log */}
      <div className="portal-card">
        <div className="studio-header-row" style={{ marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0 }}>Complete Staff &amp; System Activity Log</h2>
            <span className="portal-sub">
              Every login, sale, restock, lab order, price change, and auditor verdict is recorded
              automatically.
            </span>
          </div>
          <div className="studio-cat-pills">
            {LOG_FILTER_CATS.map((cat) => (
              <button
                key={cat}
                type="button"
                className={logFilter === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setLogFilter(cat)}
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
    </div>
  )
}
