import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PrintDocumentModal } from '../components/portal/PrintDocumentModal'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { SITE_INFO } from '../data/siteInfo'
import { apiBridge } from '../services/apiBridge'
import { LIMS_DATA_UPDATED_EVENT, limsStore } from '../services/limsStore'
import { sendAppNotification } from '../services/notifications'
import { playOneShotChime } from '../services/soundAlert'
import type { LabRequest, LabTemplate, PatientRecord, PaymentMethod } from '../types/lims'

type ReceptionStageFilter = 'all' | 'pending' | 'sample_collected' | 'pending_approval' | 'completed'

function buildPatientWhatsappUrl(req: LabRequest): string {
  const digits = req.patient.phone.replace(/[^\d]/g, '')
  const waTarget = digits.startsWith('0')
    ? `234${digits.slice(1)}`
    : digits.startsWith('234')
      ? digits
      : SITE_INFO.whatsappNumber
  const verifyUrl = `${window.location.origin}/verify/lab/${encodeURIComponent(req.requestNumber)}`
  const msg =
    req.status === 'completed'
      ? `Hello ${req.patient.fullName}, your Fast2Care result for ${req.template.name} (${req.requestNumber}) is READY! View & verify from home here: ${verifyUrl}`
      : `Hello ${req.patient.fullName}, thank you for visiting Fast2Care Kano. Check your live status for ${req.template.name} (${req.requestNumber}) from home here: ${verifyUrl}`
  return `https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`
}

const POPULAR_TEMPLATE_IDS: readonly string[] = [
  'fbc',
  'mp-widal',
  'fbs-rbs',
  'urinalysis',
  'rad-obstetric-uss',
  'rad-abdominopelvic-uss',
  'rad-chest-xray-report',
  'rad-ecg-12lead',
] as const

const SEARCH_ALIASES: Record<string, readonly string[]> = {
  scan: ['ultrasound', 'uss', 'echo', 'doppler', 'radiology'],
  uss: ['ultrasound', 'scan', 'radiology'],
  ultrasound: ['uss', 'scan', 'obstetric', 'pelvic', 'abdominal'],
  xray: ['x-ray', 'radiograph', 'chest', 'spine', 'limb'],
  'x-ray': ['xray', 'radiograph', 'chest', 'spine', 'limb'],
  pregnancy: ['obstetric', 'pt', 'hcg', 'pelvic'],
  heart: ['ecg', 'echo', 'lipid', 'cardiology'],
  malaria: ['mp', 'widal', 'parasite'],
  typhoid: ['widal', 'mp'],
  sugar: ['fbs', 'rbs', 'glucose', 'hba1c', 'diabetes'],
  blood: ['fbc', 'pcv', 'genotype', 'grouping', 'hb'],
  kidney: ['renal', 'e/u/cr', 'creatinine', 'urea'],
  liver: ['lft', 'bilirubin', 'hepatitis'],
  ulcer: ['h. pylori', 'pylori', 'stool'],
  urine: ['urinalysis', 'm/c/s', 'mcs'],
  hep: ['hepatitis', 'hbsag', 'hcv'],
}

function matchesSmartTemplateQuery(tpl: LabTemplate, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true
  const haystack = `${tpl.name} ${tpl.code} ${tpl.category} ${tpl.specimen} ${tpl.notes}`.toLowerCase()
  const tokens = q.split(/\s+/).filter(Boolean)
  return tokens.every((tok) => {
    if (haystack.includes(tok)) return true
    const aliases = SEARCH_ALIASES[tok]
    return aliases ? aliases.some((alias) => haystack.includes(alias)) : false
  })
}

