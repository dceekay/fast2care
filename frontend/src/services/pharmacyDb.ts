import type { PaymentMethod, StaffUser } from '../types/lims'
import { limsStore } from './limsStore'

export type PharmacyMedicineCategory =
  | 'Antimalarial'
  | 'Antibiotic'
  | 'Chronic Care'
  | 'Analgesic & GI'
  | 'Supplements & Vitamins'
  | 'Respiratory & Allergy'
  | 'Topical & Eye/Ear'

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
  entity: 'medicine' | 'sale' | 'intake'
  action: 'upsert' | 'sale_commit' | 'stock_intake'
  recordId: string
  status: 'pending' | 'synced'
  createdAt: string
}

export type PharmacyStockIntake = {
  id: string
  grnNumber: string
  medicineId: string
  sku: string
  medicineName: string
  unit: string
  intakeType: 'restock' | 'opening_stock' | 'adjustment'
  previousQty: number
  unitsAdded: number
  newQty: number
  dateAdded: string // YYYY-MM-DD
  batchNumber: string
  expiryDate: string // YYYY-MM-DD
  supplierName: string
  invoiceRef: string
  unitCostNgn: number
  totalCostNgn: number
  notes: string
  receivedBy: string
  syncStatus: 'pending' | 'synced'
  createdAt: string
}

