import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon } from '../components/ui/Icon'
import { SITE_INFO } from '../data/siteInfo'
import { apiBridge } from '../services/apiBridge'
import { limsStore } from '../services/limsStore'
import type { LabRequest, LabRequestStatus } from '../types/lims'
import { evaluateFieldValue } from '../utils/clinicalFlags'

const STATUS_STEPS: readonly { key: LabRequestStatus; label: string }[] = [
  { key: 'pending', label: '1. Logged' },
  { key: 'sample_collected', label: '2. Sample Taken' },
  { key: 'in_progress', label: '3. Lab Testing' },
  { key: 'pending_approval', label: '4. MLS Review' },
  { key: 'completed', label: '5. Ready & Verified' },
] as const

function statusStepIndex(status: LabRequestStatus): number {
  const idx = STATUS_STEPS.findIndex((s) => s.key === status)
  return idx === -1 ? 0 : idx
}

function shortStatusLabel(status: LabRequestStatus): string {
  switch (status) {
    case 'completed':
      return 'Ready · Tap to View Result'
    case 'pending_approval':
      return 'Awaiting Final MLS Sign-Off'
    case 'in_progress':
      return 'Testing in Progress'
    case 'sample_collected':
      return 'Sample Collected'
    case 'cancelled':
      return 'Cancelled'
    default:
      return 'Logged at Reception'
  }
}

