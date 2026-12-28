import { useState } from 'react'
import labImg from '../../assets/facility-laboratory.jpg'
import counterImg from '../../assets/facility-pharmacy-counter.jpg'
import shelvesImg from '../../assets/facility-pharmacy-shelves.jpg'
import receptionImg from '../../assets/facility-reception.jpg'
import { useLanguage } from '../../context/useLanguage'
import { formatNaira } from '../../data/labTests'
import { getCopy } from '../../data/translations'
import { useLiveLabCatalog } from '../../hooks/useLiveLabCatalog'
import { Icon, type IconName } from '../ui/Icon'

type PhotoHotspot = {
  id: string
  num: string
  x: number
  y: number
  title: string
  detail: string
  badge: string
  linkedTestId?: string
  linkedTestLabel?: string
}

type FacilitySpot = {
  id: string
  label: string
  title: string
  description: string
  image: string
  alt: string
  width: number
  height: number
  icon: IconName
  hotspots: readonly PhotoHotspot[]
}

const SPOTS: readonly FacilitySpot[] = [
  {
    id: 'lab',
    label: 'Laboratory',
    title: 'A clean lab with modern machines',
    description:
      'Tap the numbered pins on our real Kano lab photo to see the exact machines that run your tests.',
    image: labImg,
    alt: 'Fast2Care laboratory with blue cabinets, a microscope and automated blood test machines, with a scientist at work',
    width: 1120,
    height: 630,
    icon: 'test',
    hotspots: [
      {
        id: 'analyzer',
        num: '1',
        x: 49,
        y: 60,
        title: '5-Part Automated Blood Analyzer',
        detail: 'Runs Full Blood Count (FBC) automatically with high accuracy—results ready in about 2 hours.',
        badge: '₦4,000 · 2 HRS',
        linkedTestId: 'fbc',
        linkedTestLabel: 'Full Blood Count (FBC)',
      },
      {
        id: 'microscope',
        num: '2',
        x: 26,
        y: 59,
        title: 'LED Clinical Microscope',
        detail: 'Used for Malaria Parasite, Urine Microscopy, Stool and blood film checks with crystal clarity.',
        badge: 'From ₦2,000 · 1–2 HRS',
        linkedTestId: 'mp-widal',
        linkedTestLabel: 'MP & Widal (₦3,000)',
      },
      {
        id: 'centrifuge',
        num: '3',
        x: 33,
        y: 62,
        title: 'Digital Bench Centrifuge',
        detail: 'Rapidly prepares serum samples for Liver Function (LFT), Kidney (E/U/Cr), Cholesterol and Hormone tests.',
        badge: '₦6,000 · 2–4 HRS',
        linkedTestId: 'lft',
        linkedTestLabel: 'Liver Function Test',
      },
    ],
  },
  {
    id: 'shelves',
    label: 'Pharmacy',
    title: 'Full shelves of genuine medicines',
    description:
      'Every shelf is stocked from NAFDAC-approved distributors so you can finish your prescription in one stop.',
    image: shelvesImg,
    alt: 'Fast2Care pharmacy with white and wooden shelves fully stocked with medicines, and a staff member arranging them',
    width: 1040,
    height: 780,
    icon: 'pill',
    hotspots: [
      {
        id: 'rx-wall',
        num: '1',
        x: 34,
        y: 50,
        title: 'Prescription Medicine Wall',
        detail: 'Antimalarials, antibiotics, blood pressure and diabetes packs stored at controlled temperature.',
        badge: '100% NAFDAC Approved',
      },
      {
        id: 'oak-bay',
        num: '2',
        x: 84,
        y: 54,
        title: 'Family Care & Wellness Bay',
        detail: 'Vitamins, maternal care, children’s syrups and everyday skin care neatly organized for fast pickup.',
        badge: 'Special Discounts Available',
      },
    ],
  },
  {
    id: 'counter',
    label: 'Pharmacy Counter',
    title: 'Talk to a pharmacist in comfort',
    description:
      'Sit down, ask questions about your medicines and get clear, printed billing at our counter.',
    image: counterImg,
    alt: 'Fast2Care pharmacy counter with glass display shelves, a payment desk and two chairs for customers',
    width: 1040,
    height: 780,
    icon: 'shieldCheck',
    hotspots: [
      {
        id: 'pos-desk',
        num: '1',
        x: 49,
        y: 58,
        title: 'Digital POS & Stock Counter',
        detail: 'Fast barcode checkout and clear itemized receipts—ready for our upcoming live stock tracking.',
        badge: 'Clear Billing',
      },
      {
        id: 'glass-case',
        num: '2',
        x: 68,
        y: 45,
        title: 'Glass OTC Showcase',
        detail: 'Everyday fever, allergy and first-aid items ready for quick pickup with dosage advice.',
        badge: 'Pharmacist Guided',
      },
      {
        id: 'seats',
        num: '3',
        x: 37,
        y: 74,
        title: 'Private Consultation Chairs',
        detail: 'Sit comfortably while our pharmacist explains how and when to take each medicine.',
        badge: 'Unhurried Care',
      },
    ],
  },
  {
    id: 'reception',
    label: 'Reception',
    title: 'A calm, welcoming reception',
    description:
      'Drop your sample in minutes, collect your QR receipt and head straight home—no long bench waits.',
    image: receptionImg,
    alt: 'Fast2Care reception desk with the Fast2Care logo, waiting chairs and the laboratory entrance behind',
    width: 1024,
    height: 576,
    icon: 'building',
    hotspots: [
      {
        id: 'front-desk',
        num: '1',
        x: 72,
        y: 58,
        title: '5-Minute Check-In & QR Slip Desk',
        detail: 'Register quickly, get your printed QR code receipt and leave your WhatsApp number for home results.',
        badge: 'No Waiting Room Needed',
      },
      {
        id: 'lab-door',
        num: '2',
        x: 20,
        y: 48,
        title: 'Laboratory Suite Entrance',
        detail: 'Clean, air-conditioned sample room located directly behind reception.',
        badge: 'Step Inside in Seconds',
      },
    ],
  },
] as const

