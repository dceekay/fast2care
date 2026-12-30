import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import fast2careLogo from '../../assets/fast2care-logo.png'
import { formatNaira } from '../../data/labTests'
import { SITE_INFO } from '../../data/siteInfo'
import type { LabRequest } from '../../types/lims'
import { copyTextToClipboard } from '../../utils/clipboard'
import { evaluateFieldValue } from '../../utils/clinicalFlags'
import { Icon } from '../ui/Icon'

type PrintDocumentModalProps = {
  mode: 'receipt' | 'report'
  requests: readonly LabRequest[]
  onClose: () => void
}

export function PrintDocumentModal({ mode, requests, onClose }: PrintDocumentModalProps) {
  const primary = requests[0]
  const [qrById, setQrById] = useState<Record<string, string>>({})
  const [copiedLink, setCopiedLink] = useState(false)

  const verifyUrl = primary
    ? `${window.location.origin}/verify/lab/${encodeURIComponent(primary.requestNumber)}`
    : ''

  useEffect(() => {
    if (requests.length === 0) return
    let cancelled = false
    Promise.all(
      requests.map(async (r) => {
        const url = `${window.location.origin}/verify/lab/${encodeURIComponent(r.requestNumber)}`
        const dataUrl = await QRCode.toDataURL(url, {
          width: 160,
          margin: 1,
          color: { dark: '#0F163B', light: '#FFFFFF' },
        })
        return [r.id, dataUrl] as const
      }),
    )
      .then((entries) => {
        if (!cancelled) {
          setQrById(Object.fromEntries(entries))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [requests])

  if (!primary) return null

  const primaryQr = qrById[primary.id] ?? ''
  const grossTotal = requests.reduce((sum, r) => sum + r.template.priceNgn, 0)
  const totalDiscount = requests.reduce((sum, r) => sum + (r.discountNgn || 0), 0)
  const netPaid = Math.max(0, grossTotal - totalDiscount)

  const patientPhoneDigits = primary.patient.phone.replace(/[^\d]/g, '')
  const waTarget = patientPhoneDigits.startsWith('0')
    ? `234${patientPhoneDigits.slice(1)}`
    : patientPhoneDigits.startsWith('234')
      ? patientPhoneDigits
      : SITE_INFO.whatsappNumber

  const waMessage =
    mode === 'report'
      ? `Hello ${primary.patient.fullName}, your Fast2Care lab report (${primary.template.name} · ${primary.requestNumber}) is ready! View & verify from home here: ${verifyUrl}`
      : `Hello ${primary.patient.fullName}, thank you for visiting Fast2Care Kano. Your lab slip code is ${primary.requestNumber}. Scan your QR code or open this link from home to check status & view your result: ${verifyUrl}`

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(verifyUrl)
    if (ok) {
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2400)
    }
  }

  return (
    <div className="studio-modal-backdrop print-modal-backdrop" role="dialog" aria-modal="true">
      <div className="studio-modal print-doc-modal">
        <div className="studio-modal-head no-print">
          <div>
            <span className="portal-kicker">
              {mode === 'report'
                ? 'OFFICIAL 1-PAGE LAB REPORT'
                : '1-PAGE PATIENT QR RECEIPT SLIP'}
            </span>
            <h2>
              {primary.requestNumber} · {primary.patient.fullName}
            </h2>
          </div>
          <div className="studio-top-actions">
            <button type="button" className="btn-portal-ghost" onClick={handleCopyLink}>
              <Icon name={copiedLink ? 'check' : 'link'} />
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>
            <a
              href={`https://wa.me/${waTarget}?text=${encodeURIComponent(waMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-portal-ghost accent"
            >
              <Icon name="whatsapp" />
              <span>WhatsApp Patient</span>
            </a>
            <button
              type="button"
              className="btn-login-submit inline"
              onClick={() => window.print()}
            >
              <span>Print / Save PDF</span>
            </button>
            <button type="button" className="btn-portal-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        {/* Printable Sheet — strictly constrained to 1 single A4 page */}
        <div
          className={
            mode === 'receipt'
              ? 'printable-sheet receipt-compact one-page-sheet'
              : 'printable-sheet report-compact one-page-sheet'
          }
        >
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

            {primaryQr && (
              <div className="print-qr-block">
                <img
                  src={primaryQr}
                  alt={`Verification & status QR for ${primary.requestNumber}`}
                  width={76}
                  height={76}
                />
                <span className="mono-num">{primary.requestNumber}</span>
                <small className="print-qr-hint">Verify / Check Status</small>
              </div>
            )}
          </div>

          <div className="print-patient-bar">
            <div>
              <span>Patient Name</span>
              <strong>{primary.patient.fullName}</strong>
            </div>
            <div>
              <span>MRN / Age / Sex</span>
              <strong className="mono-num">
                {primary.patient.mrn} · {primary.patient.age ?? '—'}y · {primary.patient.gender}
              </strong>
            </div>
            <div>
              <span>Phone</span>
              <strong className="mono-num">{primary.patient.phone || '—'}</strong>
            </div>
            <div>
              <span>Date Logged</span>
              <strong className="mono-num">
                {new Date(primary.createdAt).toLocaleString('en-NG', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </strong>
            </div>
          </div>

          {mode === 'receipt' ? (
            <div className="print-receipt-body">
              <h2 className="print-doc-title">
                WALK-IN TEST RECEIPT · SCAN QR TO VERIFY OR CHECK STATUS
              </h2>
              <table className="print-table">
                <thead>
                  <tr>
                    <th>Test Code</th>
                    <th>Test Ordered</th>
                    <th>Est. Ready</th>
                    <th>Price</th>
                    <th style={{ textAlign: 'center' }}>Test QR</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="mono-num">{r.requestNumber}</td>
                      <td>
                        <strong>{r.template.name}</strong>
                      </td>
                      <td className="mono-num">{r.template.turnaroundTime}</td>
                      <td className="mono-num">{formatNaira(r.template.priceNgn)}</td>
                      <td style={{ textAlign: 'center' }}>
                        {qrById[r.id] ? (
                          <img
                            src={qrById[r.id]}
                            alt={`QR for ${r.requestNumber}`}
                            width={42}
                            height={42}
                            className="print-row-qr"
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="print-totals-box">
                <div>
                  <span>Subtotal:</span>
                  <strong className="mono-num">{formatNaira(grossTotal)}</strong>
                </div>
                {totalDiscount > 0 && (
                  <div className="discount-row">
                    <span>Customer Discount:</span>
                    <strong className="mono-num">−{formatNaira(totalDiscount)}</strong>
                  </div>
                )}
                <div className="grand-total">
                  <span>Net Paid ({primary.paymentMethod.toUpperCase()}):</span>
                  <strong className="mono-num">{formatNaira(netPaid)}</strong>
                </div>
              </div>

              <div className="print-home-notice">
                <strong>No need to wait at the center!</strong> Scan any test QR code above to
                check live sample status or verify your signed report from home.
              </div>

              <div className="receipt-footer-stamp-row">
                <div className="receipt-cashier-sign">
                  <span>Cashier / Logged By</span>
                  <strong>{primary.recordedBy}</strong>
                  <small>Fast2Care Diagnostics · Rijiyar Zaki, Kano</small>
                </div>

                <div className="receipt-official-stamp" aria-label="Official Fast2Care Paid Stamp">
                  <span className="stamp-top">FAST2CARE · KANO</span>
                  <strong className="stamp-mid">PAID &amp; VERIFIED</strong>
                  <span className="stamp-bot mono-num">
                    {new Date(primary.createdAt).toLocaleDateString('en-NG')}
                  </span>
                </div>
              </div>

              <p className="receipt-thank-you">
                Thank you for choosing Fast2Care — please come again!
              </p>
            </div>
          ) : (
            <div className="print-report-body">
              <h2 className="print-doc-title">{primary.template.reportTitle}</h2>
              <p className="print-specimen-line">
                Report date:{' '}
                <strong>
                  {new Date(primary.completedAt || primary.createdAt).toLocaleDateString('en-NG', {
                    dateStyle: 'medium',
                  })}
                </strong>{' '}
                · Specimen: <strong>{primary.template.specimen}</strong> · Referred by:{' '}
                <strong>{primary.referringHospital || 'Walk-In'}</strong>
              </p>

              <table className="print-table">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>Result</th>
                    <th>Unit</th>
                    <th>Reference Range</th>
                    <th>Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {primary.template.fields.map((field) => {
                    const val = primary.resultValues[field.key]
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

              {primary.interpretation && (
                <div className="print-notes-box">
                  <strong>Clinical Interpretation / Comment:</strong>
                  <p>{primary.interpretation}</p>
                </div>
              )}

              <div className="print-signoff-row">
                <div>
                  <span>Scientist / Technician</span>
                  <i className="print-signature-line" />
                  <strong>{primary.preparedBy || 'Fast2Care Bench Team'}</strong>
                </div>
                <div>
                  <span>Verified &amp; Authorized By (MLS)</span>
                  <i className="print-signature-line" />
                  <strong>{primary.completedBy || 'Pending MLS Sign-Off'}</strong>
                </div>
                <div>
                  <span>Scan Top QR to Verify Authenticity</span>
                  <strong>
                    {new Date(primary.completedAt || primary.createdAt).toLocaleDateString('en-NG')}
                  </strong>
                  <strong className="mono-num">{primary.requestNumber}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
