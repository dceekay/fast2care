import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PrintDocumentModal } from '../components/portal/PrintDocumentModal'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { apiBridge } from '../services/apiBridge'
import { LIMS_DATA_UPDATED_EVENT, limsStore } from '../services/limsStore'
import { sendAppNotification } from '../services/notifications'
import { playOneShotChime } from '../services/soundAlert'
import type { LabRequest, LabRequestStatus } from '../types/lims'
import { evaluateFieldValue } from '../utils/clinicalFlags'

type QueueFilter = 'all' | 'pending' | 'sample_collected' | 'pending_approval' | 'completed'

export function LaboratoryPage({ department = 'lab' }: { department?: 'lab' | 'radiology' }) {
  const isRad = department === 'radiology'
  const { user, hasPermission } = useAuth()
  const canApprove = isRad ? hasPermission('radiology.approve') : hasPermission('lab.approve')
  const canEnterResult = isRad ? hasPermission('radiology.result') : hasPermission('lab.result')

  const matchesDepartment = (r: LabRequest) =>
    isRad ? r.template.category === 'Radiology' : r.template.category !== 'Radiology'

  const [requests, setRequests] = useState<LabRequest[]>(() =>
    limsStore.listRequests().filter(matchesDepartment),
  )
  const [filter, setFilter] = useState<QueueFilter>('all')
  const [activeReqId, setActiveReqId] = useState<string | null>(() => requests[0]?.id ?? null)

  const [draftValues, setDraftValues] = useState<Record<string, string | number | boolean>>(() => ({
    ...(requests[0]?.resultValues ?? {}),
  }))
  const [interpretation, setInterpretation] = useState<string>(
    () => requests[0]?.interpretation ?? '',
  )
  const [technicianNote, setTechnicianNote] = useState<string>(
    () => requests[0]?.technicianNote ?? '',
  )
  const [printReport, setPrintReport] = useState<LabRequest | null>(null)
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3600)
  }

  // Pull live orders from VPS MySQL on mount & whenever SSE signals a new request
  useEffect(() => {
    let cancelled = false
    const filterByDept = (list: LabRequest[]) =>
      list.filter((r) => (isRad ? r.template.category === 'Radiology' : r.template.category !== 'Radiology'))

    const syncRemote = async () => {
      const remote = await apiBridge.fetchRemoteLabRequests()
      if (cancelled || !remote?.requests) return
      const local = filterByDept(limsStore.listRequests())
      const merged = [...local]
      for (const r of filterByDept(remote.requests)) {
        const idx = merged.findIndex((m) => m.id === r.id || m.requestNumber === r.requestNumber)
        if (idx === -1) merged.unshift(r)
        else merged[idx] = r
      }
      setRequests(merged)
    }
    void syncRemote()
    const onRefresh = () => {
      setRequests(filterByDept(limsStore.listRequests()))
      void syncRemote()
    }
    window.addEventListener(LIMS_DATA_UPDATED_EVENT, onRefresh)
    window.addEventListener('f2c:sse-lab-event', onRefresh)
    return () => {
      cancelled = true
      window.removeEventListener(LIMS_DATA_UPDATED_EVENT, onRefresh)
      window.removeEventListener('f2c:sse-lab-event', onRefresh)
    }
  }, [isRad])

  const refreshAndSelect = (targetId?: string) => {
    const fresh = limsStore
      .listRequests()
      .filter((r) => (isRad ? r.template.category === 'Radiology' : r.template.category !== 'Radiology'))
    setRequests(fresh)
    const chosen = fresh.find((r) => r.id === (targetId ?? activeReqId)) ?? fresh[0] ?? null
    if (chosen) {
      setActiveReqId(chosen.id)
      setDraftValues({ ...chosen.resultValues })
      setInterpretation(chosen.interpretation)
      setTechnicianNote(chosen.technicianNote)
    }
  }

  const selectOrder = (req: LabRequest) => {
    setActiveReqId(req.id)
    setDraftValues({ ...req.resultValues })
    setInterpretation(req.interpretation)
    setTechnicianNote(req.technicianNote)
  }

  const filteredRequests = useMemo(() => {
    if (filter === 'all') return requests
    if (filter === 'sample_collected') {
      return requests.filter(
        (r) => r.status === 'sample_collected' || r.status === 'in_progress',
      )
    }
    return requests.filter((r) => r.status === filter)
  }, [requests, filter])

  const activeOrder = useMemo(
    () => requests.find((r) => r.id === activeReqId) ?? null,
    [requests, activeReqId],
  )

  const counts = useMemo(() => {
    const c: Record<LabRequestStatus | 'all', number> = {
      all: requests.length,
      pending: 0,
      sample_collected: 0,
      in_progress: 0,
      pending_approval: 0,
      completed: 0,
      cancelled: 0,
    }
    for (const r of requests) c[r.status] += 1
    return c
  }, [requests])

  const handleMarkCollected = () => {
    if (!user || !activeOrder) return
    setConfirmConfig({
      tone: 'confirm',
      title: isRad
        ? 'Are you sure the patient scan has started?'
        : 'Are you sure the sample has been collected?',
      message: isRad
        ? 'This will silence the radiology alarm and update the patient’s live QR status.'
        : 'This will silence the lab alarm and update the patient’s live QR status to "Sample Taken".',
      details: [
        { label: 'Order Code', value: activeOrder.requestNumber },
        { label: 'Patient', value: activeOrder.patient.fullName },
        { label: isRad ? 'Scan' : 'Test', value: activeOrder.template.name },
      ],
      confirmLabel: isRad ? 'Yes, Start Scan' : 'Yes, Mark Sample Taken',
      cancelLabel: 'Go Back',
      onConfirm: () => {
        limsStore.markSampleCollected(activeOrder.id, user)
        void apiBridge.markLabSampleCollectedRemote(activeOrder.id)
        setConfirmConfig(null)
        refreshAndSelect(activeOrder.id)
        playOneShotChime('success')
        void sendAppNotification({
          title: `${isRad ? 'Scan Started' : 'Sample Collected'} — ${activeOrder.requestNumber}`,
          body: `${activeOrder.template.name} for ${activeOrder.patient.fullName} is now in ${isRad ? 'Radiology' : 'the lab'}.`,
          tag: `collect-${activeOrder.id}`,
          url: isRad ? '/portal/radiology' : '/portal/laboratory',
        })
        showToast(
          'ok',
          isRad
            ? `Scan marked started for ${activeOrder.requestNumber}.`
            : `Sample marked collected for ${activeOrder.requestNumber}.`,
        )
      },
    })
  }

  const executeSave = (mode: 'draft' | 'submit_for_approval' | 'approve_and_sign') => {
    if (!user || !activeOrder) return
    try {
      const updated = limsStore.saveLabResults({
        requestId: activeOrder.id,
        resultValues: draftValues,
        interpretation,
        technicianNote,
        mode,
        actor: user,
      })
      void apiBridge.saveLabResultsRemote(updated)
      setConfirmConfig(null)
      refreshAndSelect(updated.id)
      if (mode === 'approve_and_sign') {
        playOneShotChime('ready')
        void sendAppNotification({
          title: `Test Result Ready — ${updated.patient.fullName}`,
          body: `${updated.template.name} (${updated.requestNumber}) is signed and ready for verification.`,
          tag: `ready-${updated.id}`,
          url: `/verify/lab/${encodeURIComponent(updated.requestNumber)}`,
        })
      } else if (mode === 'submit_for_approval') {
        playOneShotChime('alert')
        void sendAppNotification({
          title: `Awaiting MLS Approval — ${updated.requestNumber}`,
          body: `${updated.template.name} for ${updated.patient.fullName} is ready for sign-off.`,
          tag: `mls-${updated.id}`,
          url: '/portal/laboratory',
        })
      }
      const label =
        mode === 'approve_and_sign'
          ? `Report ${updated.requestNumber} approved & signed! QR link is now live.`
          : mode === 'submit_for_approval'
            ? `Submitted ${updated.requestNumber} for MLS Scientist approval.`
            : `Draft saved locally for ${updated.requestNumber}.`
      showToast('ok', label)
    } catch (err) {
      setConfirmConfig(null)
      showToast('err', err instanceof Error ? err.message : 'Unable to save results.')
    }
  }

  const handleSave = (mode: 'draft' | 'submit_for_approval' | 'approve_and_sign') => {
    if (!user || !activeOrder) return
    const enteredCount = activeOrder.template.fields.filter((f) => {
      const v = draftValues[f.key]
      return v !== undefined && String(v).trim() !== ''
    }).length
    const flaggedCount = activeOrder.template.fields.filter((f) => {
      const level = evaluateFieldValue(draftValues[f.key], f.referenceRange, {
        low: f.criticalLow,
        high: f.criticalHigh,
      }).level
      return level === 'low' || level === 'high' || level === 'abnormal'
    }).length

    const title =
      mode === 'approve_and_sign'
        ? 'Are you sure you want to finalize & publish this result?'
        : mode === 'submit_for_approval'
          ? 'Are you sure you want to submit for MLS approval?'
          : 'Are you sure you want to save this draft?'
    const message =
      mode === 'approve_and_sign'
        ? 'Once finalized, Reception & Admin will get an immediate loud notification, and the patient’s QR code will show this signed result.'
        : mode === 'submit_for_approval'
          ? 'This will alert the Medical Lab Scientist for final sign-off.'
          : 'Your current readings will be saved as an in-progress draft.'
    setConfirmConfig({
      tone: mode === 'approve_and_sign' ? (flaggedCount > 0 ? 'warning' : 'success') : 'confirm',
      title,
      message,
      details: [
        { label: 'Order Code', value: activeOrder.requestNumber },
        { label: 'Patient', value: activeOrder.patient.fullName },
        { label: 'Test', value: activeOrder.template.name },
        {
          label: 'Readings Entered',
          value: `${enteredCount} of ${activeOrder.template.fields.length} parameter(s)`,
        },
        ...(flaggedCount > 0
          ? [{ label: 'Abnormal / Critical Flags', value: `${flaggedCount} flagged`, highlight: true }]
          : []),
      ],
      confirmLabel:
        mode === 'approve_and_sign'
          ? 'Yes, Finalize & Notify Reception'
          : mode === 'submit_for_approval'
            ? 'Yes, Submit to MLS'
            : 'Yes, Save Draft',
      cancelLabel: 'Review Readings',
      onConfirm: () => executeSave(mode),
    })
  }

  return (
    <div className="portal-page">
      <div className="portal-page-header">
        <div>
          <p className="portal-kicker">
            {isRad
              ? 'RADIOLOGY & DIAGNOSTIC IMAGING'
              : canApprove
                ? 'MEDICAL LABORATORY SCIENTIST'
                : 'MEDICAL LABORATORY TECHNICIAN'}
          </p>
          <h1>{isRad ? 'Radiology Queue & Imaging Reports' : 'Lab Queue & Result Entry'}</h1>
          <p className="portal-sub">
            {isRad
              ? 'All ultrasound, X-ray, ECG, and echocardiography scan orders from Reception appear here directly.'
              : canApprove
                ? 'Enter lab readings and approve verified QR reports for patients.'
                : 'Enter bench readings and submit for MLS Scientist sign-off.'}
          </p>
        </div>
      </div>

      {toast && (
        <div className={toast.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'} role="status">
          <Icon name={toast.type === 'ok' ? 'check' : 'shieldCheck'} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="studio-cat-pills bench-status-filters" style={{ marginBottom: 18 }}>
        {(
          [
            ['all', `All (${counts.all})`],
            ['pending', `${isRad ? 'Pending Scan' : 'Pending Sample'} (${counts.pending})`],
            [
              'sample_collected',
              `${isRad ? 'Scanning / Drafting' : 'In Lab'} (${counts.sample_collected + counts.in_progress})`,
            ],
            [
              'pending_approval',
              `${isRad ? 'Awaiting Radiologist' : 'Awaiting MLS'} (${counts.pending_approval})`,
            ],
            ['completed', `Signed & Ready (${counts.completed})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`studio-cat-pill${filter === key ? ' active' : ''}${(key === 'pending' && counts.pending > 0) || (key === 'pending_approval' && counts.pending_approval > 0) ? ' has-pending' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bench-layout">
        {/* Left: Orders Queue */}
        <div className="portal-card bench-queue-col">
          <h2>
            {isRad ? 'Radiology Queue' : 'Lab Queue'} ({filteredRequests.length})
          </h2>
          {filteredRequests.length === 0 ? (
            <p className="portal-sub">
              {isRad ? 'No radiology scans in this status right now.' : 'No lab orders in this status right now.'}
            </p>
          ) : (
            <div className="bench-queue-list">
              {filteredRequests.map((req) => (
                <button
                  key={req.id}
                  type="button"
                  className={req.id === activeOrder?.id ? 'bench-order-btn active' : 'bench-order-btn'}
                  onClick={() => selectOrder(req)}
                >
                  <div className="queue-top-tags">
                    <span className="mono-num studio-code">{req.requestNumber}</span>
                    <span className={`req-status-pill st-${req.status}`}>
                      {req.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <strong>{req.patient.fullName}</strong>
                  <span>{req.template.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Structured Result Entry Sheet */}
        <div className="portal-card bench-editor-col">
          {!activeOrder ? (
            <p className="portal-sub">Select a patient order from the left queue to enter results.</p>
          ) : (
            <>
              <div className="bench-order-head">
                <div>
                  <span className="mono-num studio-code">{activeOrder.requestNumber}</span>
                  <h2>{activeOrder.template.name}</h2>
                  <p className="portal-sub">
                    <strong>{activeOrder.patient.fullName}</strong> ({activeOrder.patient.mrn}) ·{' '}
                    Specimen: {activeOrder.template.specimen}
                  </p>
                </div>

                <div className="studio-card-actions">
                  {activeOrder.status === 'pending' && canEnterResult && (
                    <button
                      type="button"
                      className="btn-portal-ghost accent"
                      onClick={handleMarkCollected}
                    >
                      {isRad ? 'Mark Scan Started' : 'Mark Sample Collected'}
                    </button>
                  )}
                  {activeOrder.status === 'completed' && (
                    <>
                      <Link
                        to={`/verify/lab/${encodeURIComponent(activeOrder.requestNumber)}`}
                        className="btn-portal-ghost"
                      >
                        Public QR View
                      </Link>
                      <button
                        type="button"
                        className="btn-login-submit inline"
                        onClick={() => setPrintReport(activeOrder)}
                      >
                        <Icon name="qr" />
                        <span>Print A4 Report</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Structured Fields from Template */}
              <div className="bench-fields-list">
                {activeOrder.template.fields.map((field) => {
                  const val = draftValues[field.key] ?? ''
                  const evalFlag = evaluateFieldValue(val, field.referenceRange, {
                    low: field.criticalLow,
                    high: field.criticalHigh,
                  })
                  return (
                    <div key={field.key} className="bench-field-row">
                      <div className="bench-field-meta">
                        <label htmlFor={`res-${field.key}`}>{field.label}</label>
                        <span className="mono-num bench-ref">
                          {field.referenceRange ? `Ref: ${field.referenceRange}` : ''}
                          {field.unit ? ` (${field.unit})` : ''}
                        </span>
                      </div>

                      <div className="bench-field-input-wrap">
                        {field.type === 'select' ? (
                          <select
                            id={`res-${field.key}`}
                            value={String(val)}
                            disabled={!canEnterResult}
                            onChange={(e) =>
                              setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                          >
                            <option value="">Select result…</option>
                            {(field.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'textarea' ? (
                          <textarea
                            id={`res-${field.key}`}
                            rows={2}
                            value={String(val)}
                            disabled={!canEnterResult}
                            placeholder={field.placeholder || 'Enter bench observation…'}
                            onChange={(e) =>
                              setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                          />
                        ) : (
                          <input
                            id={`res-${field.key}`}
                            type={field.type === 'number' ? 'number' : 'text'}
                            step="any"
                            value={String(val)}
                            disabled={!canEnterResult}
                            placeholder={field.placeholder || (field.unit ? `in ${field.unit}` : 'Enter value')}
                            onChange={(e) =>
                              setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                          />
                        )}

                        {evalFlag.label && (
                          <span className={`flag-pill flag-${evalFlag.level}`}>
                            {evalFlag.label}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>


              <div className="reception-fields-grid" style={{ marginTop: 16 }}>
                <div className="form-field">
                  <label htmlFor="bench-interp">Clinical Interpretation (Shown on Report)</label>
                  <textarea
                    id="bench-interp"
                    rows={2}
                    value={interpretation}
                    disabled={!canEnterResult}
                    placeholder="e.g. All parameters within normal adult limits."
                    onChange={(e) => setInterpretation(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="bench-note">Internal Lab Note (Staff Only)</label>
                  <textarea
                    id="bench-note"
                    rows={2}
                    value={technicianNote}
                    disabled={!canEnterResult}
                    placeholder="e.g. Repeat checked on analyzer."
                    onChange={(e) => setTechnicianNote(e.target.value)}
                  />
                </div>
              </div>

              {canEnterResult && (
                <div className="bench-action-bar">
                  <button
                    type="button"
                    className="btn-portal-ghost"
                    onClick={() => handleSave('draft')}
                  >
                    Save Draft
                  </button>
                  {!isRad && (
                    <button
                      type="button"
                      className="btn-portal-ghost accent"
                      onClick={() => handleSave('submit_for_approval')}
                    >
                      Submit for MLS Approval
                    </button>
                  )}
                  {canApprove && (
                    <button
                      type="button"
                      className="btn-login-submit inline"
                      onClick={() => handleSave('approve_and_sign')}
                    >
                      <Icon name="shieldCheck" />
                      <span>
                        {isRad ? 'Approve & Sign Radiology Report' : 'Approve & Sign Final Report'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {printReport && (
        <PrintDocumentModal
          mode="report"
          requests={[printReport]}
          onClose={() => setPrintReport(null)}
        />
      )}

      <SweetConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />
    </div>
  )
}
