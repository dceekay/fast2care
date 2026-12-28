import type { PaymentMethod, StaffUser } from '../types/lims'
import { limsStore } from './limsStore'

export type PharmacyMedicineCategory =
  | 'Antimalarial'
  | 'Antibiotic'
  | 'Chronic Care'
  | 'Analgesic & GI'
  | 'Vitamins & Wellness'
  | 'Respiratory & Allergy'

export type PharmacyMedicine = {
  id: string
  sku: string
  barcode?: string
  photoDataUrl?: string
  name: string
  category: PharmacyMedicineCategory
  unit: string
  batchNumber: string
  expiryDate: string // YYYY-MM-DD
  nafdacNo: string
  stockQty: number
  reorderLevel: number
  costPriceNgn: number
  sellingPriceNgn: number
  discountEligible: boolean
  updatedAt: string
}

export type PharmacySaleItem = {
  medicineId: string
  sku: string
  name: string
  unit: string
  qty: number
  unitPriceNgn: number
  lineTotalNgn: number
}

export type PharmacySale = {
  id: string
  receiptNo: string
  items: PharmacySaleItem[]
  subtotalNgn: number
  discountNgn: number
  netTotalNgn: number
  paymentMethod: PaymentMethod
  customerName: string
  customerPhone: string
  dispensedBy: string
  syncStatus: 'pending' | 'synced'
  createdAt: string
}

export type PharmacyOutboxEvent = {
  id: string
  entity: 'medicine' | 'sale'
  action: 'upsert' | 'sale_commit'
  recordId: string
  status: 'pending' | 'synced'
  createdAt: string
}

const DB_NAME = 'fast2care_pharmacy_offline_db'
const DB_VERSION = 1

export const PHARMACY_SYNCED_EVENT = 'f2c:pharmacy-synced'

