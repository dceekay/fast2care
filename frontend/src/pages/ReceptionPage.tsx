import { useMemo, useState, type FormEvent } from 'react'
import { PrintDocumentModal } from '../components/portal/PrintDocumentModal'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { apiBridge } from '../services/apiBridge'
import { limsStore } from '../services/limsStore'
import { sendAppNotification } from '../services/notifications'
import { playOneShotChime } from '../services/soundAlert'
import type { LabRequest, LabTemplate, PatientRecord, PaymentMethod } from '../types/lims'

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

export function ReceptionPage() {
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

  const [printBatch, setPrintBatch] = useState<LabRequest[] | null>(null)
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<string | null>(null)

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
    setPrintBatch(created)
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
      <div className="portal-page-header">
        <div>
          <p className="portal-kicker">RECEPTION DESK · FAST 2-STEP CHECK-IN</p>
          <h1>Register Patient &amp; Print QR Receipt</h1>
          <p className="portal-sub">
            Simple front-desk flow: register the patient, tick tests using live Admin prices, apply
            any eligible customer discount, and hand over their home-result QR slip.
          </p>
        </div>
      </div>

      {toast && (
        <div className="portal-alert ok" role="status">
          <Icon name="check" />
          <span>{toast}</span>
        </div>
      )}

      <form className="reception-grid" onSubmit={handleCreateOrder}>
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

      {/* Recent Reception Orders Queue */}
      <div className="portal-card" style={{ marginTop: 20 }}>
        <h2>Recent Orders ({requests.length})</h2>
        <div className="queue-list">
          {requests.slice(0, 12).map((req) => (
            <div key={req.id} className="queue-row">
              <div>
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
                  {req.patient.phone} · Paid{' '}
                  <strong className="mono-num">
                    {formatNaira(Math.max(0, req.template.priceNgn - (req.discountNgn || 0)))}
                  </strong>
                  {req.discountNgn > 0 && ` (incl. ${formatNaira(req.discountNgn)} discount)`}
                </span>
              </div>

              <div className="studio-card-actions">
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setPrintBatch([req])}
                >
                  QR Receipt
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {printBatch && (
        <PrintDocumentModal
          mode="receipt"
          requests={printBatch}
          onClose={() => setPrintBatch(null)}
        />
      )}

      <SweetConfirmModal
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />
    </div>
  )
}
