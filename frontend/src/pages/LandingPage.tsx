import { useRef, useState } from 'react'
import { Footer } from '../components/layout/Footer'
import { Header } from '../components/layout/Header'
import { MobileQuickDock } from '../components/layout/MobileQuickDock'
import { Icon } from '../components/ui/Icon'
import { SITE_INFO } from '../data/siteInfo'
import { FacilityShowcase } from '../components/sections/FacilityShowcase'
import { GeneralManagerQuote } from '../components/sections/GeneralManagerQuote'
import { Hero } from '../components/sections/Hero'
import { LabCatalog } from '../components/sections/LabCatalog'
import { QrVerificationPreview } from '../components/sections/QrVerificationPreview'
import { Services } from '../components/sections/Services'
import { SpecialDiscounts } from '../components/sections/SpecialDiscounts'
import { Visit } from '../components/sections/Visit'
import { LanguageProvider } from '../context/LanguageContext'
import { useBidirectionalScroll } from '../hooks/useBidirectionalScroll'

function LandingContent() {
  const qrInputRef = useRef<HTMLInputElement | null>(null)
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([])

  useBidirectionalScroll()

  const focusQrVerifier = () => {
    window.setTimeout(() => {
      qrInputRef.current?.focus({ preventScroll: true })
      qrInputRef.current?.select()
    }, 320)
  }

  const toggleTest = (id: string) => {
    setSelectedTestIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const addTests = (ids: readonly string[]) => {
    setSelectedTestIds((prev) => {
      const merged = new Set(prev)
      for (const id of ids) merged.add(id)
      return Array.from(merged)
    })
  }

  const clearTests = () => setSelectedTestIds([])

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <Header onVerifyClick={focusQrVerifier} />
      <main id="main">
        <Hero onPreviewQrClick={focusQrVerifier} />
        <Services />
        <FacilityShowcase
          selectedTestIds={selectedTestIds}
          onToggleTest={toggleTest}
        />
        <LabCatalog
          selectedIds={selectedTestIds}
          onToggleTest={toggleTest}
          onAddTests={addTests}
          onClearTests={clearTests}
        />
        <QrVerificationPreview inputRef={qrInputRef} />
        <SpecialDiscounts />
        <GeneralManagerQuote />
        <Visit />
      </main>
      <Footer />
      <a
        href={SITE_INFO.whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="floating-whatsapp-btn"
        aria-label="Chat with Fast2Care on WhatsApp"
        title="Chat on WhatsApp (0904 547 8249)"
      >
        <Icon name="whatsapp" />
        <span className="floating-whatsapp-label">WhatsApp</span>
      </a>
      <MobileQuickDock hidden={selectedTestIds.length > 0} />
    </div>
  )
}

export function LandingPage() {
  return (
    <LanguageProvider>
      <LandingContent />
    </LanguageProvider>
  )
}