type FacilityShowcaseProps = {
  selectedTestIds: readonly string[]
  onToggleTest: (id: string) => void
}

export function FacilityShowcase({ selectedTestIds, onToggleTest }: FacilityShowcaseProps) {
  const { lang } = useLanguage()
  const t = getCopy(lang).facility
  const { priceById } = useLiveLabCatalog()

  const [activeId, setActiveId] = useState<string>(SPOTS[0].id)
  const [activePinId, setActivePinId] = useState<string>(SPOTS[0].hotspots[0].id)

  const active = SPOTS.find((spot) => spot.id === activeId) ?? SPOTS[0]
  const activePin =
    active.hotspots.find((pin) => pin.id === activePinId) ?? active.hotspots[0]

  const handleSelectRoom = (spot: FacilitySpot) => {
    setActiveId(spot.id)
    setActivePinId(spot.hotspots[0].id)
  }

  const isLinkedAdded = activePin.linkedTestId
    ? selectedTestIds.includes(activePin.linkedTestId)
    : false
  const livePinPrice = activePin.linkedTestId ? priceById.get(activePin.linkedTestId) : undefined
  const dynamicPinBadge =
    livePinPrice !== undefined ? `${formatNaira(livePinPrice)} · Live Tariff` : activePin.badge

  return (
    <section className="facility-section" id="facility" aria-labelledby="facility-heading">
      <div className="container">
        <div className="facility-header" data-reveal="up">
          <p className="kicker-line">
            <span>{t.kicker}</span>
          </p>
          <h2 id="facility-heading">{t.heading}</h2>
          <p className="facility-lead">{t.lead}</p>
        </div>

        <div className="facility-tabs" role="tablist" aria-label="Choose a room">
          {SPOTS.map((spot) => {
            const isActive = spot.id === active.id
            return (
              <button
                key={spot.id}
                type="button"
                role="tab"
                id={`facility-tab-${spot.id}`}
                aria-selected={isActive}
                aria-controls="facility-panel"
                className={isActive ? 'facility-tab active' : 'facility-tab'}
                onClick={() => handleSelectRoom(spot)}
              >
                <Icon name={spot.icon} />
                <span>{spot.label}</span>
              </button>
            )
          })}
        </div>

        <div
          className="facility-stage"
          id="facility-panel"
          role="tabpanel"
          data-reveal="scale"
          aria-labelledby={`facility-tab-${active.id}`}
        >
          <figure className="facility-photo hotspot-canvas">
            <img
              key={active.id}
              src={active.image}
              alt={active.alt}
              width={active.width}
              height={active.height}
              loading="lazy"
              decoding="async"
            />
            {active.hotspots.map((pin) => {
              const isPinActive = pin.id === activePin.id
              return (
                <button
                  key={pin.id}
                  type="button"
                  className={isPinActive ? 'hotspot-pin active' : 'hotspot-pin'}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  aria-label={`Inspect ${pin.title}`}
                  aria-pressed={isPinActive}
                  onClick={() => setActivePinId(pin.id)}
                >
                  <span className="hotspot-pulse" aria-hidden="true" />
                  <span className="mono-num hotspot-num">{pin.num}</span>
                </button>
              )
            })}
            <span className="hotspot-hint-pill" aria-hidden="true">
              {t.tapHint}
            </span>
          </figure>

          <div className="facility-info">
            <span className="facility-kicker">{active.label}</span>
            <h3>{active.title}</h3>
            <p>{active.description}</p>

            {/* Interactive Hotspot Inspector Card */}
            <div className="hotspot-inspector" key={activePin.id} role="status" aria-live="polite">
              <div className="hotspot-inspector-top">
                <span className="mono-num hotspot-chip">Pin 0{activePin.num}</span>
                <span className="mono-num hotspot-badge">{dynamicPinBadge}</span>
              </div>
              <h4>{activePin.title}</h4>
              <p>{activePin.detail}</p>
              {activePin.linkedTestId && (
                <button
                  type="button"
                  className={isLinkedAdded ? 'btn-hotspot-add added' : 'btn-hotspot-add'}
                  onClick={() => onToggleTest(activePin.linkedTestId!)}
                >
                  <Icon name={isLinkedAdded ? 'check' : 'plus'} />
                  <span>
                    {isLinkedAdded
                      ? t.addedTest
                      : `${t.addTest}: ${activePin.linkedTestLabel}`}
                  </span>
                </button>
              )}
            </div>

            {/* Quick Pin Selector Strip */}
            <div className="hotspot-pin-list">
              {active.hotspots.map((pin) => (
                <button
                  key={pin.id}
                  type="button"
                  className={pin.id === activePin.id ? 'pin-jump-btn active' : 'pin-jump-btn'}
                  onClick={() => setActivePinId(pin.id)}
                >
                  <span className="mono-num">{pin.num}</span>
                  <span>{pin.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="facility-thumbs" aria-hidden="true">
          {SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              tabIndex={-1}
              className={spot.id === active.id ? 'facility-thumb active' : 'facility-thumb'}
              onClick={() => handleSelectRoom(spot)}
            >
              <img src={spot.image} alt="" loading="lazy" decoding="async" width={160} height={110} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
