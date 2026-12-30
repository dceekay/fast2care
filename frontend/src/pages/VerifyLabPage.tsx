import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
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

export function VerifyLabPage() {
  const { id = '' } = useParams()
  const [request, setRequest] = useState<LabRequest | null>(() =>
    limsStore.findRequestByCode(id),
  )
  const [loading, setLoading] = useState(() => !limsStore.findRequestByCode(id) && Boolean(id))
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    let cancelled = false
    const localMatch = limsStore.findRequestByCode(id)
    if (localMatch) {
      return
    }
    if (!id) return
    fetch(`${apiBridge.baseUrl}/api/public/verify/lab/${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { request?: LabRequest } | null) => {
        if (!cancelled && data?.request) setRequest(data.request)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    if (!request) return
    let cancelled = false
    const verifyUrl = `${window.location.origin}/verify/lab/${encodeURIComponent(request.requestNumber)}`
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
  }, [request])

  const currentStep = request ? statusStepIndex(request.status) : 0

  return (
    <div className="verify-public-page">
      <div className="verify-shell">
        <div className="verify-top-bar no-print">
          <Link to="/" className="login-back-link">
            <Icon name="arrow" className="flip-x" />
            <span>Fast2Care Home</span>
          </Link>
          {request && request.status === 'completed' && (
            <button
              type="button"
              className="btn-login-submit inline"
              onClick={() => window.print()}
            >
              <span>Print / Save 1-Page PDF</span>
            </button>
          )}
        </div>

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
            {qrDataUrl && request && (
              <div className="print-qr-block">
                <img
                  src={qrDataUrl}
                  alt={`Verification QR for ${request.requestNumber}`}
                  width={74}
                  height={74}
                />
                <span className="mono-num">{request.requestNumber}</span>
                <small className="print-qr-hint">Verify / Check Status</small>
              </div>
            )}
          </div>

          {loading ? (
            <div className="verify-processing-note">
              <p>Checking Fast2Care laboratory records…</p>
            </div>
          ) : !request ? (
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
                  request.status === 'completed'
                    ? 'verify-status-banner verified'
                    : 'verify-status-banner pending'
                }
              >
                <Icon name={request.status === 'completed' ? 'shieldCheck' : 'clock'} />
                <div>
                  <strong>
                    {request.status === 'completed'
                      ? 'Genuine Fast2Care Lab Report — Verified & Signed'
                      : `Live Test Status: ${STATUS_STEPS[currentStep]?.label ?? 'In Progress'}`}
                  </strong>
                  <span>
                    Code <strong className="mono-num">{request.requestNumber}</strong> ·{' '}
                    {request.template.name}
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
                  <strong>{request.patient.fullName}</strong>
                </div>
                <div>
                  <span>MRN / Age / Sex</span>
                  <strong className="mono-num">
                    {request.patient.mrn} · {request.patient.age ?? '—'}y · {request.patient.gender}
                  </strong>
                </div>
                <div>
                  <span>Specimen</span>
                  <strong>{request.template.specimen}</strong>
                </div>
                <div>
                  <span>Authorized By</span>
                  <strong>{request.completedBy || 'Pending MLS Sign-Off'}</strong>
                </div>
              </div>

              {request.status === 'completed' ? (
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
                      {request.template.fields.map((field) => {
                        const val = request.resultValues[field.key]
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

                  {request.interpretation && (
                    <div className="print-notes-box">
                      <strong>Clinical Comment:</strong>
                      <p>{request.interpretation}</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="verify-processing-note">
                  <p>
                    Your sample is currently at stage{' '}
                    <strong>{STATUS_STEPS[currentStep]?.label}</strong> at our Rijiyar Zaki
                    laboratory (Estimated ready time:{' '}
                    <strong className="mono-num">{request.template.turnaroundTime}</strong>).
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
