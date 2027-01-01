import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/ui/Icon'
import { formatNaira } from '../data/labTests'
import { SEED_FAST2CARE_TEMPLATES } from '../data/seedLabTemplates'
import { buildWhatsappHref, SITE_INFO } from '../data/siteInfo'
import { limsStore } from '../services/limsStore'
import type { LabTemplate } from '../types/lims'

const SITE_ORIGIN = 'https://fast2care.vercel.app'

export function TestDetailPage() {
  const { slug = '' } = useParams()

  const allTemplates = useMemo<LabTemplate[]>(() => {
    const live = limsStore.listTemplates().filter((t) => t.isActive)
    return live.length > 0 ? live : SEED_FAST2CARE_TEMPLATES.filter((t) => t.isActive)
  }, [])

  const test = useMemo(() => {
    const clean = slug.trim().toLowerCase()
    return (
      allTemplates.find(
        (t) => t.id.toLowerCase() === clean || t.code.toLowerCase() === clean,
      ) ?? null
    )
  }, [allTemplates, slug])

  const relatedTests = useMemo(() => {
    if (!test) return allTemplates.slice(0, 8)
    const sameCat = allTemplates.filter((t) => t.category === test.category && t.id !== test.id)
    const others = allTemplates.filter((t) => t.category !== test.category && t.id !== test.id)
    return [...sameCat, ...others].slice(0, 8)
  }, [allTemplates, test])

  // Dynamic SEO <title>, <meta description>, canonical link & JSON-LD MedicalTest schema
  useEffect(() => {
    if (!test) return
    const prevTitle = document.title
    const pageTitle = `${test.name} Price in Kano (${formatNaira(test.priceNgn)}) | Fast2Care Rijiyar Zaki`
    const description = `Get ${test.name} (${test.code}) at Fast2Care Pharmacy, Laboratory & Diagnostics Center, Rafin Dan Nana, Gwarzo Road (Opposite Season 7, Rijiyar Zaki, Kano). Price: ${formatNaira(test.priceNgn)}. Ready in ${test.turnaroundTime}. View & verify results online via QR code.`
    const canonicalUrl = `${SITE_ORIGIN}/tests/${encodeURIComponent(test.id)}`

    document.title = pageTitle

    let metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const prevDesc = metaDesc?.content ?? ''
    if (!metaDesc) {
      metaDesc = document.createElement('meta')
      metaDesc.name = 'description'
      document.head.appendChild(metaDesc)
    }
    metaDesc.content = description

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = canonicalUrl

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'MedicalTest',
      name: test.name,
      alternateName: test.code,
      description,
      url: canonicalUrl,
      usedToDiagnose: test.category,
      provider: {
        '@type': 'DiagnosticLab',
        name: SITE_INFO.fullTitle,
        telephone: '+2349045478249',
        url: SITE_ORIGIN,
        address: {
          '@type': 'PostalAddress',
          streetAddress: `${SITE_INFO.streetArea}, ${SITE_INFO.landmarks}`,
          addressLocality: 'Kano',
          addressCountry: 'NG',
        },
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'NGN',
        price: test.priceNgn,
        availability: 'https://schema.org/InStock',
        url: canonicalUrl,
      },
    }

    const scriptId = 'f2c-test-jsonld'
    let ldScript = document.getElementById(scriptId) as HTMLScriptElement | null
    if (!ldScript) {
      ldScript = document.createElement('script')
      ldScript.id = scriptId
      ldScript.type = 'application/ld+json'
      document.head.appendChild(ldScript)
    }
    ldScript.textContent = JSON.stringify(jsonLd)

    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })

    return () => {
      document.title = prevTitle
      if (metaDesc && prevDesc) metaDesc.content = prevDesc
      document.getElementById(scriptId)?.remove()
    }
  }, [test])

  const waHref = test
    ? buildWhatsappHref(
        `Hello Fast2Care Kano, I would like to book ${test.name} (${test.code} — ${formatNaira(test.priceNgn)}). Please share when I can walk in.`,
      )
    : SITE_INFO.whatsappHref

  return (
    <div className="site-shell test-detail-shell">
      <header className="test-detail-header">
        <div className="container test-detail-nav">
          <Link to="/" className="test-detail-brand">
            <img src={fast2careLogo} alt="Fast2Care logo" width={40} height={31} />
            <strong>
              Fast<span>2</span>Care Kano
            </strong>
          </Link>
          <div className="test-detail-nav-actions">
            <Link to="/#price-list" className="btn-portal-ghost">
              All Lab &amp; Scan Prices
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-login-submit inline"
            >
              <Icon name="whatsapp" />
              <span>Book on WhatsApp</span>
            </a>
          </div>
        </div>
      </header>

      <main className="container test-detail-main">
        <nav className="test-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/#price-list">Tests &amp; Scans</Link>
          <span>/</span>
          <span>{test ? test.name : 'Test Details'}</span>
        </nav>

        {!test ? (
          <div className="portal-card" style={{ textAlign: 'center', padding: 36 }}>
            <h1>Test or scan not found</h1>
            <p className="portal-sub">
              Browse our full Kano laboratory and radiology price list to find what you need.
            </p>
            <Link to="/#price-list" className="btn-login-submit inline" style={{ marginTop: 14 }}>
              View All 60+ Tests &amp; Scans
            </Link>
          </div>
        ) : (
          <>
            <article className="test-hero-card">
              <div className="test-hero-main">
                <div className="queue-top-tags">
                  <span className="mono-num studio-code">{test.code}</span>
                  <span className="studio-dept">{test.category}</span>
                  <span className="flag-pill flag-normal">Ready in {test.turnaroundTime}</span>
                </div>
                <h1>{test.name} in Kano</h1>
                <p className="test-hero-desc">
                  Walk in any day at{' '}
                  <strong>
                    Fast2Care Pharmacy, Laboratory &amp; Diagnostics Center, Rafin Dan Nana, Gwarzo
                    Road (Opposite Season 7, Rijiyar Zaki, Kano)
                  </strong>
                  . No need to wait for your report — scan your receipt QR code from home to check
                  live status and verify your signed result.
                </p>

                <div className="test-meta-strip">
                  <div>
                    <span>Specimen / Study</span>
                    <strong>{test.specimen}</strong>
                  </div>
                  <div>
                    <span>Turnaround Time</span>
                    <strong className="mono-num">{test.turnaroundTime}</strong>
                  </div>
                  <div>
                    <span>Department</span>
                    <strong>{test.category}</strong>
                  </div>
                </div>
              </div>

              <aside className="test-price-box">
                <span>Published Walk-In Price</span>
                <strong className="mono-num">{formatNaira(test.priceNgn)}</strong>
                <small>Special discounts available for students, families &amp; seniors</small>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-create-order"
                  style={{ width: '100%', textDecoration: 'none', marginTop: 14 }}
                >
                  <Icon name="whatsapp" />
                  <span>Book via WhatsApp</span>
                </a>
                <a
                  href={SITE_INFO.primaryPhoneHref}
                  className="btn-portal-ghost"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8, textDecoration: 'none' }}
                >
                  <Icon name="phone" />
                  <span className="mono-num">Call {SITE_INFO.primaryPhoneDisplay}</span>
                </a>
              </aside>
            </article>

            {/* Parameters Measured */}
            {test.fields.length > 0 && (
              <section className="portal-card" style={{ marginTop: 22 }}>
                <h2>What This {test.category === 'Radiology' ? 'Scan' : 'Test'} Checks</h2>
                <p className="portal-sub" style={{ marginBottom: 14 }}>
                  {test.notes ||
                    'Performed by licensed Medical Laboratory Scientists / Sonologists at Fast2Care Kano.'}
                </p>
                <div className="test-params-grid">
                  {test.fields.map((f) => (
                    <div key={f.key} className="test-param-chip">
                      <strong>{f.label}</strong>
                      <span className="mono-num">
                        {f.referenceRange
                          ? `Ref: ${f.referenceRange}${f.unit ? ` ${f.unit}` : ''}`
                          : f.unit || 'Structured specialist report'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Related Tests & Scans for Internal SEO Linking */}
            <section className="portal-card" style={{ marginTop: 22 }}>
              <h2>Related Tests &amp; Scans at Fast2Care Kano</h2>
              <div className="test-related-grid">
                {relatedTests.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/tests/${encodeURIComponent(rel.id)}`}
                    className="test-related-card"
                  >
                    <span className="mono-num studio-code">{rel.code}</span>
                    <strong>{rel.name}</strong>
                    <div className="test-related-foot mono-num">
                      <span>{rel.turnaroundTime}</span>
                      <b>{formatNaira(rel.priceNgn)}</b>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <Footer />

      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="floating-whatsapp-btn"
        aria-label="Chat with Fast2Care on WhatsApp"
      >
        <Icon name="whatsapp" />
        <span className="floating-whatsapp-label">WhatsApp</span>
      </a>
    </div>
  )
}
