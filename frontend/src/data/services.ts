import type { IconName } from '../components/ui/Icon'
import labImg from '../assets/facility-laboratory.jpg'
import counterImg from '../assets/facility-pharmacy-counter.jpg'
import receptionImg from '../assets/facility-reception.jpg'

export type ServicePillar = {
  id: 'diagnostics' | 'pharmacy' | 'clinic'
  number: string
  eyebrow: string
  title: string
  copy: string
  icon: IconName
  accent: 'cyan' | 'emerald' | 'navy'
  slaMetric: string
  roadmapBadge: string
  capabilities: readonly string[]
  ctaLabel: string
  ctaHref: string
  image: string
  imageAlt: string
}

export const services: readonly ServicePillar[] = [
  {
    id: 'diagnostics',
    number: '01',
    eyebrow: '46 tests · 4 departments',
    title: 'Laboratory Tests',
    copy: 'Modern machines give you accurate results fast. Most tests are ready the same day, many in just 1 to 2 hours.',
    icon: 'test',
    accent: 'cyan',
    slaMetric: 'Results in 1–4 hours',
    roadmapBadge: 'QR-checked results',
    capabilities: [
      'Blood group, PCV, sugar and urine tests in about 1 hour',
      'Liver, kidney, cholesterol, HbA1c and hormone tests',
      'Every result is checked twice before it is released',
    ],
    ctaLabel: 'See lab prices',
    ctaHref: '#price-list',
    image: labImg,
    imageAlt: 'Fast2Care laboratory with blue cabinets, a microscope and automated blood test machines',
  },
  {
    id: 'pharmacy',
    number: '02',
    eyebrow: 'Genuine medicines · Friendly pharmacists',
    title: 'Pharmacy',
    copy: 'Get genuine, NAFDAC-approved medicines at fair prices. Our pharmacists explain how to take them, right next to the lab.',
    icon: 'pill',
    accent: 'emerald',
    slaMetric: 'Well-stocked shelves',
    roadmapBadge: 'Stock tracking coming soon',
    capabilities: [
      'Medicines bought only from approved suppliers',
      'Malaria, antibiotics, blood pressure and diabetes medicines',
      'Clear advice on dosage and cheaper options when possible',
    ],
    ctaLabel: 'Ask the pharmacy',
    ctaHref: '#contact',
    image: counterImg,
    imageAlt: 'Fast2Care pharmacy counter with stocked glass shelves and a payment desk',
  },
  {
    id: 'clinic',
    number: '03',
    eyebrow: 'Walk in · No referral needed',
    title: 'Clinic & Health Checks',
    copy: 'See a health worker, get tested and pick up your medicine in one visit. No need to move between different places.',
    icon: 'clinic',
    accent: 'navy',
    slaMetric: 'Test and treat in one visit',
    roadmapBadge: 'Online records coming soon',
    capabilities: [
      'Pre-marital checks: genotype, blood group and infections',
      'Health checks for students, families and workers',
      'Reception, lab and pharmacy all in one building',
    ],
    ctaLabel: 'Plan your visit',
    ctaHref: '#contact',
    image: receptionImg,
    imageAlt: 'Fast2Care reception desk and waiting area with the laboratory entrance behind',
  },
] as const
