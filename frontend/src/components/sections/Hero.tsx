import heroHausaSpecialistImg from '../../assets/hero-hausa-specialist.jpg'
import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { Icon } from '../ui/Icon'

type HeroProps = {
  onPreviewQrClick?: () => void
}

const MINI_QR_CELLS = [
  1, 1, 1, 0, 1, 1, 1,
  1, 0, 1, 1, 1, 0, 1,
  1, 1, 1, 0, 1, 1, 1,
  0, 1, 0, 1, 0, 1, 0,
  1, 1, 1, 1, 0, 1, 1,
  1, 0, 1, 0, 1, 0, 1,
  1, 1, 1, 0, 1, 1, 1,
] as const

export function Hero({ onPreviewQrClick }: HeroProps) {
  const { lang } = useLanguage()
  const t = getCopy(lang).hero

  return (
    <section className="hero-section" aria-labelledby="hero-heading">
      <div className="container hero-grid">
        <div className="hero-copy" data-reveal="up">
          <p className="hero-location-line">
            <span className="loc-marker" aria-hidden="true" />
            <span>{t.location}</span>
          </p>

          <h1 id="hero-heading">
            {t.titleStart}{' '}
            <em className="hero-serif-accent">{t.titleEmphasis}</em>
          </h1>

          <p className="hero-lede">{t.lede}</p>

          <div className="hero-cta-row">
            <a className="btn-primary-hero" href="#qr-results" onClick={onPreviewQrClick}>
              <Icon name="qr" />
              {t.ctaPrimary}
            </a>
            <a className="btn-glass-hero" href="#price-list">
              {t.ctaSecondary}
              <Icon name="arrow" />
            </a>
          </div>

          <div className="hero-direct-desk" aria-label="Call, WhatsApp or view discounts">
            <a href={SITE_INFO.primaryPhoneHref} className="desk-quick-pill">
              <Icon name="phone" />
              <span>{t.call}</span>
              <strong className="mono-num">{SITE_INFO.primaryPhoneDisplay}</strong>
            </a>
            <a
              href={SITE_INFO.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="desk-quick-pill whatsapp"
            >
              <Icon name="whatsapp" />
              <span>{t.whatsapp}</span>
            </a>
            <a href="#discounts" className="desk-quick-pill discount">
              <Icon name="tag" />
              <span>{t.discounts}</span>
            </a>
          </div>

          <dl className="hero-ledger" aria-label="Fast2Care key facts">
            <div>
              <dt className="mono-num">{t.stat1Val}</dt>
              <dd>{t.stat1Sub}</dd>
            </div>
            <div>
              <dt className="mono-num">{t.stat2Val}</dt>
              <dd>{t.stat2Sub}</dd>
            </div>
            <div>
              <dt className="mono-num">{t.stat3Val}</dt>
              <dd>{t.stat3Sub}</dd>
            </div>
          </dl>
        </div>

        <div className="hero-visual-col" data-reveal="right">
          <div className="hero-visual-stage" data-parallax="0.04">
            <div className="hero-photo-frame">
              <img
                src={heroHausaSpecialistImg}
                alt="Smiling Fast2Care health worker in a hijab and a white coat with the Fast2Care logo, holding a tablet in the lab"
                className="hero-photo"
                width={1152}
                height={864}
                fetchPriority="high"
                decoding="async"
              />
            </div>

            <div className="hero-floating-badges">
              <div
                className="float-card float-card-qr"
                aria-label="Example of a QR link lab result"
              >
                <div className="mini-qr-box" aria-hidden="true">
                  <span className="mini-scan-line" />
                  <svg viewBox="0 0 28 28" className="mini-qr-svg">
                    {MINI_QR_CELLS.map((bit, index) => {
                      if (!bit) return null
                      const col = index % 7
                      const row = Math.floor(index / 7)
                      return (
                        <rect
                          key={index}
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
                <div className="float-qr-meta">
                  <div className="float-qr-top">
                    <span className="mono-num float-token">F2C-KN-8842</span>
                    <span className="verified-pill">
                      <Icon name="check" />
                      Ready
                    </span>
                  </div>
                  <strong>{t.floatQrTitle}</strong>
                  <span className="float-sub">{t.floatQrSub}</span>
                </div>
              </div>

              <div
                className="float-card float-card-rx"
                aria-label="Customer discounts and genuine pharmacy"
              >
                <div className="float-rx-icon">
                  <Icon name="tag" />
                </div>
                <div className="float-rx-body">
                  <div className="float-rx-header">
                    <strong>{t.floatRxTitle}</strong>
                  </div>
                  <span>{t.floatRxSub}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="hero-stage-caption">
            <span className="caption-dot" aria-hidden="true" />
            <span>{t.stageCaption}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
