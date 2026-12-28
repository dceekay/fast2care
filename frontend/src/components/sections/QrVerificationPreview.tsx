import { useEffect, useMemo, useState, type FormEvent, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import fast2careLogo from '../../assets/fast2care-logo.png'
import { useLanguage } from '../../context/useLanguage'
import { QR_DEMO_REPORTS } from '../../data/qrSamples'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { limsStore } from '../../services/limsStore'
import { Icon, type IconName } from '../ui/Icon'

type QrVerificationPreviewProps = {
  inputRef?: RefObject<HTMLInputElement | null>
}

type WalkthroughStage = {
  index: number
  stepCode: string
  shortLabel: string
  headline: string
  caption: string
  icon: IconName
}

const WALKTHROUGH_STAGES: readonly WalkthroughStage[] = [
  {
    index: 0,
    stepCode: '01',
    shortLabel: 'Give Sample & Go',
    headline: 'Drop your sample in minutes—then head straight home.',
    caption:
      'No sitting in a waiting room for hours. You get a printed slip with your personal QR code, and we note your phone number.',
    icon: 'home',
  },
  {
    index: 1,
    stepCode: '02',
    shortLabel: 'Scan QR or Tap Link',
    headline: 'Scan your QR slip or tap the private link sent to your phone.',
    caption:
      'From your sofa, hostel or office, point your phone camera at the QR code—or just tap the direct WhatsApp/SMS link we send you.',
    icon: 'qr',
  },
  {
    index: 2,
    stepCode: '03',
    shortLabel: 'Instant Genuine Check',
    headline: 'Automatic check confirms the report truly came from Fast2Care.',
    caption:
      'Doctors, schools and families can see the scientist sign-off time and security seal in one second—no fake slips.',
    icon: 'shieldCheck',
  },
  {
    index: 3,
    stepCode: '04',
    shortLabel: 'View & Share Report',
    headline: 'Read your clear results at home or share with your doctor.',
    caption:
      'View your signed report clearly on any phone, save a clean copy, or walk straight to our pharmacy if you need medicine.',
    icon: 'smartphone',
  },
] as const

const DEMO_QR_GRID = [
  1, 1, 1, 0, 1, 0, 1, 1, 1,
  1, 0, 1, 1, 0, 1, 1, 0, 1,
  1, 1, 1, 0, 1, 1, 1, 1, 1,
  0, 1, 0, 1, 1, 0, 0, 1, 0,
  1, 0, 1, 1, 0, 1, 1, 0, 1,
  0, 1, 1, 0, 1, 0, 1, 1, 0,
  1, 1, 1, 0, 1, 1, 1, 0, 1,
  1, 0, 1, 1, 0, 0, 0, 1, 1,
  1, 1, 1, 0, 1, 1, 1, 0, 1,
] as const

export function QrVerificationPreview({ inputRef }: QrVerificationPreviewProps) {
  const { lang } = useLanguage()
  const t = getCopy(lang).qr

  const [activeStage, setActiveStage] = useState<number>(0)
  const [pausedUntil, setPausedUntil] = useState<number>(0)

  const [tokenInput, setTokenInput] = useState<string>(QR_DEMO_REPORTS[0].token)
  const [submittedToken, setSubmittedToken] = useState<string>(QR_DEMO_REPORTS[0].token)

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (Date.now() < pausedUntil) return
      setActiveStage((prev) => (prev + 1) % WALKTHROUGH_STAGES.length)
    }, 3600)
    return () => window.clearInterval(timer)
  }, [pausedUntil])

  const handleStepSelect = (idx: number) => {
    setActiveStage(idx)
    setPausedUntil(Date.now() + 9000)
  }

  const matchedLiveRequest = useMemo(() => {
    return limsStore.findRequestByCode(submittedToken)
  }, [submittedToken])

  const matchedReport = useMemo(() => {
    const clean = submittedToken.trim().toUpperCase()
    return QR_DEMO_REPORTS.find((report) => report.token.toUpperCase() === clean) ?? null
  }, [submittedToken])

  const handleSelectSample = (sampleToken: string) => {
    setTokenInput(sampleToken)
    setSubmittedToken(sampleToken)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!tokenInput.trim()) return
    setSubmittedToken(tokenInput.trim())
  }

  const currentStage = WALKTHROUGH_STAGES[activeStage]

  return (
    <section
      className="qr-section"
      id="qr-results"
      aria-labelledby="qr-section-heading"
    >
      <div className="container">
        {/* Top Editorial Header */}
        <div className="qr-top-intro" data-reveal="up">
          <div className="qr-top-left">
            <p className="kicker-line light">
              <span>{t.kicker}</span>
            </p>
            <h2 id="qr-section-heading">{t.heading}</h2>
          </div>
          <p className="qr-top-summary">{t.summary}</p>
        </div>

        {/* Choreographed 4-Step Animated Stage */}
        <div className="journey-theater" data-reveal="scale">
          {/* Left: Interactive Step Timeline */}
          <div className="journey-steps-col" role="tablist" aria-label="How home lab results work">
            {WALKTHROUGH_STAGES.map((stage) => {
              const isActive = stage.index === activeStage
              return (
                <button
                  key={stage.stepCode}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={isActive ? 'journey-step-btn active' : 'journey-step-btn'}
                  onClick={() => handleStepSelect(stage.index)}
                >
                  <div className="j-step-head">
                    <span className="mono-num j-step-num">{stage.stepCode}</span>
                    <span className="j-step-title">{stage.shortLabel}</span>
                    <Icon name={stage.icon} className="j-step-icon" />
                  </div>
                  {isActive && (
                    <div className="j-step-detail">
                      <p>{stage.caption}</p>
                      <div className="j-progress-track" aria-hidden="true">
                        <span key={activeStage} className="j-progress-bar" />
                      </div>
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Right: Live Animated Phone + Receipt Cinema */}
          <div className="journey-screen-col" aria-live="polite">
            <div className={`cinema-viewport stage-${activeStage}`}>
              <div className="cinema-topbar">
                <span className="cinema-live-tag">
                  <span className="cinema-dot" aria-hidden="true" />
                  Step {currentStage.stepCode} of 04 · {currentStage.shortLabel}
                </span>
                <span className="mono-num cinema-id">ID: F2C-KN-8842</span>
              </div>

              <div className="cinema-canvas">
                {/* SCENE 0: Receipt Issued & Leave for Home */}
                {activeStage === 0 && (
                  <div className="scene scene-drop" key="scene-0">
                    <div className="anim-receipt-card">
                      <div className="receipt-head">
                        <span className="receipt-brand">Fast2Care Lab Slip</span>
                        <span className="mono-num receipt-time">09:14 AM</span>
                      </div>
                      <div className="receipt-body">
                        <div className="receipt-qr-mini" aria-hidden="true">
                          <svg viewBox="0 0 36 36">
                            {DEMO_QR_GRID.map((bit, i) =>
                              bit ? (
                                <rect
                                  key={i}
                                  x={(i % 9) * 4}
                                  y={Math.floor(i / 9) * 4}
                                  width="3.2"
                                  height="3.2"
                                  rx="0.5"
                                />
                              ) : null,
                            )}
                          </svg>
                        </div>
                        <div className="receipt-lines">
                          <strong>Full Blood Count + Malaria</strong>
                          <span className="mono-num">Code: F2C-KN-8842</span>
                          <span className="receipt-go-pill">Sample taken · Free to go home</span>
                        </div>
                      </div>
                    </div>

                    <div className="anim-route-track" aria-hidden="true">
                      <div className="route-point">
                        <span className="route-node done">
                          <Icon name="check" />
                        </span>
                        <span>Lab Desk (5 mins)</span>
                      </div>
                      <div className="route-beam">
                        <span className="route-traveler" />
                      </div>
                      <div className="route-point">
                        <span className="route-node home">
                          <Icon name="home" />
                        </span>
                        <span>Relax at Home</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* SCENE 1: Scan QR or Tap Link From Home */}
                {activeStage === 1 && (
                  <div className="scene scene-scan" key="scene-1">
                    <div className="scan-split">
                      {/* Animated QR Laser Scanner */}
                      <div className="qr-scanner-box">
                        <span className="scan-label">Option A · Scan Slip QR</span>
                        <div className="qr-viewfinder">
                          <span className="vf-corner tl" />
                          <span className="vf-corner tr" />
                          <span className="vf-corner bl" />
                          <span className="vf-corner br" />
                          <span className="qr-laser-beam" />
                          <svg viewBox="0 0 36 36" className="scanner-qr-svg">
                            {DEMO_QR_GRID.map((bit, i) =>
                              bit ? (
                                <rect
                                  key={i}
                                  x={(i % 9) * 4}
                                  y={Math.floor(i / 9) * 4}
                                  width="3.1"
                                  height="3.1"
                                  rx="0.5"
                                />
                              ) : null,
                            )}
                          </svg>
                        </div>
                      </div>

                      <div className="scan-or-divider" aria-hidden="true">
                        <span>OR</span>
                      </div>

                      {/* Animated WhatsApp/SMS Link Tap */}
                      <div className="link-tap-box">
                        <span className="scan-label">Option B · Tap Phone Link</span>
                        <div className="phone-notif-card">
                          <div className="notif-header">
                            <Icon name="whatsapp" />
                            <strong>Fast2Care Kano</strong>
                            <span className="mono-num">Now</span>
                          </div>
                          <p>Your lab result is ready. Tap your private link to open:</p>
                          <div className="notif-link-pill">
                            <Icon name="link" />
                            <span className="mono-num">fast2care.app/r/F2C-8842</span>
                            <span className="tap-ripple" aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SCENE 2: Instant Authenticity Seal Verification */}
                {activeStage === 2 && (
                  <div className="scene scene-verify" key="scene-2">
                    <div className="seal-ring-stage">
                      <svg className="seal-progress-svg" viewBox="0 0 120 120" aria-hidden="true">
                        <circle className="seal-track" cx="60" cy="60" r="52" />
                        <circle className="seal-fill-ring" cx="60" cy="60" r="52" />
                      </svg>
                      <div className="seal-logo-core">
                        <img src={fast2careLogo} alt="" width={48} height={37} />
                      </div>
                      <span className="seal-check-badge">
                        <Icon name="check" />
                      </span>
                    </div>

                    <div className="seal-readout">
                      <span className="seal-verified-tag">Genuine Fast2Care Report</span>
                      <strong>Signed by Senior Lab Scientist · 10:54 AM</strong>
                      <span className="mono-num seal-hash">
                        Rijiyar Zaki Bench · Seal #9F4C-B82E
                      </span>
                    </div>
                  </div>
                )}

                {/* SCENE 3: Clean Report Opens on Phone */}
                {activeStage === 3 && (
                  <div className="scene scene-report" key="scene-3">
                    <div className="digital-report-sheet">
                      <div className="report-sheet-top">
                        <div>
                          <strong>Full Blood Count &amp; Malaria</strong>
                          <span>Ready in 1 hr 40 mins · Viewed from home</span>
                        </div>
                        <span className="report-ok-chip">
                          <Icon name="check" />
                          Signed
                        </span>
                      </div>

                      <div className="report-rows">
                        <div className="report-meter-row">
                          <div className="meter-labels">
                            <span>Haemoglobin (HB)</span>
                            <strong className="mono-num">13.8 g/dL · Normal</strong>
                          </div>
                          <div className="meter-track">
                            <span className="meter-fill fill-76" />
                          </div>
                        </div>

                        <div className="report-meter-row">
                          <div className="meter-labels">
                            <span>White Blood Cells</span>
                            <strong className="mono-num">6.2 ×10⁹/L · Normal</strong>
                          </div>
                          <div className="meter-track">
                            <span className="meter-fill fill-62" />
                          </div>
                        </div>

                        <div className="report-meter-row">
                          <div className="meter-labels">
                            <span>Malaria Parasite</span>
                            <strong className="mono-num text-emerald">Not Seen (Negative)</strong>
                          </div>
                          <div className="meter-track">
                            <span className="meter-fill fill-100" />
                          </div>
                        </div>
                      </div>

                      <div className="report-sheet-actions">
                        <span className="rep-act-pill primary">Save PDF Report</span>
                        <span className="rep-act-pill">Share with Doctor</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <p className="cinema-caption">{currentStage.headline}</p>
            </div>
          </div>
        </div>

        {/* Interactive Sample Result Code Checker Below */}
        <div className="qr-checker-bar" data-reveal="up">
          <div className="checker-left">
            <div className="qr-console-top-meta">
              <span className="console-kicker">Interactive Demo</span>
              <span className="console-lock-badge">
                <Icon name="shieldCheck" />
                Sample codes only
              </span>
            </div>
            <h3>{t.demoTitle}</h3>
            <p className="checker-note">{t.demoNote}</p>

            <form className="qr-verify-form" onSubmit={handleSubmit}>
              <label htmlFor="qr-token-input" className="sr-only">
                Enter result code
              </label>
              <div className="qr-input-group">
                <input
                  ref={inputRef}
                  id="qr-token-input"
                  type="text"
                  className="mono-num qr-token-input"
                  value={tokenInput}
                  onChange={(event) => setTokenInput(event.target.value)}
                  placeholder="e.g. F2C-KN-8842"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button type="submit" className="btn-verify-submit">
                  {t.checkBtn}
                </button>
              </div>
            </form>

            <div className="sample-tokens-row" aria-label="Sample result codes">
              <span className="sample-label">Tap a sample:</span>
              <div className="sample-pills">
                {QR_DEMO_REPORTS.map((sample) => {
                  const active =
                    submittedToken.trim().toUpperCase() === sample.token.toUpperCase()
                  return (
                    <button
                      key={sample.token}
                      type="button"
                      className={active ? 'sample-token-btn active' : 'sample-token-btn'}
                      onClick={() => handleSelectSample(sample.token)}
                    >
                      <span className="mono-num">{sample.token}</span>
                      <span className="sample-chip-sub">{sample.chipLabel}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="checker-right">
            {matchedLiveRequest && !matchedReport ? (
              <div className="qr-certificate-card status-verified" role="status" aria-live="polite">
                <div className="cert-headline">
                  <div className="cert-badges-line">
                    <span className="mono-num cert-token-id">{matchedLiveRequest.requestNumber}</span>
                    <span
                      className={
                        matchedLiveRequest.status === 'completed'
                          ? 'cert-status-pill verified'
                          : 'cert-status-pill processing'
                      }
                    >
                      <Icon name={matchedLiveRequest.status === 'completed' ? 'check' : 'clock'} />
                      {matchedLiveRequest.status === 'completed' ? 'Signed & Ready' : 'In Lab Processing'}
                    </span>
                  </div>
                  <h4>{matchedLiveRequest.template.name}</h4>
                  <span className="cert-dept">{matchedLiveRequest.patient.fullName}</span>
                </div>
                <div className="cert-footer" style={{ marginTop: 14 }}>
                  <Link
                    to={`/verify/lab/${encodeURIComponent(matchedLiveRequest.requestNumber)}`}
                    className="sample-restore-btn"
                  >
                    Open Full Result &amp; Print PDF →
                  </Link>
                </div>
              </div>
            ) : matchedReport ? (
              <div
                className={`qr-certificate-card status-${matchedReport.status}`}
                role="status"
                aria-live="polite"
              >
                <div className="cert-top-row">
                  <div className="cert-qr-frame" aria-hidden="true">
                    <svg viewBox="0 0 36 36" className="cert-qr-svg">
                      {matchedReport.qrBits.map((bit, idx) => {
                        if (!bit) return null
                        const col = idx % 9
                        const row = Math.floor(idx / 9)
                        return (
                          <rect
                            key={idx}
                            x={col * 4}
                            y={row * 4}
                            width="3.2"
                            height="3.2"
                            rx="0.6"
                          />
                        )
                      })}
                    </svg>
                  </div>

                  <div className="cert-headline">
                    <div className="cert-badges-line">
                      <span className="mono-num cert-token-id">{matchedReport.token}</span>
                      {matchedReport.status === 'verified' ? (
                        <span className="cert-status-pill verified">
                          <Icon name="check" />
                          Genuine result
                        </span>
                      ) : (
                        <span className="cert-status-pill processing">
                          <Icon name="clock" />
                          Still being tested
                        </span>
                      )}
                    </div>
                    <h4>{matchedReport.assayTitle}</h4>
                    <span className="cert-dept">{matchedReport.department}</span>
                  </div>
                </div>

                <dl className="cert-meta-grid">
                  <div>
                    <dt>Sample taken</dt>
                    <dd>{matchedReport.collectedAt}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{matchedReport.verifiedAt}</dd>
                  </div>
                  <div>
                    <dt>Time taken</dt>
                    <dd className="mono-num">{matchedReport.tatAchieved}</dd>
                  </div>
                  <div>
                    <dt>Security code</dt>
                    <dd className="mono-num">{matchedReport.integrityHash}</dd>
                  </div>
                </dl>

                <div className="cert-footer">
                  <p>{matchedReport.summaryNote}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="cert-origin">
                      <Icon name="pin" />
                      {matchedReport.branchOrigin}
                    </span>
                    {matchedLiveRequest && (
                      <Link
                        to={`/verify/lab/${encodeURIComponent(matchedLiveRequest.requestNumber)}`}
                        className="sample-restore-btn"
                      >
                        Open Full Verified Report →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="qr-unmatched-card" role="status" aria-live="polite">
                <div className="unmatched-header">
                  <Icon name="shieldCheck" />
                  <div>
                    <h4>Code not found in demo</h4>
                    <p>
                      <strong className="mono-num">{submittedToken.toUpperCase()}</strong> is not one
                      of our sample codes. Private patient results are never listed in public search.
                    </p>
                  </div>
                </div>
                <div className="unmatched-actions">
                  <button
                    type="button"
                    className="sample-restore-btn"
                    onClick={() => handleSelectSample(QR_DEMO_REPORTS[0].token)}
                  >
                    Show sample ({QR_DEMO_REPORTS[0].token})
                  </button>
                  <a href={SITE_INFO.primaryPhoneHref} className="unmatched-call mono-num">
                    <Icon name="phone" />
                    Call Desk: {SITE_INFO.primaryPhoneDisplay}
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
