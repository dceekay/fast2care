import { Link, useParams } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon } from '../components/ui/Icon'
import { SITE_INFO } from '../data/siteInfo'
import { limsStore } from '../services/limsStore'
import { evaluateFieldValue } from '../utils/clinicalFlags'

export function VerifyLabPage() {
  const { id = '' } = useParams()
  const request = limsStore.findRequestByCode(id)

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
              <span>Print / Save PDF</span>
            </button>
          )}
        </div>

        <div className="verify-card">
          <div className="print-letterhead">
            <div className="print-brand-left">
              <img src={fast2careLogo} alt="Fast2Care logo" width={58} height={45} />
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
          </div>

          {!request ? (
            <div className="verify-not-found">
              <Icon name="shieldCheck" />
              <h2>Result code not found on this device</h2>
              <p>
                We could not find <strong className="mono-num">{id || 'that code'}</strong> in
                local demo records. If you visited our Kano center in person, please call our lab
                desk to confirm your slip.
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
                      : 'Sample Received — Currently Being Processed in Our Lab'}
                  </strong>
                  <span>
                    Code <strong className="mono-num">{request.requestNumber}</strong> ·{' '}
                    {request.template.name}
                  </span>
                </div>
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
                        const evalFlag = evaluateFieldValue(val, field.referenceRange)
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
                    Your sample is logged at our Rijiyar Zaki laboratory (Estimated turnaround:{' '}
                    <strong className="mono-num">{request.template.turnaroundTime}</strong>).
                    Refresh this link later from home to view your signed report—no need to wait in
                    the clinic.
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