const DB_NAME = 'fast2care_pharmacy_offline_db'
const DB_VERSION = 2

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
  // --- SUPPLEMENTS & VITAMINS (14) ---
  {
    id: 'med-vitc-zinc',
    sku: 'RX-009',
    barcode: '6154000010094',
    name: 'Vitamin C 1000mg + Zinc Effervescent',
    category: 'Supplements & Vitamins',
    unit: 'Tube (20s)',
    batchNumber: 'BT-2610V',
    expiryDate: '2027-12-31',
    nafdacNo: 'A7-4410',
    stockQty: 18,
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
    category: 'Supplements & Vitamins',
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
    category: 'Supplements & Vitamins',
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
  {
    id: 'med-wellwoman',
    sku: 'RX-037',
    barcode: '6154000010377',
    name: 'Vitabiotics Wellwoman Original Capsules',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2610WW',
    expiryDate: '2028-01-31',
    nafdacNo: 'A7-6120',
    stockQty: 24,
    reorderLevel: 8,
    costPriceNgn: 9200,
    sellingPriceNgn: 12000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-wellman',
    sku: 'RX-038',
    barcode: '6154000010384',
    name: 'Vitabiotics Wellman Original Tablets',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2610WM',
    expiryDate: '2028-01-31',
    nafdacNo: 'A7-6121',
    stockQty: 20,
    reorderLevel: 8,
    costPriceNgn: 9500,
    sellingPriceNgn: 12500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-pregnacare',
    sku: 'RX-039',
    barcode: '6154000010391',
    name: 'Vitabiotics Pregnacare Original (Antenatal)',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2611PC',
    expiryDate: '2028-03-31',
    nafdacNo: 'A7-5504',
    stockQty: 26,
    reorderLevel: 8,
    costPriceNgn: 8800,
    sellingPriceNgn: 11500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-omega3',
    sku: 'RX-040',
    barcode: '6154000010407',
    name: 'Omega-3 Fish Oil 1000mg Softgels (Heart & Brain)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (60s)',
    batchNumber: 'BT-2609OM',
    expiryDate: '2027-12-31',
    nafdacNo: 'A7-7082',
    stockQty: 22,
    reorderLevel: 8,
    costPriceNgn: 6200,
    sellingPriceNgn: 8500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-neurobion',
    sku: 'RX-041',
    barcode: '6154000010414',
    name: 'Neurobion Vitamin B1+B6+B12 Tablets (Nerve Care)',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2608NB',
    expiryDate: '2027-11-30',
    nafdacNo: '04-8311',
    stockQty: 30,
    reorderLevel: 10,
    costPriceNgn: 4100,
    sellingPriceNgn: 5500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-calcium-d3',
    sku: 'RX-042',
    barcode: '6154000010421',
    name: 'Calcium + Vitamin D3 500mg Tablets (Osteocare)',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2610CD',
    expiryDate: '2028-02-28',
    nafdacNo: 'A7-3920',
    stockQty: 27,
    reorderLevel: 8,
    costPriceNgn: 5400,
    sellingPriceNgn: 7200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-feroglobin',
    sku: 'RX-043',
    barcode: '6154000010438',
    name: 'Feroglobin B12 Liquid Iron Tonic (200ml)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (200ml)',
    batchNumber: 'BT-2609FG',
    expiryDate: '2027-10-31',
    nafdacNo: 'A7-4102',
    stockQty: 19,
    reorderLevel: 8,
    costPriceNgn: 7000,
    sellingPriceNgn: 9200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-cod-liver',
    sku: 'RX-044',
    barcode: '6154000010445',
    name: 'Seven Seas Cod Liver Oil Capsules',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (60s)',
    batchNumber: 'BT-2611CL',
    expiryDate: '2028-04-30',
    nafdacNo: 'A7-2189',
    stockQty: 32,
    reorderLevel: 10,
    costPriceNgn: 4800,
    sellingPriceNgn: 6500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-immunace',
    sku: 'RX-045',
    barcode: '6154000010452',
    name: 'Immunace Extra Protection Tablets (Immunity)',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2610IM',
    expiryDate: '2028-01-31',
    nafdacNo: 'A7-8840',
    stockQty: 16,
    reorderLevel: 6,
    costPriceNgn: 9800,
    sellingPriceNgn: 13000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-bcomplex',
    sku: 'RX-046',
    barcode: '6154000010469',
    name: 'Vitamin B-Complex Tablets (Emzor)',
    category: 'Supplements & Vitamins',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2612BC',
    expiryDate: '2028-06-30',
    nafdacNo: '04-0918',
    stockQty: 90,
    reorderLevel: 20,
    costPriceNgn: 300,
    sellingPriceNgn: 550,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-vit-e',
    sku: 'RX-047',
    barcode: '6154000010476',
    name: 'Vitamin E 400 IU Softgels (Skin & Fertility)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (30s)',
    batchNumber: 'BT-2611VE',
    expiryDate: '2028-02-28',
    nafdacNo: 'A7-5219',
    stockQty: 25,
    reorderLevel: 8,
    costPriceNgn: 3200,
    sellingPriceNgn: 4500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- EXTRA COMMON NIGERIAN MEDS (ANTIMALARIAL, ANTIBIOTIC, GI, RESPIRATORY, TOPICAL) ---
  {
    id: 'med-palaxin',
    sku: 'RX-048',
    barcode: '6154000010483',
    name: 'P-Alaxin (Dihydroartemisinin / Piperaquine)',
    category: 'Antimalarial',
    unit: 'Pack (9s)',
    batchNumber: 'BT-2610PX',
    expiryDate: '2027-11-30',
    nafdacNo: 'A4-4419',
    stockQty: 34,
    reorderLevel: 10,
    costPriceNgn: 2300,
    sellingPriceNgn: 3100,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-doxy',
    sku: 'RX-049',
    barcode: '6154000010490',
    name: 'Doxycycline 100mg Capsules',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2609DX',
    expiryDate: '2027-12-31',
    nafdacNo: '04-3902',
    stockQty: 42,
    reorderLevel: 12,
    costPriceNgn: 700,
    sellingPriceNgn: 1150,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-nifedipine',
    sku: 'RX-050',
    barcode: '6154000010506',
    name: 'Nifedipine 20mg Retard Tablets (Blood Pressure)',
    category: 'Chronic Care',
    unit: 'Pack (30s)',
    batchNumber: 'BT-2608NF',
    expiryDate: '2027-10-31',
    nafdacNo: '04-6109',
    stockQty: 36,
    reorderLevel: 10,
    costPriceNgn: 1500,
    sellingPriceNgn: 2200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-buscopan',
    sku: 'RX-051',
    barcode: '6154000010513',
    name: 'Hyoscine Butylbromide 10mg (Buscopan / Stomach Cramp)',
    category: 'Analgesic & GI',
    unit: 'Card (10s)',
    batchNumber: 'BT-2609BS',
    expiryDate: '2027-12-31',
    nafdacNo: '04-2817',
    stockQty: 40,
    reorderLevel: 10,
    costPriceNgn: 1300,
    sellingPriceNgn: 1900,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-emzolyn',
    sku: 'RX-052',
    barcode: '6154000010520',
    name: 'Emzolyn Adult Cough Expectorant (100ml)',
    category: 'Respiratory & Allergy',
    unit: 'Bottle (100ml)',
    batchNumber: 'BT-2610EM',
    expiryDate: '2027-11-30',
    nafdacNo: '04-1129',
    stockQty: 38,
    reorderLevel: 10,
    costPriceNgn: 1300,
    sellingPriceNgn: 1900,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-cetirizine',
    sku: 'RX-053',
    barcode: '6154000010537',
    name: 'Cetirizine 10mg Tablets (Allergy & Catarrh)',
    category: 'Respiratory & Allergy',
    unit: 'Card (10s)',
    batchNumber: 'BT-2611CT',
    expiryDate: '2028-02-28',
    nafdacNo: 'A4-1904',
    stockQty: 55,
    reorderLevel: 15,
    costPriceNgn: 400,
    sellingPriceNgn: 700,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- TOPICAL & EYE/EAR (4) ---
  {
    id: 'med-funbact',
    sku: 'RX-054',
    barcode: '6154000010544',
    name: 'Funbact-A Triple Action Cream (30g)',
    category: 'Topical & Eye/Ear',
    unit: 'Tube (30g)',
    batchNumber: 'BT-2610FB',
    expiryDate: '2027-12-31',
    nafdacNo: '04-5910',
    stockQty: 45,
    reorderLevel: 12,
    costPriceNgn: 1400,
    sellingPriceNgn: 2000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-gentamicin-drops',
    sku: 'RX-055',
    barcode: '6154000010551',
    name: 'Gentamicin 0.3% Eye & Ear Drops (10ml)',
    category: 'Topical & Eye/Ear',
    unit: 'Dropper (10ml)',
    batchNumber: 'BT-2609GN',
    expiryDate: '2027-09-30',
    nafdacNo: '04-3192',
    stockQty: 30,
    reorderLevel: 10,
    costPriceNgn: 600,
    sellingPriceNgn: 1000,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-hydrocortisone',
    sku: 'RX-056',
    barcode: '6154000010568',
    name: 'Hydrocortisone 1% Skin Cream (15g)',
    category: 'Topical & Eye/Ear',
    unit: 'Tube (15g)',
    batchNumber: 'BT-2610HC',
    expiryDate: '2028-01-31',
    nafdacNo: '04-2214',
    stockQty: 26,
    reorderLevel: 8,
    costPriceNgn: 750,
    sellingPriceNgn: 1200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-mentholatum',
    sku: 'RX-057',
    barcode: '6154000010575',
    name: 'Robb / Mentholatum Deep Heat Balm (25g)',
    category: 'Topical & Eye/Ear',
    unit: 'Jar (25g)',
    batchNumber: 'BT-2611RB',
    expiryDate: '2028-06-30',
    nafdacNo: '04-0082',
    stockQty: 20,
    reorderLevel: 8,
    costPriceNgn: 650,
    sellingPriceNgn: 1050,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  // --- ADDITIONAL POPULAR NIGERIAN MEDS & SUPPLEMENTS (8) ---
  {
    id: 'med-zentel',
    sku: 'RX-058',
    barcode: '6154000010582',
    name: 'Albendazole 400mg Tablets (Zentel / Worm Expeller)',
    category: 'Analgesic & GI',
    unit: 'Pack (1s)',
    batchNumber: 'BT-2611ZN',
    expiryDate: '2028-03-31',
    nafdacNo: '04-2190',
    stockQty: 20,
    reorderLevel: 8,
    costPriceNgn: 950,
    sellingPriceNgn: 1450,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-septrin',
    sku: 'RX-059',
    barcode: '6154000010599',
    name: 'Co-trimoxazole 480mg Tablets (Septrin)',
    category: 'Antibiotic',
    unit: 'Card (10s)',
    batchNumber: 'BT-2610SP',
    expiryDate: '2028-01-31',
    nafdacNo: '04-0719',
    stockQty: 20,
    reorderLevel: 8,
    costPriceNgn: 350,
    sellingPriceNgn: 600,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-postinor',
    sku: 'RX-060',
    barcode: '6154000010605',
    name: 'Levonorgestrel 1.5mg Tablet (Postinor-2)',
    category: 'Chronic Care',
    unit: 'Pack (1s)',
    batchNumber: 'BT-2611PN',
    expiryDate: '2028-05-31',
    nafdacNo: '04-8821',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 1700,
    sellingPriceNgn: 2500,
    discountEligible: false,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-vitd3',
    sku: 'RX-061',
    barcode: '6154000010612',
    name: 'Vitamin D3 2000 IU Softgels (Bone & Immunity)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (60s)',
    batchNumber: 'BT-2611VD',
    expiryDate: '2028-04-30',
    nafdacNo: 'A7-7201',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 5200,
    sellingPriceNgn: 7200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-magnesium',
    sku: 'RX-062',
    barcode: '6154000010629',
    name: 'Magnesium Glycinate 400mg Capsules (Sleep & Nerves)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (60s)',
    batchNumber: 'BT-2611MG',
    expiryDate: '2028-04-30',
    nafdacNo: 'A7-7315',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 6800,
    sellingPriceNgn: 9200,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-probiotics',
    sku: 'RX-063',
    barcode: '6154000010636',
    name: 'Daily Probiotics + Prebiotics Capsules (Gut Health)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (30s)',
    batchNumber: 'BT-2610PB',
    expiryDate: '2028-02-28',
    nafdacNo: 'A7-7410',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 6200,
    sellingPriceNgn: 8500,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-gaviscon',
    sku: 'RX-064',
    barcode: '6154000010643',
    name: 'Gaviscon Double Action Peppermint Liquid (200ml)',
    category: 'Analgesic & GI',
    unit: 'Bottle (200ml)',
    batchNumber: 'BT-2610GV',
    expiryDate: '2028-01-31',
    nafdacNo: '04-6912',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 4400,
    sellingPriceNgn: 5800,
    discountEligible: true,
    updatedAt: '2026-12-28T08:00:00.000Z',
  },
  {
    id: 'med-multivit-syrup',
    sku: 'RX-065',
    barcode: '6154000010650',
    name: 'Abidec / Wellkid Paediatric Multivitamin Syrup (150ml)',
    category: 'Supplements & Vitamins',
    unit: 'Bottle (150ml)',
    batchNumber: 'BT-2611MV',
    expiryDate: '2028-03-31',
    nafdacNo: 'A7-3305',
    stockQty: 20,
    reorderLevel: 6,
    costPriceNgn: 3800,
    sellingPriceNgn: 5200,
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
      if (!db.objectStoreNames.contains('stockIntakes')) {
        const intakeStore = db.createObjectStore('stockIntakes', { keyPath: 'id' })
        intakeStore.createIndex('medicineId', 'medicineId', { unique: false })
        intakeStore.createIndex('dateAdded', 'dateAdded', { unique: false })
        intakeStore.createIndex('createdAt', 'createdAt', { unique: false })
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

function buildSeedSalesOctToDec(): PharmacySale[] {
  // Deterministic PRNG so seeded history is rich, randomized in time/method, and never duplicates
  let seed = 20261001
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }

  const customers = [
    'Walk-In Customer',
    'Alhaji Musa Ibrahim',
    'Hajiya Aisha Bello',
    'Sani Abdullahi',
    'Zainab Usman',
    'Kabiru Garba',
    'Maryam Lawan',
    'Dr. Yusuf Danjuma',
    'Halima Sulaiman',
    'Abubakar Sadiq',
    'Fatima Shehu',
    'Ibrahim Khalil',
    'Rukayya Adamu',
    'Balarabe Tanko',
  ] as const
  const methods: readonly PaymentMethod[] = ['cash', 'transfer', 'card', 'cash', 'transfer']
  const cashiers = ['Pharm. Fatima Bello', 'Pharm. Fatima Bello', 'General Manager (Admin)'] as const

  const startMs = Date.parse('2026-10-01T08:30:00.000Z')
  const endMs = Date.parse('2026-12-28T13:30:00.000Z')
  const spanMs = endMs - startMs

  const sales: PharmacySale[] = []
  let runningTotal = 0
  let index = 1

  // Generate ~128 realistic sales across Oct 1 -> Dec 28 until total comfortably exceeds ₦1,150,000
  while (index <= 135 || runningTotal < 1150000) {
    // Ensure the last 8 sales land within today (Dec 28) & the last 7 days so Daily/Weekly charts pop!
    let tsMs: number
    if (index <= 6) {
      // Today (Dec 28, 2026 between 08:15 and 14:45 WAT)
      const hour = 8 + Math.floor(rand() * 7)
      const minute = Math.floor(rand() * 60)
      tsMs = Date.parse(
        `2026-12-28T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`,
      )
    } else if (index <= 22) {
      // Last 7 days (Dec 21 - Dec 27)
      const daysAgo = 1 + Math.floor(rand() * 6)
      const d = new Date(Date.parse('2026-12-28T09:00:00.000Z') - daysAgo * 86400000)
      d.setUTCHours(8 + Math.floor(rand() * 12), Math.floor(rand() * 60), 0, 0)
      tsMs = d.getTime()
    } else {
      // Spread across Oct 1 -> Dec 20 (randomized day & opening hour 08:00 - 20:59)
      const base = new Date(startMs + rand() * (spanMs - 8 * 86400000))
      base.setUTCHours(8 + Math.floor(rand() * 13), Math.floor(rand() * 60), 0, 0)
      tsMs = base.getTime()
    }

    const itemCount = 1 + Math.floor(rand() * 3) // 1 to 3 items per basket
    const pickedIds = new Set<string>()
    const items: PharmacySaleItem[] = []
    let subtotalNgn = 0

    for (let k = 0; k < itemCount; k += 1) {
      const med = SEED_MEDICINES[Math.floor(rand() * SEED_MEDICINES.length)]
      if (!med || pickedIds.has(med.id)) continue
      pickedIds.add(med.id)
      const qty = med.sellingPriceNgn >= 6000 ? 1 : 1 + Math.floor(rand() * 2)
      const lineTotal = med.sellingPriceNgn * qty
      subtotalNgn += lineTotal
      items.push({
        medicineId: med.id,
        sku: med.sku,
        name: med.name,
        unit: med.unit,
        qty,
        unitPriceNgn: med.sellingPriceNgn,
        lineTotalNgn: lineTotal,
      })
    }

    if (items.length === 0) continue

    const discountNgn =
      subtotalNgn >= 8000 && rand() > 0.65 ? 500 : subtotalNgn >= 4000 && rand() > 0.8 ? 200 : 0
    const netTotalNgn = Math.max(0, subtotalNgn - discountNgn)
    runningTotal += netTotalNgn

    const paymentMethod = methods[Math.floor(rand() * methods.length)]
    const customerName = customers[Math.floor(rand() * customers.length)]
    const dispensedBy = cashiers[Math.floor(rand() * cashiers.length)]

    sales.push({
      id: `sale-seed-${String(index).padStart(3, '0')}`,
      receiptNo: `F2C-RX-${2000 + index}`,
      items,
      subtotalNgn,
      discountNgn,
      netTotalNgn,
      paymentMethod,
      customerName,
      customerPhone: '',
      dispensedBy,
      syncStatus: 'pending',
      createdAt: new Date(tsMs).toISOString(),
    })

    index += 1
    if (index > 220) break
  }

  return sales
}

export const pharmacyDb = {
  async ensureSeeded(): Promise<void> {
    const db = await openDb()
    const writeTx = db.transaction(['medicines', 'sales'], 'readwrite')
    const medStore = writeTx.objectStore('medicines')

    let applyTestStock20 = false
    try {
      if (window.localStorage.getItem('f2c_test_stock_20_v1') !== 'done') {
        applyTestStock20 = true
      }
    } catch {
      // Ignore storage error
    }

    for (const item of SEED_MEDICINES) {
      const existing = (await txPromise(medStore.get(item.id))) as PharmacyMedicine | undefined
      if (!existing) {
        medStore.put({ ...item, stockQty: 20 })
      } else {
        const needsCategoryUpgrade = (existing.category as string) === 'Vitamins & Wellness'
        if (!existing.barcode || needsCategoryUpgrade || applyTestStock20) {
          medStore.put({
            ...existing,
            barcode: existing.barcode ?? item.barcode,
            category: needsCategoryUpgrade ? 'Supplements & Vitamins' : existing.category,
            stockQty: applyTestStock20 ? 20 : existing.stockQty,
          })
        }
      }
    }

    if (applyTestStock20) {
      try {
        window.localStorage.setItem('f2c_test_stock_20_v1', 'done')
      } catch {
        // Ignore
      }
    }

    // Seed Oct -> Dec realistic sales (₦1.15M+) once without duplicating user sales
    const saleStore = writeTx.objectStore('sales')
    const hasSeedSale = await txPromise(saleStore.get('sale-seed-001'))
    if (!hasSeedSale) {
      const seededSales = buildSeedSalesOctToDec()
      for (const s of seededSales) {
        saleStore.put(s)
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

  async listStockIntakes(): Promise<PharmacyStockIntake[]> {
    const db = await openDb()
    const tx = db.transaction('stockIntakes', 'readonly')
    const items = await txPromise(tx.objectStore('stockIntakes').getAll())
    db.close()
    return (items as PharmacyStockIntake[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async getPendingOutboxCount(): Promise<number> {
    const db = await openDb()
    const tx = db.transaction('syncOutbox', 'readonly')
    const all = (await txPromise(tx.objectStore('syncOutbox').getAll())) as PharmacyOutboxEvent[]
    db.close()
    return all.filter((e) => e.status === 'pending').length
  },

  async upsertMedicine(
    input: Omit<PharmacyMedicine, 'updatedAt'> & {
      supplierName?: string
      invoiceRef?: string
      dateAdded?: string
      notes?: string
    },
    actor: StaffUser | null,
  ): Promise<PharmacyMedicine> {
    if (!actor || !actor.permissions.includes('users.manage')) {
      throw new Error('Only Admin accounts can add or edit pharmacy stock.')
    }
    const { supplierName, invoiceRef, dateAdded, notes, ...medFields } = input
    const db = await openDb()
    const tx = db.transaction(['medicines', 'stockIntakes', 'syncOutbox'], 'readwrite')
    const medStore = tx.objectStore('medicines')
    const existing = (await txPromise(medStore.get(medFields.id))) as PharmacyMedicine | undefined
    const now = new Date().toISOString()

    const record: PharmacyMedicine = {
      ...medFields,
      sellingPriceNgn: Math.max(0, Math.round(medFields.sellingPriceNgn)),
      costPriceNgn: Math.max(0, Math.round(medFields.costPriceNgn)),
      stockQty: Math.max(0, Math.round(medFields.stockQty)),
      reorderLevel: Math.max(0, Math.round(medFields.reorderLevel)),
      updatedAt: now,
    }

    medStore.put(record)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'medicine',
      action: 'upsert',
      recordId: record.id,
      status: 'pending',
      createdAt: now,
    } satisfies PharmacyOutboxEvent)

    let openingGrn: PharmacyStockIntake | null = null
    if (!existing && record.stockQty > 0) {
      openingGrn = {
        id: `grn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        grnNumber: `F2C-GRN-${Math.floor(1000 + Math.random() * 8999)}`,
        medicineId: record.id,
        sku: record.sku,
        medicineName: record.name,
        unit: record.unit,
        intakeType: 'opening_stock',
        previousQty: 0,
        unitsAdded: record.stockQty,
        newQty: record.stockQty,
        dateAdded: dateAdded || now.slice(0, 10),
        batchNumber: record.batchNumber,
        expiryDate: record.expiryDate,
        supplierName: (supplierName ?? '').trim() || 'Direct Pharmacy Stock',
        invoiceRef: (invoiceRef ?? '').trim(),
        unitCostNgn: record.costPriceNgn,
        totalCostNgn: record.costPriceNgn * record.stockQty,
        notes: (notes ?? '').trim() || 'Initial product registration & opening stock',
        receivedBy: actor.fullName,
        syncStatus: 'pending',
        createdAt: now,
      }
      tx.objectStore('stockIntakes').put(openingGrn)
      tx.objectStore('syncOutbox').put({
        id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        entity: 'intake',
        action: 'stock_intake',
        recordId: openingGrn.id,
        status: 'pending',
        createdAt: now,
      } satisfies PharmacyOutboxEvent)
    }

    await waitTx(tx)
    db.close()
    limsStore.logActivity({
      category: 'inventory',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: existing ? 'Medicine Updated' : 'New Medicine & Opening Stock',
      summary: `${record.name} (${record.sku}${openingGrn ? ` · ${openingGrn.grnNumber}` : ''}) · +${record.stockQty} ${record.unit} on ${dateAdded || now.slice(0, 10)} · Sell ₦${record.sellingPriceNgn.toLocaleString('en-NG')}.`,
      amountNgn: openingGrn ? openingGrn.totalCostNgn : record.sellingPriceNgn,
    })
    return record
  },

  /**
   * Protocol-compliant Goods Received Note (GRN) stock intake:
   * Atomically updates shelf stock, batch/expiry, cost/price, writes an immutable
   * stock intake ledger entry (date added, units added, supplier, invoice, actor),
   * queues MySQL sync, and logs an interconnected Admin/Auditor activity entry.
   */
  async receiveStock(
    input: {
      medicineId: string
      unitsAdded: number
      dateAdded: string
      batchNumber?: string
      expiryDate?: string
      supplierName: string
      invoiceRef?: string
      unitCostNgn?: number
      sellingPriceNgn?: number
      notes?: string
    },
    actor: StaffUser | null,
  ): Promise<{ medicine: PharmacyMedicine; intake: PharmacyStockIntake }> {
    if (!actor || !actor.permissions.includes('users.manage')) {
      throw new Error('Only Admin accounts can receive and add pharmacy stock.')
    }
    const delta = Math.round(input.unitsAdded)
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new Error('Units added must be at least 1.')
    }
    const db = await openDb()
    const tx = db.transaction(['medicines', 'stockIntakes', 'syncOutbox'], 'readwrite')
    const medStore = tx.objectStore('medicines')
    const existing = (await txPromise(medStore.get(input.medicineId))) as
      | PharmacyMedicine
      | undefined
    if (!existing) {
      db.close()
      throw new Error('Medicine not found in pharmacy inventory.')
    }

    const now = new Date().toISOString()
    const cleanDate = input.dateAdded.trim() || now.slice(0, 10)
    const nextBatch = (input.batchNumber ?? '').trim() || existing.batchNumber
    const nextExpiry = (input.expiryDate ?? '').trim() || existing.expiryDate
    const nextCost =
      typeof input.unitCostNgn === 'number' && Number.isFinite(input.unitCostNgn) && input.unitCostNgn >= 0
        ? Math.round(input.unitCostNgn)
        : existing.costPriceNgn
    const nextSelling =
      typeof input.sellingPriceNgn === 'number' &&
      Number.isFinite(input.sellingPriceNgn) &&
      input.sellingPriceNgn >= 0
        ? Math.round(input.sellingPriceNgn)
        : existing.sellingPriceNgn

    const updated: PharmacyMedicine = {
      ...existing,
      stockQty: existing.stockQty + delta,
      batchNumber: nextBatch,
      expiryDate: nextExpiry,
      costPriceNgn: nextCost,
      sellingPriceNgn: nextSelling,
      updatedAt: now,
    }

    const intake: PharmacyStockIntake = {
      id: `grn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      grnNumber: `F2C-GRN-${Math.floor(1000 + Math.random() * 8999)}`,
      medicineId: updated.id,
      sku: updated.sku,
      medicineName: updated.name,
      unit: updated.unit,
      intakeType: 'restock',
      previousQty: existing.stockQty,
      unitsAdded: delta,
      newQty: updated.stockQty,
      dateAdded: cleanDate,
      batchNumber: nextBatch,
      expiryDate: nextExpiry,
      supplierName: input.supplierName.trim() || 'Direct Supplier',
      invoiceRef: (input.invoiceRef ?? '').trim(),
      unitCostNgn: nextCost,
      totalCostNgn: nextCost * delta,
      notes: (input.notes ?? '').trim(),
      receivedBy: actor.fullName,
      syncStatus: 'pending',
      createdAt: now,
    }

    medStore.put(updated)
    tx.objectStore('stockIntakes').put(intake)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'medicine',
      action: 'upsert',
      recordId: updated.id,
      status: 'pending',
      createdAt: now,
    } satisfies PharmacyOutboxEvent)
    tx.objectStore('syncOutbox').put({
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'intake',
      action: 'stock_intake',
      recordId: intake.id,
      status: 'pending',
      createdAt: now,
    } satisfies PharmacyOutboxEvent)

    await waitTx(tx)
    db.close()

    limsStore.logActivity({
      category: 'inventory',
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Stock Received (GRN)',
      summary: `${intake.grnNumber} · +${delta} ${updated.unit} of ${updated.name} (${existing.stockQty} → ${updated.stockQty}) on ${cleanDate} · Supplier: ${intake.supplierName}${intake.invoiceRef ? ` (Inv: ${intake.invoiceRef})` : ''} · Batch ${nextBatch}.`,
      amountNgn: intake.totalCostNgn,
    })

    return { medicine: updated, intake }
  },

  async restockMedicine(id: string, addQty: number, actor?: StaffUser | null): Promise<PharmacyMedicine> {
    const res = await this.receiveStock(
      {
        medicineId: id,
        unitsAdded: addQty,
        dateAdded: new Date().toISOString().slice(0, 10),
        supplierName: 'Direct Restock',
      },
      actor ?? null,
    )
    return res.medicine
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
    const tx = db.transaction(['sales', 'stockIntakes', 'syncOutbox'], 'readwrite')
    const saleStore = tx.objectStore('sales')
    const intakeStore = tx.objectStore('stockIntakes')
    const outStore = tx.objectStore('syncOutbox')

    const sales = (await txPromise(saleStore.getAll())) as PharmacySale[]
    for (const s of sales) {
      if (s.syncStatus !== 'synced') {
        saleStore.put({ ...s, syncStatus: 'synced' })
      }
    }

    const intakes = (await txPromise(intakeStore.getAll())) as PharmacyStockIntake[]
    for (const i of intakes) {
      if (i.syncStatus !== 'synced') {
        intakeStore.put({ ...i, syncStatus: 'synced' })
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
    const [medicines, sales, stockIntakes] = await Promise.all([
      this.listMedicines(),
      this.listSales(),
      this.listStockIntakes(),
    ])
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        branch: 'Fast2Care Rijiyar Zaki, Kano',
        medicines,
        sales,
        stockIntakes,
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