export function VerifyLabPage() {
  const { id = '' } = useParams()
  const codes = useMemo(
    () =>
      decodeURIComponent(id)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
    [id],
  )

  const [requests, setRequests] = useState<LabRequest[]>(() =>
    codes
      .map((code) => limsStore.findRequestByCode(code))
      .filter((r): r is LabRequest => Boolean(r)),
  )
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const initial = codes
      .map((code) => limsStore.findRequestByCode(code))
      .filter((r): r is LabRequest => Boolean(r))
    return initial[0]?.id ?? null
  })
  const [loading, setLoading] = useState(() => {
    const foundLocally = codes.filter((c) => Boolean(limsStore.findRequestByCode(c))).length
    return codes.length > 0 && foundLocally < codes.length
  })
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    if (codes.length === 0) return
    let cancelled = false
    const missing = codes.filter((c) => !limsStore.findRequestByCode(c))
    if (missing.length === 0) return

    Promise.all(
      missing.map((code) =>
        fetch(`${apiBridge.baseUrl}/api/public/verify/lab/${encodeURIComponent(code)}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { request?: LabRequest } | null) => data?.request ?? null)
          .catch(() => null),
      ),
    )
      .then((fetched) => {
        if (cancelled) return
        const valid = fetched.filter((r): r is LabRequest => Boolean(r))
        if (valid.length > 0) {
          setRequests((prev) => {
            const merged = [...prev]
            for (const item of valid) {
              if (!merged.some((m) => m.id === item.id)) merged.push(item)
            }
            return merged
          })
          setSelectedId((prev) => prev ?? valid[0].id)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [codes])

  const activeRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) ?? requests[0] ?? null,
    [requests, selectedId],
  )

  useEffect(() => {
    if (!activeRequest) return
    let cancelled = false
    const verifyUrl = `${window.location.origin}/verify/lab/${encodeURIComponent(activeRequest.requestNumber)}`
    QRCode.toDataURL(verifyUrl, {
      width: 148,
      margin: 1,
      color: { dark: '#0F163B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeRequest])

  const currentStep = activeRequest ? statusStepIndex(activeRequest.status) : 0
  const readyCount = requests.filter((r) => r.status === 'completed').length

  return (
    <div className="verify-public-page">
      <div className="verify-shell">
        <div className="verify-top-bar no-print">
          <Link to="/" className="login-back-link">
            <Icon name="arrow" className="flip-x" />
            <span>Fast2Care Home</span>
          </Link>
          {activeRequest && activeRequest.status === 'completed' && (
            <button
              type="button"
              className="btn-login-submit inline"
              onClick={() => window.print()}
            >
              <span>Print / Save 1-Page PDF</span>
            </button>
          )}
        </div>

        {/* Combined Patient Tests List (shown whenever multiple tests are in the QR) */}
        {requests.length > 1 && (
          <div className="verify-multi-panel no-print">
            <div className="verify-multi-head">
              <div>
                <span className="portal-kicker">ALL TESTS ON THIS RECEIPT</span>
                <h2>
                  {requests[0].patient.fullName} — {readyCount} of {requests.length} Ready
                </h2>
                <p className="portal-sub">
                  Tap any test below to check its live status or view its verified result.
                </p>
              </div>
            </div>

            <div className="verify-multi-grid">
              {requests.map((item) => {
                const isSelected = item.id === activeRequest?.id
                const isReady = item.status === 'completed'
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={
                      isSelected
                        ? 'verify-test-tile active'
                        : 'verify-test-tile'
                    }
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="verify-test-tile-top">
                      <span className="mono-num studio-code">{item.requestNumber}</span>
                      <span className={isReady ? 'flag-pill flag-normal' : 'req-status-pill st-pending'}>
                        {isReady ? '✓ Ready' : 'In Progress'}
                      </span>
                    </div>
                    <strong>{item.template.name}</strong>
                    <span className="verify-test-tile-sub">
                      {shortStatusLabel(item.status)} · Est. {item.template.turnaroundTime}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="verify-card one-page-sheet report-compact">
          <div className="print-letterhead">
            <div className="print-brand-left">
              <img src={fast2careLogo} alt="Fast2Care logo" width={54} height={42} />
              <div>
                <h1>FAST2CARE LABORATORY &amp; DIAGNOSTICS CENTER</h1>
                <p>
                  {SITE_INFO.streetArea}, {SITE_INFO.landmarks}, {SITE_INFO.cityCountry}
                </p>
                <p className="mono-num">
                  Tel: {SITE_INFO.primaryPhoneDisplay}, {SITE_INFO.secondaryPhoneDisplay}
                </p>
              </div>
            </div>
            {qrDataUrl && activeRequest && (
              <div className="print-qr-block">
                <img
                  src={qrDataUrl}
                  alt={`Verification QR for ${activeRequest.requestNumber}`}
                  width={74}
                  height={74}
                />
                <span className="mono-num">{activeRequest.requestNumber}</span>
                <small className="print-qr-hint">Verify / Check Status</small>
              </div>
            )}
          </div>

          {loading && !activeRequest ? (
            <div className="verify-processing-note">
              <p>Checking Fast2Care laboratory records…</p>
            </div>
          ) : !activeRequest ? (
            <div className="verify-not-found">
              <Icon name="shieldCheck" />
              <h2>Result code not found</h2>
              <p>
                We could not find <strong className="mono-num">{id || 'that code'}</strong>. If
                you visited our Kano center in person, please call our lab desk to confirm your
                slip.
              </p>
              <a href={SITE_INFO.primaryPhoneHref} className="btn-login-submit inline mono-num">
                <Icon name="phone" />
                <span>Call Lab Desk: {SITE_INFO.primaryPhoneDisplay}</span>
              </a>
            </div>
          ) : (
            <>
              <div
                className={
                  activeRequest.status === 'completed'
                    ? 'verify-status-banner verified'
                    : 'verify-status-banner pending'
                }
              >
                <Icon name={activeRequest.status === 'completed' ? 'shieldCheck' : 'clock'} />
                <div>
                  <strong>
                    {activeRequest.status === 'completed'
                      ? 'Genuine Fast2Care Lab Report — Verified & Signed'
                      : `Live Test Status: ${STATUS_STEPS[currentStep]?.label ?? 'In Progress'}`}
                  </strong>
                  <span>
                    Code <strong className="mono-num">{activeRequest.requestNumber}</strong> ·{' '}
                    {activeRequest.template.name}
                  </span>
                </div>
              </div>

              {/* Visual Live Status Progress Strip */}
              <div className="verify-progress-strip no-print" aria-label="Test progress">
                {STATUS_STEPS.map((step, idx) => (
                  <div
                    key={step.key}
                    className={
                      idx <= currentStep ? 'verify-step-pill active' : 'verify-step-pill'
                    }
                  >
                    {step.label}
                  </div>
                ))}
              </div>

              <div className="print-patient-bar">
                <div>
                  <span>Patient</span>
                  <strong>{activeRequest.patient.fullName}</strong>
                </div>
                <div>
                  <span>MRN / Age / Sex</span>
                  <strong className="mono-num">
                    {activeRequest.patient.mrn} · {activeRequest.patient.age ?? '—'}y ·{' '}
                    {activeRequest.patient.gender}
                  </strong>
                </div>
                <div>
                  <span>Specimen</span>
                  <strong>{activeRequest.template.specimen}</strong>
                </div>
                <div>
                  <span>Authorized By</span>
                  <strong>{activeRequest.completedBy || 'Pending MLS Sign-Off'}</strong>
                </div>
              </div>

              {activeRequest.status === 'completed' ? (
                <>
                  <table className="print-table">
                    <thead>
                      <tr>
                        <th>Parameter</th>
                        <th>Result</th>
                        <th>Unit</th>
                        <th>Reference Range</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeRequest.template.fields.map((field) => {
                        const val = activeRequest.resultValues[field.key]
                        const evalFlag = evaluateFieldValue(val, field.referenceRange, {
                          low: field.criticalLow,
                          high: field.criticalHigh,
                        })
                        return (
                          <tr key={field.key}>
                            <td>
                              <strong>{field.label}</strong>
                            </td>
                            <td className="mono-num">
                              {val !== undefined && String(val).trim() !== '' ? String(val) : '—'}
                            </td>
                            <td>{field.unit || '—'}</td>
                            <td className="mono-num">{field.referenceRange || '—'}</td>
                            <td>
                              {evalFlag.label ? (
                                <span className={`flag-pill flag-${evalFlag.level}`}>
                                  {evalFlag.label}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>

                  {activeRequest.interpretation && (
                    <div className="print-notes-box">
                      <strong>Clinical Comment:</strong>
                      <p>{activeRequest.interpretation}</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="verify-processing-note">
                  <p>
                    Your sample is currently at stage{' '}
                    <strong>{STATUS_STEPS[currentStep]?.label}</strong> at our Rijiyar Zaki
                    laboratory (Estimated ready time:{' '}
                    <strong className="mono-num">{activeRequest.template.turnaroundTime}</strong>).
                    Refresh this page later from home to view your signed report — no need to wait
                    at the clinic.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
