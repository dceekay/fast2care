import { useEffect, useState } from 'react'
import receptionImg from '../../assets/facility-reception.jpg'
import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { copyTextToClipboard } from '../../utils/clipboard'
import { getKanoBranchStatus } from '../../utils/kanoHours'
import { Icon } from '../ui/Icon'

export function Visit() {
  const { lang } = useLanguage()
  const t = getCopy(lang).visit

  const [copiedAddress, setCopiedAddress] = useState(false)
  const [nowTs, setNowTs] = useState(() => Date.now())
  const branchStatus = getKanoBranchStatus(lang, new Date(nowTs))

  useEffect(() => {
    const tick = window.setInterval(() => setNowTs(Date.now()), 60_000)
    return () => window.clearInterval(tick)
  }, [])

  const handleCopyAddress = async () => {
    const ok = await copyTextToClipboard(SITE_INFO.fullAddressCopy)
    if (ok) {
      setCopiedAddress(true)
      window.setTimeout(() => setCopiedAddress(false), 2800)
    }
  }

  return (
    <section className="visit-section" id="contact" aria-labelledby="visit-heading">
      <div className="container">
        <div className="visit-card-shell">
          <div className="visit-info-col" data-reveal="left">
            <p className="kicker-line">
              <span>{t.kicker}</span>
            </p>
            <h2 id="visit-heading">{t.heading}</h2>
            <p className="visit-intro">{t.intro}</p>

            {/* Live Kano Branch Hours Card */}
            <div className={branchStatus.isOpen ? 'live-kano-status open' : 'live-kano-status'}>
              <span className="pulse-dot" aria-hidden="true" />
              <div>
                <strong>
                  {branchStatus.statusText} · <span className="mono-num">{branchStatus.timeLabel}</span>
                </strong>
                <span>{branchStatus.subText}</span>
              </div>
            </div>

            <div className="landmark-breakdown">
              <div className="landmark-row">
                <div className="landmark-icon">
                  <Icon name="pin" />
                </div>
                <div>
                  <span className="landmark-kicker">Address</span>
                  <strong>{SITE_INFO.streetArea}, Kano</strong>
                  <p>{SITE_INFO.proximityNote}</p>
                </div>
              </div>

              <div className="landmark-row highlight">
                <div className="landmark-icon">
                  <Icon name="map" />
                </div>
                <div>
                  <span className="landmark-kicker">Easy Landmarks</span>
                  <strong>{SITE_INFO.landmarks}</strong>
                  <p>Just tell your driver &ldquo;Opposite Season 7, next to Zeen Noor Hotel&rdquo;</p>
                </div>
              </div>

              <div className="landmark-row">
                <div className="landmark-icon">
                  <Icon name="clock" />
                </div>
                <div>
                  <span className="landmark-kicker">Daily Hours</span>
                  <strong>7:30 AM – 9:30 PM (WAT)</strong>
                  <p>For fasting tests (blood sugar or cholesterol), morning visits (7:30 AM – 10:30 AM) work best</p>
                </div>
              </div>
            </div>

            <div className="visit-utility-actions">
              <button
                type="button"
                className={copiedAddress ? 'btn-copy-address copied' : 'btn-copy-address'}
                onClick={handleCopyAddress}
              >
                <Icon name={copiedAddress ? 'check' : 'copy'} />
                <span>{copiedAddress ? t.copiedAddress : t.copyAddress}</span>
              </button>

              <a
                href={SITE_INFO.googleMapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-maps-link"
              >
                <span>{t.openMaps}</span>
                <Icon name="arrowUpRight" />
              </a>

              <a
                href={SITE_INFO.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-visit-whatsapp"
              >
                <Icon name="whatsapp" />
                <span>{t.whatsappUs}</span>
              </a>
            </div>
          </div>

          <div className="visit-wayfinding-col" data-reveal="right">
            <figure className="visit-reception-preview">
              <img
                src={receptionImg}
                alt="Fast2Care reception desk and waiting area opposite Season 7 on Gwarzo Road"
                width={1024}
                height={576}
                loading="lazy"
                decoding="async"
              />
              <figcaption>
                <Icon name="building" />
                <span>Our Reception Lobby · Opposite Season 7, Rijiyar Zaki</span>
              </figcaption>
            </figure>

            <div className="corridor-card" aria-label="Gwarzo Road landmarks guide">
              <div className="corridor-header">
                <span className="corridor-tag">Along Gwarzo Road · Kano</span>
                <span className="mono-num corridor-axis">Rijiyar Zaki</span>
              </div>

              <div className="corridor-diagram">
                <div className="corridor-node muted">
                  <span className="node-dot" aria-hidden="true" />
                  <div>
                    <strong>BUK New Site</strong>
                    <span>A few minutes down Gwarzo Road</span>
                  </div>
                </div>

                <div className="corridor-connector" aria-hidden="true" />

                <div className="corridor-node active">
                  <span className="node-beacon" aria-hidden="true" />
                  <div className="node-destination-box">
                    <span className="dest-badge">FAST2CARE CENTER</span>
                    <strong>Rafin Dan Nana · Rijiyar Zaki</strong>
                    <div className="dest-landmarks">
                      <span>Opposite Season 7</span>
                      <span>Next to Zeen Noor Hotel</span>
                    </div>
                  </div>
                </div>

                <div className="corridor-connector" aria-hidden="true" />

                <div className="corridor-node muted">
                  <span className="node-dot" aria-hidden="true" />
                  <div>
                    <strong>Kabuga / City Center</strong>
                    <span>Heading into Kano town</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="direct-lines-card">
              <span className="lines-kicker">Tap to Call Reception, Lab or Pharmacy</span>
              <div className="phone-cta-grid">
                <a href={SITE_INFO.primaryPhoneHref} className="phone-call-card primary">
                  <div className="phone-card-icon">
                    <Icon name="phone" />
                  </div>
                  <div>
                    <span className="phone-role">Lab &amp; Reception</span>
                    <strong className="mono-num">{SITE_INFO.primaryPhoneDisplay}</strong>
                  </div>
                </a>

                <a href={SITE_INFO.secondaryPhoneHref} className="phone-call-card secondary">
                  <div className="phone-card-icon">
                    <Icon name="phone" />
                  </div>
                  <div>
                    <span className="phone-role">Pharmacy &amp; Clinic</span>
                    <strong className="mono-num">{SITE_INFO.secondaryPhoneDisplay}</strong>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Referring Clinician Strip (consolidated cleanly from retired About section) */}
        <div className="workflow-assurance-strip visit-refer-strip" data-reveal="up">
          <div className="assurance-text">
            <strong>{t.referTitle}</strong>
            <span>{t.referBody}</span>
          </div>
          <div className="assurance-actions">
            <a href={SITE_INFO.primaryPhoneHref} className="btn-glass-inline mono-num">
              <Icon name="phone" />
              {SITE_INFO.primaryPhoneDisplay}
            </a>
            <a href="#price-list" className="btn-primary-inline">
              See Lab Prices
              <Icon name="arrow" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
