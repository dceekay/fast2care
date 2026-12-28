import { useEffect, useState, type CSSProperties } from 'react'
import { useLanguage } from '../../context/useLanguage'
import { services } from '../../data/services'
import { getCopy } from '../../data/translations'
import { Icon } from '../ui/Icon'

type ApiServiceItem = {
  id?: string
  name?: string
  description?: string
}

type ApiServicesPayload = {
  services?: ApiServiceItem[]
}

const STARTER_DESCRIPTIONS = new Set([
  'Everyday prescriptions, advice, and essential health products.',
  'Convenient diagnostic services with clear next steps.',
  'Thoughtful care from a team that puts you first.',
])

export function Services() {
  const { lang } = useLanguage()
  const t = getCopy(lang).services

  const [liveOverrides, setLiveOverrides] = useState<Record<string, string>>({})
  const [apiSynced, setApiSynced] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 2200)
    const apiBase =
      (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
      'http://localhost:3001'

    fetch(`${apiBase}/api/services`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<ApiServicesPayload>) : null))
      .then((payload) => {
        if (!payload || !Array.isArray(payload.services)) return
        const nextOverrides: Record<string, string> = {}
        for (const item of payload.services) {
          if (
            item &&
            typeof item.id === 'string' &&
            typeof item.description === 'string' &&
            item.description.trim().length > 24 &&
            !STARTER_DESCRIPTIONS.has(item.description.trim())
          ) {
            nextOverrides[item.id] = item.description.trim()
          }
        }
        setLiveOverrides(nextOverrides)
        setApiSynced(true)
      })
      .catch(() => {
        // Silently fall back to rich local Fast2Care clinical data when offline
      })
      .finally(() => {
        window.clearTimeout(timeoutId)
      })

    return () => {
      window.clearTimeout(timeoutId)
      controller.abort()
    }
  }, [])

  const [leadPillar, ...sidePillars] = services

  return (
    <section className="services-section" id="services" aria-labelledby="services-heading">
      <div className="container">
        <div className="section-header-split" data-reveal="up">
          <div>
            <p className="kicker-line">
              <span>{t.kicker}</span>
            </p>
            <h2 id="services-heading">{t.heading}</h2>
          </div>
          <div className="section-intro-aside">
            <p>{t.aside}</p>
            {apiSynced && (
              <span className="api-sync-badge">
                <span className="pulse-dot" aria-hidden="true" />
                Live service list
              </span>
            )}
          </div>
        </div>

        {/* Asymmetric Editorial Bento: Flagship Lab on Left + Pharmacy & Clinic Stacked on Right */}
        <div className="pillars-bento">
          <article
            id={leadPillar.id}
            data-reveal="left"
            className={`pillar-card pillar-lead pillar-${leadPillar.accent}`}
          >
            <div className="pillar-photo">
              <img
                src={leadPillar.image}
                alt={leadPillar.imageAlt}
                width={1120}
                height={630}
                loading="lazy"
                decoding="async"
              />
            </div>

            <div className="pillar-top">
              <div className="pillar-index-wrap">
                <span className="mono-num pillar-number">{leadPillar.number}</span>
                <span className="pillar-eyebrow">{leadPillar.eyebrow}</span>
              </div>
              <div className="pillar-icon-orb">
                <Icon name={leadPillar.icon} />
              </div>
            </div>

            <h3>{leadPillar.title}</h3>
            <p className="pillar-copy">{liveOverrides[leadPillar.id] ?? leadPillar.copy}</p>

            <div className="pillar-badges">
              <span className="mono-num pillar-sla-tag">
                <Icon name="clock" />
                {leadPillar.slaMetric}
              </span>
              <span className="pillar-roadmap-tag">
                <Icon name="spark" />
                {leadPillar.roadmapBadge}
              </span>
            </div>

            <ul className="pillar-capabilities">
              {leadPillar.capabilities.map((item) => (
                <li key={item}>
                  <span className="cap-check" aria-hidden="true">
                    <Icon name="check" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <a href={leadPillar.ctaHref} className="pillar-cta-link">
              <span>{leadPillar.ctaLabel}</span>
              <Icon name="arrow" />
            </a>
          </article>

          <div className="pillars-side-stack">
            {sidePillars.map((pillar, idx) => {
              const copyText = liveOverrides[pillar.id] ?? pillar.copy
              return (
                <article
                  key={pillar.id}
                  id={pillar.id}
                  data-reveal="right"
                  style={{ '--delay': `${idx * 90}ms` } as CSSProperties}
                  className={`pillar-card pillar-compact pillar-${pillar.accent}`}
                >
                  <div className="pillar-compact-head">
                    <div className="pillar-thumb">
                      <img
                        src={pillar.image}
                        alt={pillar.imageAlt}
                        width={420}
                        height={315}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div className="pillar-compact-intro">
                      <div className="pillar-index-wrap">
                        <span className="mono-num pillar-number">{pillar.number}</span>
                        <span className="pillar-eyebrow">{pillar.eyebrow}</span>
                      </div>
                      <h3>{pillar.title}</h3>
                      <span className="mono-num pillar-sla-tag">
                        <Icon name="clock" />
                        {pillar.slaMetric}
                      </span>
                    </div>
                  </div>

                  <p className="pillar-copy">{copyText}</p>

                  <ul className="pillar-capabilities">
                    {pillar.capabilities.slice(0, 2).map((item) => (
                      <li key={item}>
                        <span className="cap-check" aria-hidden="true">
                          <Icon name="check" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <a href={pillar.ctaHref} className="pillar-cta-link">
                    <span>{pillar.ctaLabel}</span>
                    <Icon name="arrow" />
                  </a>
                </article>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