const SEED_MEDICINES: readonly PharmacyMedicine[] = [
  // --- ANTIMALARIALS (5) ---
  {
    id: 'med-coartem',
    sku: 'RX-001',
    barcode: '6154000010018',
    name: 'Artemether / Lumefantrine 80/480mg (Coartem)',
    category: 'Antimalarial',
    unit: 'Pack (6s)',
    batchNumber: 'BT-2609A',
    expiryDate: '2027-09-30',
    nafdacNo: 'A4-1182',
    stockQty: 42,
    reorderLevel: 12,
    costPriceNgn: 2100,
    sellingPriceNgn: 2800,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-lonart-ds',
    sku: 'RX-011',
    barcode: '6154000010117',
    name: 'Lonart DS (Artemether/Lumefantrine 80/480mg)',
    category: 'Antimalarial',
    unit: 'Pack (6s)',
    batchNumber: 'BT-2610L',
    expiryDate: '2027-10-31',
    nafdacNo: 'A4-5109',
    stockQty: 58,
    reorderLevel: 15,
    costPriceNgn: 1750,
    sellingPriceNgn: 2400,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-amatem',
    sku: 'RX-012',
    barcode: '6154000010124',
    name: 'Amatem Softgel (Artemether/Lumefantrine 80/480mg)',
    category: 'Antimalarial',
    unit: 'Pack (6s)',
    batchNumber: 'BT-2608AM',
    expiryDate: '2027-08-31',
    nafdacNo: 'A4-6721',
    stockQty: 35,
    reorderLevel: 12,
    costPriceNgn: 1850,
    sellingPriceNgn: 2500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-artesunate',
    sku: 'RX-013',
    barcode: '6154000010131',
    name: 'Artesunate 60mg IV/IM Injection (Severe Malaria)',
    category: 'Antimalarial',
    unit: 'Vial + Diluent',
    batchNumber: 'BT-2606AR',
    expiryDate: '2027-06-30',
    nafdacNo: 'A4-8820',
    stockQty: 18,
    reorderLevel: 8,
    costPriceNgn: 1650,
    sellingPriceNgn: 2300,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-fansidar',
    sku: 'RX-014',
    barcode: '6154000010148',
    name: 'Sulfadoxine / Pyrimethamine 500/25mg (Fansidar / IPTp)',
    category: 'Antimalarial',
    unit: 'Pack (3s)',
    batchNumber: 'BT-2611FN',
    expiryDate: '2028-02-28',
    nafdacNo: '04-1190',
    stockQty: 40,
    reorderLevel: 10,
    costPriceNgn: 600,
    sellingPriceNgn: 950,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- ANTIBIOTICS (8) ---
  {
    id: 'med-amoxil',
    sku: 'RX-002',
    barcode: '6154000010025',
    name: 'Amoxicillin 500mg Capsules',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2604C',
    expiryDate: '2027-06-30',
    nafdacNo: '04-2910',
    stockQty: 36,
    reorderLevel: 10,
    costPriceNgn: 850,
    sellingPriceNgn: 1300,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-augmentin',
    sku: 'RX-003',
    barcode: '6154000010032',
    name: 'Amoxicillin + Clavulanate 625mg (Augmentin)',
    category: 'Antibiotic',
    unit: 'Pack (14s)',
    batchNumber: 'BT-2611K',
    expiryDate: '2027-11-30',
    nafdacNo: '04-7712',
    stockQty: 8,
    reorderLevel: 10,
    costPriceNgn: 7800,
    sellingPriceNgn: 9500,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-azithro',
    sku: 'RX-008',
    barcode: '6154000010087',
    name: 'Azithromycin 500mg Tablets',
    category: 'Antibiotic',
    unit: 'Pack (3s)',
    batchNumber: 'BT-2605Z',
    expiryDate: '2027-07-31',
    nafdacNo: 'A4-8023',
    stockQty: 22,
    reorderLevel: 8,
    costPriceNgn: 1950,
    sellingPriceNgn: 2700,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-cipro',
    sku: 'RX-015',
    barcode: '6154000010155',
    name: 'Ciprofloxacin 500mg Tablets (Ciprotab)',
    category: 'Antibiotic',
    unit: 'Pack (10s)',
    batchNumber: 'BT-2609CP',
    expiryDate: '2027-12-31',
    nafdacNo: '04-3408',
    stockQty: 46,
    reorderLevel: 12,
    costPriceNgn: 1100,
    sellingPriceNgn: 1700,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-flagyl',
    sku: 'RX-016',
    barcode: '6154000010162',
    name: 'Metronidazole 400mg Tablets (Flagyl)',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2610FL',
    expiryDate: '2028-01-31',
    nafdacNo: '04-0812',
    stockQty: 75,
    reorderLevel: 20,
    costPriceNgn: 300,
    sellingPriceNgn: 550,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-cefuroxime',
    sku: 'RX-017',
    barcode: '6154000010179',
    name: 'Cefuroxime Axetil 500mg Tablets (Zinnat)',
    category: 'Antibiotic',
    unit: 'Pack (10s)',
    batchNumber: 'BT-2607CF',
    expiryDate: '2027-09-30',
    nafdacNo: 'A4-2905',
    stockQty: 19,
    reorderLevel: 8,
    costPriceNgn: 4200,
    sellingPriceNgn: 5500,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-ampiclox',
    sku: 'RX-018',
    barcode: '6154000010186',
    name: 'Ampicillin + Cloxacillin 500mg (Ampiclox)',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2605AC',
    expiryDate: '2027-08-31',
    nafdacNo: '04-1742',
    stockQty: 32,
    reorderLevel: 10,
    costPriceNgn: 1200,
    sellingPriceNgn: 1800,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-erythro',
    sku: 'RX-019',
    barcode: '6154000010193',
    name: 'Erythromycin 500mg Tablets',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2608ER',
    expiryDate: '2027-10-31',
    nafdacNo: '04-2267',
    stockQty: 24,
    reorderLevel: 8,
    costPriceNgn: 1350,
    sellingPriceNgn: 1950,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- CHRONIC CARE: HYPERTENSION, DIABETES, CARDIAC (8) ---
  {
    id: 'med-amlodipine',
    sku: 'RX-004',
    barcode: '6154000010049',
    name: 'Amlodipine 5mg Tablets (Blood Pressure)',
    category: 'Chronic Care',
    unit: 'Pack (28s)',
    batchNumber: 'BT-2608B',
    expiryDate: '2027-10-31',
    nafdacNo: 'A4-5521',
    stockQty: 54,
    reorderLevel: 15,
    costPriceNgn: 1400,
    sellingPriceNgn: 2000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-amlodipine-10',
    sku: 'RX-020',
    barcode: '6154000010209',
    name: 'Amlodipine 10mg Tablets (Blood Pressure)',
    category: 'Chronic Care',
    unit: 'Pack (28s)',
    batchNumber: 'BT-2609B2',
    expiryDate: '2027-11-30',
    nafdacNo: 'A4-5522',
    stockQty: 38,
    reorderLevel: 12,
    costPriceNgn: 1800,
    sellingPriceNgn: 2500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-lisinopril',
    sku: 'RX-021',
    barcode: '6154000010216',
    name: 'Lisinopril 10mg Tablets (ACE Inhibitor)',
    category: 'Chronic Care',
    unit: 'Pack (28s)',
    batchNumber: 'BT-2607LS',
    expiryDate: '2027-09-30',
    nafdacNo: 'A4-4091',
    stockQty: 34,
    reorderLevel: 10,
    costPriceNgn: 1500,
    sellingPriceNgn: 2200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-losartan',
    sku: 'RX-022',
    barcode: '6154000010223',
    name: 'Losartan Potassium 50mg Tablets',
    category: 'Chronic Care',
    unit: 'Pack (28s)',
    batchNumber: 'BT-2610LR',
    expiryDate: '2027-12-31',
    nafdacNo: 'A4-6192',
    stockQty: 26,
    reorderLevel: 10,
    costPriceNgn: 2200,
    sellingPriceNgn: 3000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-moduretic',
    sku: 'RX-023',
    barcode: '6154000010230',
    name: 'Amiloride + Hydrochlorothiazide 5/50mg (Moduretic)',
    category: 'Chronic Care',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2608MD',
    expiryDate: '2027-10-31',
    nafdacNo: '04-1988',
    stockQty: 45,
    reorderLevel: 12,
    costPriceNgn: 950,
    sellingPriceNgn: 1450,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-vasoprin',
    sku: 'RX-024',
    barcode: '6154000010247',
    name: 'Low-Dose Aspirin 75mg Tablets (Vasoprin)',
    category: 'Chronic Care',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2611VP',
    expiryDate: '2028-03-31',
    nafdacNo: '04-4120',
    stockQty: 60,
    reorderLevel: 15,
    costPriceNgn: 650,
    sellingPriceNgn: 1050,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-metformin',
    sku: 'RX-005',
    barcode: '6154000010056',
    name: 'Metformin 500mg Tablets (Diabetes)',
    category: 'Chronic Care',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2607M',
    expiryDate: '2027-08-31',
    nafdacNo: '04-6620',
    stockQty: 48,
    reorderLevel: 15,
    costPriceNgn: 1600,
    sellingPriceNgn: 2200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-glibenclamide',
    sku: 'RX-025',
    barcode: '6154000010254',
    name: 'Glibenclamide 5mg Tablets (Daonil)',
    category: 'Chronic Care',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2606GL',
    expiryDate: '2027-09-30',
    nafdacNo: '04-5501',
    stockQty: 30,
    reorderLevel: 10,
    costPriceNgn: 1100,
    sellingPriceNgn: 1650,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-atorvastatin',
    sku: 'RX-026',
    barcode: '6154000010261',
    name: 'Atorvastatin 20mg Tablets (Cholesterol)',
    category: 'Chronic Care',
    unit: 'Pack (28s)',
    batchNumber: 'BT-2609AT',
    expiryDate: '2027-12-31',
    nafdacNo: 'A4-7012',
    stockQty: 22,
    reorderLevel: 8,
    costPriceNgn: 2500,
    sellingPriceNgn: 3400,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- ANALGESIC & GI (8) ---
  {
    id: 'med-paracetamol',
    sku: 'RX-007',
    barcode: '6154000010070',
    name: 'Paracetamol 500mg Caplets (Emzor)',
    category: 'Analgesic & GI',
    unit: 'Card (10s)',
    batchNumber: 'BT-2612P',
    expiryDate: '2028-04-30',
    nafdacNo: '04-0102',
    stockQty: 110,
    reorderLevel: 25,
    costPriceNgn: 220,
    sellingPriceNgn: 400,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-pcm-syrup',
    sku: 'RX-027',
    barcode: '6154000010278',
    name: 'Paracetamol Paediatric Syrup 120mg/5ml (60ml)',
    category: 'Analgesic & GI',
    unit: 'Bottle (60ml)',
    batchNumber: 'BT-2611PS',
    expiryDate: '2027-11-30',
    nafdacNo: '04-0188',
    stockQty: 44,
    reorderLevel: 12,
    costPriceNgn: 650,
    sellingPriceNgn: 1000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-ibuprofen',
    sku: 'RX-028',
    barcode: '6154000010285',
    name: 'Ibuprofen 400mg Tablets (Pain & Inflammation)',
    category: 'Analgesic & GI',
    unit: 'Card (10s)',
    batchNumber: 'BT-2610IB',
    expiryDate: '2028-01-31',
    nafdacNo: '04-2104',
    stockQty: 64,
    reorderLevel: 15,
    costPriceNgn: 320,
    sellingPriceNgn: 550,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-diclofenac',
    sku: 'RX-029',
    barcode: '6154000010292',
    name: 'Diclofenac Sodium 50mg Tablets (Cataflam / Voltaren)',
    category: 'Analgesic & GI',
    unit: 'Card (10s)',
    batchNumber: 'BT-2608DC',
    expiryDate: '2027-10-31',
    nafdacNo: '04-3315',
    stockQty: 50,
    reorderLevel: 12,
    costPriceNgn: 400,
    sellingPriceNgn: 700,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-omeprazole',
    sku: 'RX-006',
    barcode: '6154000010063',
    name: 'Omeprazole 20mg Capsules (Ulcer / Reflux)',
    category: 'Analgesic & GI',
    unit: 'Card (14s)',
    batchNumber: 'BT-2602E',
    expiryDate: '2027-02-10',
    nafdacNo: 'A4-3319',
    stockQty: 29,
    reorderLevel: 10,
    costPriceNgn: 750,
    sellingPriceNgn: 1200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-antacid',
    sku: 'RX-030',
    barcode: '6154000010308',
    name: 'Gestid / Mist Mag Antacid Suspension (200ml)',
    category: 'Analgesic & GI',
    unit: 'Bottle (200ml)',
    batchNumber: 'BT-2609AN',
    expiryDate: '2027-12-31',
    nafdacNo: '04-6011',
    stockQty: 31,
    reorderLevel: 10,
    costPriceNgn: 1450,
    sellingPriceNgn: 2100,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-ors',
    sku: 'RX-010',
    barcode: '6154000010100',
    name: 'Low-Osmolarity ORS + Zinc Sachets',
    category: 'Analgesic & GI',
    unit: 'Pack (4s)',
    batchNumber: 'BT-2609R',
    expiryDate: '2028-01-31',
    nafdacNo: '04-9045',
    stockQty: 65,
    reorderLevel: 15,
    costPriceNgn: 500,
    sellingPriceNgn: 850,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-loperamide',
    sku: 'RX-031',
    barcode: '6154000010315',
    name: 'Loperamide 2mg Capsules (Imodium / Diarrhoea)',
    category: 'Analgesic & GI',
    unit: 'Card (10s)',
    batchNumber: 'BT-2607LP',
    expiryDate: '2027-11-30',
    nafdacNo: '04-4821',
    stockQty: 38,
    reorderLevel: 10,
    costPriceNgn: 450,
    sellingPriceNgn: 750,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- VITAMINS, MATERNAL & WELLNESS (3) ---
  {
    id: 'med-vitc-zinc',
    sku: 'RX-009',
    barcode: '6154000010094',
    name: 'Vitamin C 1000mg + Zinc Effervescent',
    category: 'Vitamins & Wellness',
    unit: 'Tube (20s)',
    batchNumber: 'BT-2610V',
    expiryDate: '2027-12-31',
    nafdacNo: 'A7-4410',
    stockQty: 6,
    reorderLevel: 10,
    costPriceNgn: 2600,
    sellingPriceNgn: 3500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-folic-acid',
    sku: 'RX-032',
    barcode: '6154000010322',
    name: 'Folic Acid 5mg Tablets (Antenatal / Blood Builder)',
    category: 'Vitamins & Wellness',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2611FA',
    expiryDate: '2028-05-31',
    nafdacNo: '04-0615',
    stockQty: 85,
    reorderLevel: 20,
    costPriceNgn: 250,
    sellingPriceNgn: 450,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-astyfer',
    sku: 'RX-033',
    barcode: '6154000010339',
    name: 'Astyfer / Ferrous Blood Tonic (200ml)',
    category: 'Vitamins & Wellness',
    unit: 'Bottle (200ml)',
    batchNumber: 'BT-2609AS',
    expiryDate: '2027-10-31',
    nafdacNo: 'A4-3180',
    stockQty: 28,
    reorderLevel: 10,
    costPriceNgn: 2400,
    sellingPriceNgn: 3200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- RESPIRATORY & ALLERGY (3) ---
  {
    id: 'med-loratadine',
    sku: 'RX-034',
    barcode: '6154000010346',
    name: 'Loratadine 10mg Tablets (Non-Drowsy Allergy)',
    category: 'Respiratory & Allergy',
    unit: 'Card (10s)',
    batchNumber: 'BT-2608LT',
    expiryDate: '2027-12-31',
    nafdacNo: 'A4-2291',
    stockQty: 40,
    reorderLevel: 10,
    costPriceNgn: 500,
    sellingPriceNgn: 850,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-piriton',
    sku: 'RX-035',
    barcode: '6154000010353',
    name: 'Chlorpheniramine 4mg Tablets (Piriton)',
    category: 'Respiratory & Allergy',
    unit: 'Card (10s)',
    batchNumber: 'BT-2609PR',
    expiryDate: '2028-02-28',
    nafdacNo: '04-1420',
    stockQty: 70,
    reorderLevel: 15,
    costPriceNgn: 200,
    sellingPriceNgn: 350,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-salbutamol',
    sku: 'RX-036',
    barcode: '6154000010360',
    name: 'Salbutamol 100mcg Inhaler (Ventolin / Asthma)',
    category: 'Respiratory & Allergy',
    unit: 'Inhaler (200 doses)',
    batchNumber: 'BT-2607SB',
    expiryDate: '2027-11-30',
    nafdacNo: '04-7105',
    stockQty: 14,
    reorderLevel: 6,
    costPriceNgn: 3800,
    sellingPriceNgn: 4900,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
] as const

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('medicines')) {
        const medStore = db.createObjectStore('medicines', { keyPath: 'id' })
        medStore.createIndex('sku', 'sku', { unique: false })
        medStore.createIndex('category', 'category', { unique: false })
      }
      if (!db.objectStoreNames.contains('sales')) {
        const saleStore = db.createObjectStore('sales', { keyPath: 'id' })
        saleStore.createIndex('createdAt', 'createdAt', { unique: false })
      }
      if (!db.objectStoreNames.contains('syncOutbox')) {
        const outStore = db.createObjectStore('syncOutbox', { keyPath: 'id' })
        outStore.createIndex('status', 'status', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'))
  })
}

function txPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

function waitTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

export const pharmacyDb = {
  async ensureSeeded(): Promise<void> {
    const db = await openDb()
    const writeTx = db.transaction('medicines', 'readwrite')
    const store = writeTx.objectStore('medicines')
    for (const item of SEED_MEDICINES) {
      const existing = (await txPromise(store.get(item.id))) as PharmacyMedicine | undefined
      if (!existing) {
        store.put({ ...item })
      } else if (!existing.barcode && item.barcode) {
        store.put({ ...existing, barcode: item.barcode })
      }
    }
    await waitTx(writeTx)
    db.close()
  },

  async listMedicines(): Promise<PharmacyMedicine[]> {
    await this.ensureSeeded()
    const db = await openDb()
    const tx = db.transaction('medicines', 'readonly')
    const items = await txPromise(tx.objectStore('medicines').getAll())
    db.close()
    return (items as PharmacyMedicine[]).sort((a, b) => a.name.localeCompare(b.name))
  },

  async listSales(): Promise<PharmacySale[]> {
    const db = await openDb()
    const tx = db.transaction('sales', 'readonly')
    const items = await txPromise(tx.objectStore('sales').getAll())
    db.close()
    return (items as PharmacySale[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async getPendingOutboxCount(): Promise<number> {
    const db = await openDb()
    const tx = db.transaction('syncOutbox', 'readonly')
    const all = (await txPromise(tx.objectStore('syncOutbox').getAll())) as PharmacyOutboxEvent[]
    db.close()
    return all.filter((e) => e.status === 'pending').length
  },

  async upsertMedicine(
    input: Omit<PharmacyMedicine, 'updatedAt'>,
    actor: StaffUser | null,
  ): Promise<PharmacyMedicine> {
    const canEditPrice = Boolean(actor?.permissions.includes('users.manage'))
    const db = await openDb()
    const tx = db.transaction(['medicines', 'syncOutbox'], 'readwrite')
    const medStore = tx.objectStore('medicines')
    const existing = (await txPromise(medStore.get(input.id))) as PharmacyMedicine | undefined

    const record: PharmacyMedicine = {
      ...input,
      sellingPriceNgn:
        existing && !canEditPrice
          ? existing.sellingPriceNgn
          : Math.max(0, Math.round(input.sellingPriceNgn)),
      stockQty: Math.max(0, Math.round(input.stockQty)),
      reorderLevel: Math.max(0, Math.round(input.reorderLevel)),
      updatedAt: new Date().toISOString(),
    }

    medStore.put(record)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'medicine',
      action: 'upsert',
      recordId: record.id,
      status: 'pending',
      createdAt: record.updatedAt,
    } satisfies PharmacyOutboxEvent)

    await waitTx(tx)
    db.close()
    limsStore.logActivity({
      category: 'inventory',
      actorName: actor?.fullName ?? 'Pharmacist',
      actorRole: actor?.role ?? 'pharmacist',
      action: existing ? 'Medicine Updated' : 'New Medicine Added',
      summary: `${record.name} (${record.sku}${record.barcode ? ` · ${record.barcode}` : ''}) · Stock ${record.stockQty} · ₦${record.sellingPriceNgn.toLocaleString('en-NG')}.`,
      amountNgn: record.sellingPriceNgn,
    })
    return record
  },

  async restockMedicine(id: string, addQty: number, actor?: StaffUser | null): Promise<PharmacyMedicine> {
    const delta = Math.max(1, Math.round(addQty))
    const db = await openDb()
    const tx = db.transaction(['medicines', 'syncOutbox'], 'readwrite')
    const medStore = tx.objectStore('medicines')
    const existing = (await txPromise(medStore.get(id))) as PharmacyMedicine | undefined
    if (!existing) {
      db.close()
      throw new Error('Medicine not found in offline inventory.')
    }
    const updated: PharmacyMedicine = {
      ...existing,
      stockQty: existing.stockQty + delta,
      updatedAt: new Date().toISOString(),
    }
    medStore.put(updated)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'medicine',
      action: 'upsert',
      recordId: updated.id,
      status: 'pending',
      createdAt: updated.updatedAt,
    } satisfies PharmacyOutboxEvent)
    await waitTx(tx)
    db.close()
    limsStore.logActivity({
      category: 'inventory',
      actorName: actor?.fullName ?? 'Pharmacist',
      actorRole: actor?.role ?? 'pharmacist',
      action: 'Stock Restocked',
      summary: `Added +${delta} units to ${updated.name} (new stock: ${updated.stockQty}).`,
    })
    return updated
  },

  /**
   * Atomic offline-safe POS checkout: verifies stock, deducts quantities,
   * saves immutable receipt, and writes an idempotent outbox sync record
   * inside ONE IndexedDB transaction.
   */
  async commitSale(input: {
    cart: readonly { medicineId: string; qty: number }[]
    discountNgn: number
    paymentMethod: PaymentMethod
    customerName: string
    customerPhone: string
    actor: StaffUser
  }): Promise<PharmacySale> {
    if (input.cart.length === 0) throw new Error('Add at least one medicine to the cart.')
    const db = await openDb()
    const tx = db.transaction(['medicines', 'sales', 'syncOutbox'], 'readwrite')
    const medStore = tx.objectStore('medicines')

    const saleItems: PharmacySaleItem[] = []
    let subtotalNgn = 0
    const now = new Date().toISOString()

    for (const line of input.cart) {
      const med = (await txPromise(medStore.get(line.medicineId))) as PharmacyMedicine | undefined
      if (!med) throw new Error('One of the selected medicines no longer exists.')
      if (line.qty <= 0 || line.qty > med.stockQty) {
        throw new Error(`Insufficient stock for ${med.name} (only ${med.stockQty} left).`)
      }
      const lineTotal = med.sellingPriceNgn * line.qty
      subtotalNgn += lineTotal
      saleItems.push({
        medicineId: med.id,
        sku: med.sku,
        name: med.name,
        unit: med.unit,
        qty: line.qty,
        unitPriceNgn: med.sellingPriceNgn,
        lineTotalNgn: lineTotal,
      })
      medStore.put({
        ...med,
        stockQty: med.stockQty - line.qty,
        updatedAt: now,
      })
    }

    const cleanDiscount = Math.max(0, Math.min(subtotalNgn, Math.round(input.discountNgn || 0)))
    const sale: PharmacySale = {
      id: `sale-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      receiptNo: `F2C-RX-${Math.floor(1000 + Math.random() * 8999)}`,
      items: saleItems,
      subtotalNgn,
      discountNgn: cleanDiscount,
      netTotalNgn: Math.max(0, subtotalNgn - cleanDiscount),
      paymentMethod: input.paymentMethod,
      customerName: input.customerName.trim() || 'Walk-In Customer',
      customerPhone: input.customerPhone.trim(),
      dispensedBy: input.actor.fullName,
      syncStatus: 'pending',
      createdAt: now,
    }

    tx.objectStore('sales').put(sale)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'sale',
      action: 'sale_commit',
      recordId: sale.id,
      status: 'pending',
      createdAt: now,
    } satisfies PharmacyOutboxEvent)

    await waitTx(tx)
    db.close()
    limsStore.logActivity({
      category: 'pharmacy',
      actorName: input.actor.fullName,
      actorRole: input.actor.role,
      action: 'Pharmacy Sale',
      summary: `${sale.receiptNo} · ${sale.items.length} item(s) to ${sale.customerName} (${sale.paymentMethod.toUpperCase()}).`,
      amountNgn: sale.netTotalNgn,
    })
    return sale
  },

  async markAllSynced(): Promise<void> {
    const db = await openDb()
    const tx = db.transaction(['sales', 'syncOutbox'], 'readwrite')
    const saleStore = tx.objectStore('sales')
    const outStore = tx.objectStore('syncOutbox')

    const sales = (await txPromise(saleStore.getAll())) as PharmacySale[]
    for (const s of sales) {
      if (s.syncStatus !== 'synced') {
        saleStore.put({ ...s, syncStatus: 'synced' })
      }
    }

    const outbox = (await txPromise(outStore.getAll())) as PharmacyOutboxEvent[]
    for (const ev of outbox) {
      if (ev.status !== 'synced') {
        outStore.put({ ...ev, status: 'synced' })
      }
    }

    await waitTx(tx)
    db.close()
    window.dispatchEvent(new Event(PHARMACY_SYNCED_EVENT))
  },

  async exportBackupJson(): Promise<string> {
    const [medicines, sales] = await Promise.all([this.listMedicines(), this.listSales()])
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        branch: 'Fast2Care Rijiyar Zaki, Kano',
        medicines,
        sales,
      },
      null,
      2,
    )
  },
}

export function isExpiringSoon(expiryDate: string, days = 60): boolean {
  const target = Date.parse(expiryDate)
  if (!Number.isFinite(target)) return false
  const diffDays = (target - Date.now()) / (1000 * 60 * 60 * 24)
  return diffDays <= days
}
