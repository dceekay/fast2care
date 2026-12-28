import { useState } from 'react'
import fast2careLogo from '../../assets/fast2care-logo.png'
import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO, buildWhatsappHref } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { Icon } from '../ui/Icon'

type DiscountGroup = {
  id: string
  code: string
  groupName: string
  tagline: string
  badge: string
  summary: string
  eligibleItems: readonly string[]
  howToClaim: string
  whatsappPrompt: string
}

const DISCOUNT_GROUPS: readonly DiscountGroup[] = [
  {
    id: 'refills',
    code: 'CARE-REFILL',
    groupName: 'Regular Medicine Refills',
    tagline: 'For returning blood pressure, diabetes & long-term care customers',
    badge: 'Loyalty Care Rate',
    summary:
      'If you buy routine monthly medicines for yourself or your parents, selected maintenance packs and follow-up blood sugar or BP checks qualify for special returning-customer discounts.',
    eligibleItems: [
      'Selected monthly blood pressure & diabetes medicine packs',
      'Discounted Fasting Blood Sugar or HbA1c check with refill',
      'Selected everyday vitamins and family wellness items',
    ],
    howToClaim: 'Mention your regular refill at our Rijiyar Zaki pharmacy counter or check on WhatsApp.',
    whatsappPrompt:
      'Hello Fast2Care, I buy regular monthly medicines and would like to check which items qualify for your returning customer discount.',
  },
  {
    id: 'students',
    code: 'BUK-CAMPUS',
    groupName: 'Students & Campus Staff',
    tagline: 'Minutes from BUK New Site along Gwarzo Road',
    badge: 'Campus Care Price',
    summary:
      'Students and staff around Rijiyar Zaki and BUK New Site enjoy friendly discounts on selected common lab checks and everyday pharmacy essentials.',
    eligibleItems: [
      'Selected Malaria + Typhoid (MP & Widal) & PCV checks',
      'Selected ulcer (H. Pylori) & basic infection tests',
      'Selected first-aid, fever & everyday OTC medicines',
    ],
    howToClaim: 'Show a valid student or staff ID card at reception before billing.',
    whatsappPrompt:
      'Hello Fast2Care, I am a student/staff near BUK New Site and would like to ask about discounted tests or medicines.',
  },
  {
    id: 'families',
    code: 'FAMILY-BUNDLE',
    groupName: 'Couples & Family Bundles',
    tagline: 'When booking multiple tests or pre-marital packages together',
    badge: 'Bundle Savings',
    summary:
      'Booking tests for two or more family members—or full pre-marital screening for a couple—unlocks reduced bundle pricing on selected tests.',
    eligibleItems: [
      'Couple Pre-Marital Screening (Genotype, Blood Group & Infections)',
      'Multi-test wellness checks (Full Blood Count + Liver + Kidney)',
      'Selected antenatal & children’s supplement packs',
    ],
    howToClaim: 'Ask reception for the Couple or Family Bundle rate when checking in.',
    whatsappPrompt:
      'Hello Fast2Care, I want to ask about your Couple / Family bundle discount for multiple lab tests.',
  },
  {
    id: 'partners',
    code: 'CLINIC-PARTNER',
    groupName: 'Referring Doctors & Clinics',
    tagline: 'For partner clinics, nurses & bulk prescription orders',
    badge: 'Partner Tariff',
    summary:
      'Local clinics, maternity homes and doctors around Kano get special partner consideration on selected referred lab panels and clinic supply items.',
    eligibleItems: [
      'Selected referred haematology, hormone & chemistry panels',
      'Selected clinic consumables & bulk prescription items',
      'Direct phone & WhatsApp result coordination with our lab',
    ],
    howToClaim: 'Speak with our General Manager’s desk or message us to register your clinic.',
    whatsappPrompt:
      'Hello Fast2Care, I am contacting from a clinic/practice in Kano to ask about partner discounts on referred tests and supplies.',
  },
] as const

export function SpecialDiscounts() {
  const { lang } = useLanguage()
  const t = getCopy(lang).discounts

  const [activeId, setActiveId] = useState<string>(DISCOUNT_GROUPS[0].id)
  const active = DISCOUNT_GROUPS.find((g) => g.id === activeId) ?? DISCOUNT_GROUPS[0]

  return (
    <section className="discounts-section" id="discounts" aria-labelledby="discounts-heading">
      <div className="container">
        <div className="discounts-layout">
          {/* Left Column: Editorial Intro + Tactile Group Switcher */}
          <div className="discounts-left" data-reveal="left">
            <p className="kicker-line">
              <span>{t.kicker}</span>
            </p>
            <h2 id="discounts-heading">{t.heading}</h2>
            <p className="discounts-lead">{t.lead}</p>

            <div className="discount-selector" role="tablist" aria-label="Customer discount groups">
              {DISCOUNT_GROUPS.map((group, idx) => {
                const isSelected = group.id === active.id
                return (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={isSelected ? 'discount-tab active' : 'discount-tab'}
                    onClick={() => setActiveId(group.id)}
                  >
                    <span className="mono-num discount-tab-num">0{idx + 1}</span>
                    <div className="discount-tab-text">
                      <strong>{group.groupName}</strong>
                      <span>{group.tagline}</span>
                    </div>
                    <Icon name="arrow" className="discount-tab-arrow" />
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right Column: Tactile Royal-Indigo Care Privilege Pass */}
          <div className="discounts-right" data-reveal="right">
            <div className="privilege-pass" key={active.id}>
              <img
                src={fast2careLogo}
                alt=""
                aria-hidden="true"
                className="pass-watermark"
                width={220}
                height={171}
              />

              <div className="pass-top-row">
                <div className="pass-chip-mark">
                  <Icon name="tag" />
                  <span>{active.badge}</span>
                </div>
                <span className="mono-num pass-code">{active.code}</span>
              </div>

              <div className="pass-title-block">
                <h3>{active.groupName}</h3>
                <p>{active.summary}</p>
              </div>

              <div className="pass-items-box">
                <span className="pass-items-label">Selected items included:</span>
                <ul>
                  {active.eligibleItems.map((item) => (
                    <li key={item}>
                      <span className="pass-bullet" aria-hidden="true">
                        <Icon name="check" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pass-how-box">
                <strong>How to get it:</strong> <span>{active.howToClaim}</span>
              </div>

              <div className="pass-actions">
                <a
                  href={buildWhatsappHref(active.whatsappPrompt)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-pass-whatsapp"
                >
                  <Icon name="whatsapp" />
                  <span>{t.askWhatsapp}</span>
                </a>
                <a href={SITE_INFO.primaryPhoneHref} className="btn-pass-call mono-num">
                  <Icon name="phone" />
                  <span>{SITE_INFO.primaryPhoneDisplay}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