export function ReceptionPage({ view = 'booking' }: { view?: 'booking' | 'orders' }) {
  const { user } = useAuth()
  const [patients, setPatients] = useState<PatientRecord[]>(() => limsStore.listPatients())
  const [requests, setRequests] = useState<LabRequest[]>(() => limsStore.listRequests())
  const templates = useMemo<LabTemplate[]>(
    () => limsStore.listTemplates().filter((t) => t.isActive),
    [],
  )

  // Step 1: Patient state
  const [selectedPatientId, setSelectedPatientId] = useState<string>('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState<PatientRecord['gender']>('male')
  const [referringHospital, setReferringHospital] = useState('Walk-In Self Request')

  // Step 2: Order state
  const [testSearch, setTestSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [selectedTplIds, setSelectedTplIds] = useState<string[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [discountNgn, setDiscountNgn] = useState('0')
  const [clinicalNotes, setClinicalNotes] = useState('')

  const [printModal, setPrintModal] = useState<{
    mode: 'receipt' | 'report'
    requests: LabRequest[]
  } | null>(null)
  const [stageFilter, setStageFilter] = useState<ReceptionStageFilter>('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const orderFormRef = useRef<HTMLFormElement | null>(null)

  // Live refresh when Lab updates sample collection or finalizes a result
  useEffect(() => {
    let cancelled = false
    const syncRemote = async () => {
      const remote = await apiBridge.fetchRemoteLabRequests()
      if (cancelled || !remote?.requests) return
      const local = limsStore.listRequests()
      const merged = [...local]
      for (const r of remote.requests) {
        const idx = merged.findIndex((m) => m.id === r.id || m.requestNumber === r.requestNumber)
        if (idx === -1) merged.unshift(r)
        else merged[idx] = r
      }
      setRequests(merged)
    }
    void syncRemote()
    const onUpdate = () => {
      setRequests(limsStore.listRequests())
      void syncRemote()
    }
    window.addEventListener(LIMS_DATA_UPDATED_EVENT, onUpdate)
    window.addEventListener('f2c:sse-lab-event', onUpdate)
    return () => {
      cancelled = true
      window.removeEventListener(LIMS_DATA_UPDATED_EVENT, onUpdate)
      window.removeEventListener('f2c:sse-lab-event', onUpdate)
    }
  }, [])

  const stageCounts = useMemo(() => {
    let pending = 0
    let collected = 0
    let approval = 0
    let completed = 0
    for (const r of requests) {
      if (r.status === 'pending') pending += 1
      else if (r.status === 'sample_collected' || r.status === 'in_progress') collected += 1
      else if (r.status === 'pending_approval') approval += 1
      else if (r.status === 'completed') completed += 1
    }
    return { all: requests.length, pending, collected, approval, completed }
  }, [requests])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return requests.filter((req) => {
      if (stageFilter === 'pending' && req.status !== 'pending') return false
      if (
        stageFilter === 'sample_collected' &&
        req.status !== 'sample_collected' &&
        req.status !== 'in_progress'
      ) {
        return false
      }
      if (stageFilter === 'pending_approval' && req.status !== 'pending_approval') return false
      if (stageFilter === 'completed' && req.status !== 'completed') return false
      if (!q) return true
      return (
        req.patient.fullName.toLowerCase().includes(q) ||
        req.patient.phone.toLowerCase().includes(q) ||
        req.requestNumber.toLowerCase().includes(q) ||
        req.template.name.toLowerCase().includes(q)
      )
    })
  }, [requests, stageFilter, orderSearch])

  const handleStartNewTest = () => {
    setSelectedPatientId('')
    setFullName('')
    setPhone('')
    setAge('')
    setSelectedTplIds([])
    setDiscountNgn('0')
    setClinicalNotes('')
    window.setTimeout(() => {
      orderFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  const templateCategories = useMemo(() => {
    const cats = Array.from(new Set(templates.map((t) => t.category)))
    return ['All', ...cats]
  }, [templates])

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false
      return matchesSmartTemplateQuery(t, testSearch)
    })
  }, [templates, testSearch, selectedCategory])

  const popularTemplates = useMemo(
    () =>
      POPULAR_TEMPLATE_IDS.map((id) => templates.find((t) => t.id === id)).filter(
        (t): t is LabTemplate => Boolean(t),
      ),
    [templates],
  )

  const selectedTemplates = useMemo(
    () => templates.filter((t) => selectedTplIds.includes(t.id)),
    [templates, selectedTplIds],
  )

  const subtotal = selectedTemplates.reduce((sum, t) => sum + t.priceNgn, 0)
  const cleanDiscount = Math.max(0, Math.min(subtotal, Math.round(Number(discountNgn) || 0)))
  const netTotal = Math.max(0, subtotal - cleanDiscount)

  const toggleTpl = (id: string) => {
    setSelectedTplIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleSelectReturning = (ptId: string) => {
    setSelectedPatientId(ptId)
    const pt = patients.find((p) => p.id === ptId)
    if (pt) {
      setFullName(pt.fullName)
      setPhone(pt.phone)
      setAge(pt.age !== null ? String(pt.age) : '')
      setGender(pt.gender)
      setReferringHospital(pt.referringHospital)
    }
  }

  const executeCreateOrder = () => {
    if (!user || selectedTplIds.length === 0 || !fullName.trim()) return

    let patient = patients.find((p) => p.id === selectedPatientId)
    if (!patient) {
      patient = limsStore.createPatient({
        fullName,
        phone,
        age: age ? Number(age) : null,
        gender,
        address: 'Rijiyar Zaki, Kano',
        referringHospital,
      })
    }

    const created = limsStore.createLabOrders({
      patient,
      templateIds: selectedTplIds,
      paymentMethod,
      discountNgn: cleanDiscount,
      clinicalNotes,
      referringHospital,
      actor: user,
    })

    setConfirmConfig(null)
    setPatients(limsStore.listPatients())
    setRequests(limsStore.listRequests())
    setSelectedTplIds([])
    setDiscountNgn('0')
    setClinicalNotes('')
    setSelectedPatientId('')
    setFullName('')
    setPhone('')
    setAge('')
    setPrintModal({ mode: 'receipt', requests: created })
    void apiBridge.pushLabOrdersToMySql(patient, created)
    playOneShotChime('success')
    void sendAppNotification({
      title: `Test Request Sent to Lab — ${patient.fullName}`,
      body: `${created.length} test(s) sent: ${created.map((c) => c.template.name).join(', ')}.`,
      tag: `lab-order-${created[0]?.id ?? Date.now()}`,
      url: '/portal/laboratory',
    })
    setToast(`Created ${created.length} lab order(s) for ${patient.fullName} & alerted Lab.`)
    window.setTimeout(() => setToast(null), 3500)
  }

  const handleCreateOrder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || selectedTplIds.length === 0 || !fullName.trim()) return
    setConfirmConfig({
      tone: 'success',
      title: 'Are you sure you want to create this lab order?',
      message: 'Please confirm the patient name, selected tests, and payment before printing the receipt.',
      details: [
        { label: 'Patient', value: fullName.trim() },
        { label: 'Tests Ordered', value: `${selectedTplIds.length} test(s)` },
        { label: 'Payment Method', value: paymentMethod.toUpperCase() },
        ...(cleanDiscount > 0
          ? [{ label: 'Discount', value: `−${formatNaira(cleanDiscount)}` }]
          : []),
        { label: 'Amount to Collect', value: formatNaira(netTotal), highlight: true },
      ],
      confirmLabel: 'Yes, Create Order',
      cancelLabel: 'Go Back',
      onConfirm: executeCreateOrder,
    })
  }

  return (
    <div className="portal-page">
      <div className="rx-hero-banner rec-hero-banner">
        <div className="rx-hero-left">
          <div className="rx-live-status-row">
            <span className="rx-sync-chip mono-num">{stageCounts.pending} Pending</span>
            <span className="rx-sync-chip mono-num">{stageCounts.collected + stageCounts.approval} In Lab</span>
            <span className="rx-conn-badge online">{stageCounts.completed} Ready</span>
          </div>
          <h1>{view === 'booking' ? 'Book Test / Scan' : 'Test & Scan Orders'}</h1>
          <p>
            {view === 'booking'
              ? 'Register walk-in or returning patients, pick single or batch lab & radiology tests, and issue a QR receipt.'
              : 'Track live sample stages, print completed reports or receipts, and share links directly on WhatsApp.'}
          </p>
        </div>

        <div className="rx-hero-actions">
          {view === 'booking' ? (
            <>
              <button type="button" className="rx-hero-btn glass" onClick={handleStartNewTest}>
                <span>Reset Form</span>
              </button>
              <Link
                to="/portal/reception/orders"
                className="rx-hero-btn primary"
                style={{ textDecoration: 'none' }}
              >
                <span>View Orders ({stageCounts.all})</span>
              </Link>
            </>
          ) : (
            <Link
              to="/portal/reception"
              className="rx-hero-btn primary"
              style={{ textDecoration: 'none' }}
            >
              <Icon name="plus" />
              <span>Book New Test</span>
            </Link>
          )}
        </div>
      </div>

      {toast && (
        <div className="portal-alert ok" role="status">
          <Icon name="check" />
          <span>{toast}</span>
        </div>
      )}

      {view === 'booking' && (
        <form ref={orderFormRef} className="reception-grid" onSubmit={handleCreateOrder}>
        {/* Left: Step 1 Patient Details */}
        <div className="portal-card">
          <h2>1. Patient Information</h2>

          <div className="form-field">
            <label htmlFor="returning-pt">Returning Patient (Optional)</label>
            <select
              id="returning-pt"
              value={selectedPatientId}
              onChange={(e) => handleSelectReturning(e.target.value)}
            >
              <option value="">+ New Walk-In Patient</option>
              {patients.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.fullName} ({pt.mrn} · {pt.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="reception-fields-grid">
            <div className="form-field">
              <label htmlFor="pt-name">Full Name</label>
              <input
                id="pt-name"
                type="text"
                placeholder="e.g. Musa Abdullahi"
                value={fullName}
                onChange={(e) => {
                  setSelectedPatientId('')
                  setFullName(e.target.value)
                }}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="pt-phone">Phone / WhatsApp Number</label>
              <input
                id="pt-phone"
                type="tel"
                placeholder="080..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="pt-age">Age (Years)</label>
              <input
                id="pt-age"
                type="number"
                min={0}
                max={120}
                placeholder="e.g. 28"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="pt-gender">Gender</label>
              <select
                id="pt-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as PatientRecord['gender'])}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="form-field" style={{ marginTop: 12 }}>
            <label htmlFor="pt-ref">Referring Clinic / Notes</label>
            <input
              id="pt-ref"
              type="text"
              placeholder="Walk-In Self Request or Doctor/Clinic name"
              value={referringHospital}
              onChange={(e) => setReferringHospital(e.target.value)}
            />
          </div>

          <div className="form-field" style={{ marginTop: 12 }}>
            <label htmlFor="pt-notes">Clinical Note (Optional)</label>
            <input
              id="pt-notes"
              type="text"
              placeholder="e.g. Fasting since 9 PM, BUK student discount"
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Right: Step 2 Select Tests, Discount & Billing */}
        <div className="portal-card">
          <h2>2. Select Lab &amp; Radiology Tests ({filteredTemplates.length})</h2>

          <div className="studio-search-box" style={{ marginBottom: 10 }}>
            <Icon name="search" />
            <input
              type="search"
              placeholder="Just type anything: scan, ultrasound, x-ray, ecg, malaria, sugar, fbc, kidney…"
              value={testSearch}
              onChange={(e) => setTestSearch(e.target.value)}
            />
          </div>

          {!testSearch.trim() && popularTemplates.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <span className="pos-pay-label" style={{ marginBottom: 6 }}>
                Most Common Tests &amp; Scans (1-Tap)
              </span>
              <div className="studio-cat-pills">
                {popularTemplates.map((tpl) => {
                  const picked = selectedTplIds.includes(tpl.id)
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      className={picked ? 'studio-cat-pill active' : 'studio-cat-pill'}
                      onClick={() => toggleTpl(tpl.id)}
                    >
                      {picked ? '✓ ' : '+ '}
                      {tpl.name.split('(')[0].trim()}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="studio-cat-pills" style={{ marginBottom: 12 }}>
            {templateCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={selectedCategory === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="reception-test-picker">
            {filteredTemplates.map((tpl) => {
              const checked = selectedTplIds.includes(tpl.id)
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className={checked ? 'pick-test-row active' : 'pick-test-row'}
                  onClick={() => toggleTpl(tpl.id)}
                >
                  <div>
                    <strong>{tpl.name}</strong>
                    <span className="mono-num">
                      {tpl.code} · {tpl.category} · {tpl.turnaroundTime}
                    </span>
                  </div>
                  <span className="mono-num pick-price">{formatNaira(tpl.priceNgn)}</span>
                </button>
              )
            })}
          </div>

          <div className="reception-billing-box">
            <div className="reception-fields-grid">
              <div className="form-field">
                <label htmlFor="pay-method">Payment Method</label>
                <select
                  id="pay-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cash">Cash</option>
                  <option value="transfer">Bank Transfer</option>
                  <option value="card">POS Card</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="pay-discount">Customer Discount (₦)</label>
                <input
                  id="pay-discount"
                  type="number"
                  min={0}
                  step={100}
                  value={discountNgn}
                  onChange={(e) => setDiscountNgn(e.target.value)}
                />
              </div>
            </div>

            <div className="reception-total-bar">
              <div>
                <span>{selectedTemplates.length} test(s) selected</span>
                <strong className="mono-num">{formatNaira(netTotal)}</strong>
                {(selectedTemplates.length === 0 || !fullName.trim()) && (
                  <small className="reception-ready-hint">
                    {!fullName.trim()
                      ? 'Enter patient name on the left to continue'
                      : 'Tap at least 1 test above to enable checkout'}
                  </small>
                )}
              </div>
              <button
                type="submit"
                className="btn-create-order"
                disabled={selectedTemplates.length === 0 || !fullName.trim()}
              >
                <Icon name="qr" />
                <span>Create Order &amp; QR Slip</span>
              </button>
            </div>
          </div>
        </div>
      </form>
      )}

      {/* Reception Orders Queue (dedicated Orders page) */}
      {view === 'orders' && (
      <div className="portal-card rec-orders-card">
        <div className="studio-header-row" style={{ marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0 }}>Test &amp; Scan Orders ({filteredOrders.length})</h2>
            <span className="portal-sub">
              Filter by stage to track samples, print results or receipts, and notify patients.
            </span>
          </div>
          <div className="studio-search-box" style={{ minWidth: 240 }}>
            <Icon name="search" />
            <input
              type="search"
              placeholder="Search patient, phone, code, or test…"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="studio-cat-pills" style={{ marginBottom: 16 }}>
          {(
            [
              ['all', `All (${stageCounts.all})`],
              ['pending', `Pending (${stageCounts.pending})`],
              ['sample_collected', `Sample Collected (${stageCounts.collected})`],
              ['pending_approval', `Awaiting MLS (${stageCounts.approval})`],
              ['completed', `Completed (${stageCounts.completed})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={stageFilter === key ? 'studio-cat-pill active' : 'studio-cat-pill'}
              onClick={() => setStageFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredOrders.length === 0 ? (
          <p className="portal-sub">No orders match this stage right now.</p>
        ) : (
          <div className="queue-list">
            {filteredOrders.slice(0, 40).map((req) => (
              <div key={req.id} className="queue-row rec-order-row">
                <div className="rec-order-info">
                  <div className="queue-top-tags">
                    <span className="mono-num studio-code">{req.requestNumber}</span>
                    <span className={`req-status-pill st-${req.status}`}>
                      {req.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <strong>
                    {req.patient.fullName} — {req.template.name}
                  </strong>
                  <span className="queue-sub">
                    {req.patient.phone || 'No phone'} · Paid{' '}
                    <strong className="mono-num">
                      {formatNaira(Math.max(0, req.template.priceNgn - (req.discountNgn || 0)))}
                    </strong>
                    {req.discountNgn > 0 && ` (incl. ${formatNaira(req.discountNgn)} discount)`}
                  </span>
                </div>

                <div className="rec-row-actions">
                  {req.status === 'completed' && (
                    <button
                      type="button"
                      className="rec-btn-result"
                      onClick={() => setPrintModal({ mode: 'report', requests: [req] })}
                    >
                      <Icon name="qr" />
                      <span>Print Result</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="rec-btn-receipt"
                    onClick={() => setPrintModal({ mode: 'receipt', requests: [req] })}
                  >
                    Print Receipt
                  </button>
                  <a
                    href={buildPatientWhatsappUrl(req)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rec-btn-wa-icon"
                    title={`Share with ${req.patient.fullName} on WhatsApp`}
                    aria-label={`Share ${req.requestNumber} on WhatsApp`}
                  >
                    <Icon name="whatsapp" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {printModal && (
        <PrintDocumentModal
          mode={printModal.mode}
          requests={printModal.requests}
          onClose={() => setPrintModal(null)}
        />
      )}

      <SweetConfirmModal
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />
    </div>
  )
}
