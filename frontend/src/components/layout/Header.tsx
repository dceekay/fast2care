import { useEffect, useState } from 'react'
import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { getKanoBranchStatus } from '../../utils/kanoHours'
import { Icon } from '../ui/Icon'
import { Brand } from './Brand'

type HeaderProps = {
  onVerifyClick?: () => void
}

export function Header({ onVerifyClick }: HeaderProps) {
  const { lang, setLang } = useLanguage()
  const t = getCopy(lang)

  const [menuOpen, setMenuOpen] = useState(false)
  const [nowTs, setNowTs] = useState(() => Date.now())
  const branchStatus = getKanoBranchStatus(lang, new Date(nowTs))

  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowTs(Date.now())
    }, 60_000)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!menuOpen) {
      document.body.style.overflow = ''
      return
    }
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const handleVerifyAction = () => {
    closeMenu()
    onVerifyClick?.()
  }

  return (
    <div className="site-chrome">
      <div className="utility-bar" role="region" aria-label="Location, live Kano status, and phone numbers">
        <div className="container utility-inner">
          <div className="utility-location">
            <Icon name="pin" />
            <span>{SITE_INFO.shortLocation}</span>
          </div>
          <div className="utility-right">
            <span className={branchStatus.isOpen ? 'utility-tat is-open' : 'utility-tat is-after'}>
              <span className="pulse-dot" aria-hidden="true" />
              <span>{branchStatus.statusText}</span>
              <span className="mono-num utility-wat">· {branchStatus.timeLabel}</span>
            </span>
            <div className="utility-phones" aria-label="Phone numbers">
              <a href={SITE_INFO.primaryPhoneHref} className="mono-num">
                <Icon name="phone" />
                {SITE_INFO.primaryPhoneDisplay}
              </a>
              <span className="utility-sep" aria-hidden="true">·</span>
              <a href={SITE_INFO.secondaryPhoneHref} className="mono-num utility-phone-secondary">
                {SITE_INFO.secondaryPhoneDisplay}
              </a>
            </div>
          </div>
        </div>
      </div>

      {menuOpen && (
        <div
          className="nav-backdrop"
          aria-hidden="true"
          onClick={closeMenu}
        />
      )}

      <header className="glass-header">
        <div className="container nav-wrap">
          <Brand variant="light" />

          <div className="header-mobile-controls">
            <div className="lang-switch" role="group" aria-label="Choose language">
              <button
                type="button"
                className={lang === 'en' ? 'lang-btn active' : 'lang-btn'}
                aria-pressed={lang === 'en'}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={lang === 'ha' ? 'lang-btn active' : 'lang-btn'}
                aria-pressed={lang === 'ha'}
                onClick={() => setLang('ha')}
              >
                HA
              </button>
            </div>

            <button
              className="menu-button"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="main-navigation"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <Icon name={menuOpen ? 'close' : 'menu'} />
            </button>
          </div>

          <nav
            id="main-navigation"
            className={menuOpen ? 'nav-panel open' : 'nav-panel'}
            aria-label="Main navigation"
          >
            <div className="nav-links">
              <a href="#services" onClick={closeMenu}>{t.nav.services}</a>
              <a href="#facility" onClick={closeMenu}>{t.nav.center}</a>
              <a href="#price-list" onClick={closeMenu}>{t.nav.prices}</a>
              <a href="#qr-results" onClick={closeMenu}>{t.nav.results}</a>
              <a href="#discounts" onClick={closeMenu}>{t.nav.discounts}</a>
              <a href="#contact" onClick={closeMenu}>{t.nav.findUs}</a>
            </div>
            <div className="nav-actions">
              <div className="lang-switch desktop-lang" role="group" aria-label="Choose language">
                <button
                  type="button"
                  className={lang === 'en' ? 'lang-btn active' : 'lang-btn'}
                  aria-pressed={lang === 'en'}
                  onClick={() => setLang('en')}
                >
                  EN
                </button>
                <button
                  type="button"
                  className={lang === 'ha' ? 'lang-btn active' : 'lang-btn'}
                  aria-pressed={lang === 'ha'}
                  onClick={() => setLang('ha')}
                >
                  HA
                </button>
              </div>
              <a
                href="#qr-results"
                className="btn-glass-nav"
                onClick={handleVerifyAction}
              >
                <Icon name="qr" />
                {t.nav.checkResult}
              </a>
              <a
                href={SITE_INFO.primaryPhoneHref}
                className="btn-primary-nav"
                onClick={closeMenu}
              >
                <Icon name="phone" />
                {t.nav.callUs}
              </a>
            </div>
          </nav>
        </div>
        <div className="scroll-progress-line" aria-hidden="true" />
      </header>
    </div>
  )
}
