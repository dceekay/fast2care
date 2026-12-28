import { LAB_TESTS, type LabTest } from './labTests'
import type { LabTemplate, LabTemplateField, TemplateFormType } from '../types/lims'

type TemplateSpec = {
  formType: TemplateFormType
  specimen: string
  reportTitle: string
  notes: string
  fields: LabTemplateField[]
}

const MCS_FIELDS = (specimenDefault: string): LabTemplateField[] => [
  {
    key: 'specimen_type',
    label: 'Specimen Submitted',
    type: 'text',
    placeholder: specimenDefault,
    required: true,
  },
  {
    key: 'microscopy',
    label: 'Direct Microscopy Findings',
    type: 'textarea',
    referenceRange: 'No pathogens / pus cells 0–5/HPF',
    required: true,
  },
  {
    key: 'culture_growth',
    label: 'Culture Growth / Organism Isolated',
    type: 'text',
    referenceRange: 'No significant growth after 48 hrs',
    required: true,
  },
  {
    key: 'sensitive_drugs',
    label: 'Sensitive Antibiotics (S)',
    type: 'textarea',
    referenceRange: 'Targeted therapy',
  },
  {
    key: 'resistant_drugs',
    label: 'Resistant Antibiotics (R)',
    type: 'textarea',
    referenceRange: 'Avoid',
  },
]

const RAPID_SEROLOGY_FIELDS = (label: string, key: string): LabTemplateField[] => [
  {
    key,
    label,
    type: 'select',
    options: ['Non-Reactive (Negative)', 'Reactive (Positive)', 'Indeterminate (Repeat)'],
    referenceRange: 'Non-Reactive',
    required: true,
  },
  {
    key: 'method',
    label: 'Assay Method',
    type: 'select',
    options: ['Rapid Immunochromatography', 'ELISA / CLIA', 'Latex Agglutination'],
    referenceRange: 'Validated Kit',
  },
]

const SINGLE_NUMERIC = (
  key: string,
  label: string,
  unit: string,
  referenceRange: string,
): LabTemplateField[] => [
  { key, label, type: 'number', unit, referenceRange, required: true },
  { key: 'comment', label: 'Clinical / Bench Remark', type: 'textarea', placeholder: 'Optional note...' },
]

const SPECS_BY_ID: Record<string, TemplateSpec> = {
  fbc: {
    formType: 'numeric_table',
    specimen: 'Whole Blood (EDTA)',
    reportTitle: 'HAEMATOLOGY — FULL BLOOD COUNT REPORT',
    notes: 'Well-mixed EDTA specimen analyzed on 5-part automated haematology analyzer.',
    fields: [
      { key: 'hb', label: 'Haemoglobin (Hb)', type: 'number', unit: 'g/dL', referenceRange: '12.0 - 17.5', required: true },
      { key: 'pcv', label: 'Packed Cell Volume (PCV)', type: 'number', unit: '%', referenceRange: '36.0 - 52.0', required: true },
      { key: 'wbc', label: 'Total White Blood Cell (WBC)', type: 'number', unit: '10^9/L', referenceRange: '4.0 - 11.0', required: true },
      { key: 'rbc', label: 'Red Blood Cell Count (RBC)', type: 'number', unit: 'x10^12/L', referenceRange: '4.0 - 5.9' },
      { key: 'platelets', label: 'Platelet Count (PLT)', type: 'number', unit: '10^9/L', referenceRange: '150 - 450', required: true },
      { key: 'neutrophils', label: 'Neutrophils', type: 'number', unit: '%', referenceRange: '40 - 75' },
      { key: 'lymphocytes', label: 'Lymphocytes', type: 'number', unit: '%', referenceRange: '20 - 45' },
      { key: 'monocytes', label: 'Monocytes', type: 'number', unit: '%', referenceRange: '2 - 10' },
      { key: 'eosinophils', label: 'Eosinophils', type: 'number', unit: '%', referenceRange: '1 - 6' },
      { key: 'film_comment', label: 'Blood Film Morphology', type: 'textarea', referenceRange: 'Normocytic, normochromic RBCs' },
    ],
  },
  pbf: {
    formType: 'narrative_report',
    specimen: 'Whole Blood Smear (EDTA)',
    reportTitle: 'HAEMATOLOGY — PERIPHERAL BLOOD FILM REPORT',
    notes: 'Leishman-stained peripheral smear examined under oil immersion microscopy.',
    fields: [
      { key: 'rbc_morph', label: 'Red Blood Cell Morphology', type: 'textarea', referenceRange: 'Normocytic, normochromic', required: true },
      { key: 'wbc_morph', label: 'White Blood Cell Morphology', type: 'textarea', referenceRange: 'Normal distribution & maturation', required: true },
      { key: 'plt_morph', label: 'Platelet Distribution', type: 'text', referenceRange: 'Adequate on film, no clumps', required: true },
      { key: 'impression', label: 'Haematology Impression', type: 'textarea' },
    ],
  },
  esr: {
    formType: 'numeric_table',
    specimen: 'Citrated / EDTA Whole Blood',
    reportTitle: 'HAEMATOLOGY — ESR REPORT',
    notes: 'Westergren method measured over 1 hour at room temperature.',
    fields: SINGLE_NUMERIC('esr_val', 'Erythrocyte Sedimentation Rate (ESR)', 'mm/hr', '0 - 20'),
  },
  'blood-group': {
    formType: 'categorical_panel',
    specimen: 'Whole Blood (EDTA)',
    reportTitle: 'HAEMATOLOGY — ABO & RHESUS BLOOD GROUP REPORT',
    notes: 'Forward grouping performed with verified monoclonal anti-A, anti-B, and anti-D sera.',
    fields: [
      { key: 'abo_group', label: 'ABO Blood Group', type: 'select', options: ['Group O', 'Group A', 'Group B', 'Group AB'], referenceRange: 'Standard ABO', required: true },
      { key: 'rhesus_factor', label: 'Rhesus (D) Factor', type: 'select', options: ['Positive (+)', 'Negative (-)'], referenceRange: 'RhD Typed', required: true },
    ],
  },
  'hb-genotype': {
    formType: 'categorical_panel',
    specimen: 'Whole Blood (EDTA)',
    reportTitle: 'HAEMATOLOGY — HAEMOGLOBIN GENOTYPE REPORT',
    notes: 'Cellulose acetate haemoglobin electrophoresis at alkaline pH 8.6 with known AA/AS/SS controls.',
    fields: [
      { key: 'genotype', label: 'Haemoglobin Genotype', type: 'select', options: ['AA', 'AS', 'SS', 'AC', 'SC', 'CC'], referenceRange: 'AA (Normal Adult)', required: true },
      { key: 'control_check', label: 'Control Band Verification', type: 'select', options: ['Controls Passed (AA/AS/SS)', 'Repeat Verified'], referenceRange: 'Passed' },
    ],
  },
  'clotting-profile': {
    formType: 'numeric_table',
    specimen: 'Sodium Citrate Plasma (Blue Top)',
    reportTitle: 'HAEMATOLOGY — COAGULATION / CLOTTING PROFILE',
    notes: 'Strict 9:1 blood-to-citrate ratio analyzed within 2 hours of collection.',
    fields: [
      { key: 'pt', label: 'Prothrombin Time (PT)', type: 'number', unit: 'secs', referenceRange: '11.0 - 14.5', required: true },
      { key: 'inr', label: 'INR', type: 'number', unit: 'ratio', referenceRange: '0.8 - 1.2', required: true },
      { key: 'pttk', label: 'APTT / PTTK', type: 'number', unit: 'secs', referenceRange: '25.0 - 38.0', required: true },
    ],
  },
  pcv: {
    formType: 'numeric_table',
    specimen: 'Capillary / EDTA Blood',
    reportTitle: 'HAEMATOLOGY — PACKED CELL VOLUME (PCV)',
    notes: 'Micro-haematocrit centrifugation at 12,000 rpm for 5 minutes.',
    fields: SINGLE_NUMERIC('pcv_val', 'Packed Cell Volume (PCV)', '%', '36 - 52'),
  },
  fbs: {
    formType: 'numeric_table',
    specimen: 'Fluoride Oxalate Plasma (Fasting 8–10 hrs)',
    reportTitle: 'CHEMICAL PATHOLOGY — FASTING BLOOD SUGAR',
    notes: '8–10 hour overnight fasting specimen.',
    fields: SINGLE_NUMERIC('fbs_val', 'Fasting Blood Sugar (FBS)', 'mg/dL', '70 - 99'),
  },
  rbs: {
    formType: 'numeric_table',
    specimen: 'Fluoride Oxalate Plasma / Capillary',
    reportTitle: 'CHEMICAL PATHOLOGY — RANDOM BLOOD SUGAR',
    notes: 'Random blood glucose estimation.',
    fields: SINGLE_NUMERIC('rbs_val', 'Random Blood Sugar (RBS)', 'mg/dL', '70 - 140'),
  },
  '2hrs-pp': {
    formType: 'numeric_table',
    specimen: 'Fluoride Oxalate Plasma (2 hrs Post-Meal)',
    reportTitle: 'CHEMICAL PATHOLOGY — 2-HOUR POSTPRANDIAL GLUCOSE',
    notes: 'Collected strictly 2 hours after a standard meal.',
    fields: SINGLE_NUMERIC('pp_val', '2-Hour Postprandial Blood Sugar', 'mg/dL', '70 - 140'),
  },
  ogtt: {
    formType: 'numeric_table',
    specimen: 'Timed Fluoride Oxalate Plasma',
    reportTitle: 'CHEMICAL PATHOLOGY — ORAL GLUCOSE TOLERANCE TEST (OGTT)',
    notes: '75g anhydrous glucose load following 8–10 hour fast.',
    fields: [
      { key: 'ogtt_0h', label: 'Fasting (0 Hour)', type: 'number', unit: 'mg/dL', referenceRange: '70 - 99', required: true },
      { key: 'ogtt_1h', label: '1-Hour Post-Load', type: 'number', unit: 'mg/dL', referenceRange: '< 180', required: true },
      { key: 'ogtt_2h', label: '2-Hour Post-Load', type: 'number', unit: 'mg/dL', referenceRange: '< 140', required: true },
    ],
  },
  hba1c: {
    formType: 'mixed_report',
    specimen: 'Whole Blood (EDTA)',
    reportTitle: 'CHEMICAL PATHOLOGY — GLYCATED HAEMOGLOBIN (HbA1c)',
    notes: 'Reflects average blood glucose over the preceding 8–12 weeks.',
    fields: [
      { key: 'hba1c', label: 'HbA1c Level', type: 'number', unit: '%', referenceRange: '4.0 - 5.6', required: true },
      { key: 'control_status', label: 'Glycaemic Status', type: 'select', options: ['Normal', 'Prediabetes (5.7–6.4%)', 'Diabetic - Well Controlled', 'Diabetic - Poorly Controlled'], referenceRange: 'Normal' },
    ],
  },
  eucr: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — RENAL FUNCTION & ELECTROLYTES (E/U/Cr)',
    notes: 'Serum separated promptly to prevent false potassium elevation.',
    fields: [
      { key: 'sodium', label: 'Sodium (Na+)', type: 'number', unit: 'mmol/L', referenceRange: '135 - 145', required: true },
      { key: 'potassium', label: 'Potassium (K+)', type: 'number', unit: 'mmol/L', referenceRange: '3.5 - 5.1', required: true },
      { key: 'chloride', label: 'Chloride (Cl-)', type: 'number', unit: 'mmol/L', referenceRange: '98 - 107', required: true },
      { key: 'bicarbonate', label: 'Bicarbonate (HCO3-)', type: 'number', unit: 'mmol/L', referenceRange: '22 - 29', required: true },
      { key: 'urea', label: 'Blood Urea', type: 'number', unit: 'mg/dL', referenceRange: '15 - 45', required: true },
      { key: 'creatinine', label: 'Serum Creatinine', type: 'number', unit: 'mg/dL', referenceRange: '0.6 - 1.3', required: true },
      { key: 'egfr', label: 'Estimated GFR (eGFR)', type: 'number', unit: 'mL/min/1.73m²', referenceRange: '> 90' },
    ],
  },
  'serum-calcium': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — SERUM CALCIUM',
    notes: 'Non-haemolyzed serum specimen.',
    fields: SINGLE_NUMERIC('calcium', 'Total Serum Calcium', 'mg/dL', '8.5 - 10.5'),
  },
  'serum-phosphate': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — SERUM PHOSPHATE',
    notes: 'Separated promptly from red cells.',
    fields: SINGLE_NUMERIC('phosphate', 'Inorganic Phosphate', 'mg/dL', '2.5 - 4.5'),
  },
  'uric-acid': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — SERUM URIC ACID',
    notes: 'Enzymatic uricase method.',
    fields: SINGLE_NUMERIC('uric_acid', 'Serum Uric Acid', 'mg/dL', '3.4 - 7.0'),
  },
  lft: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — LIVER FUNCTION TEST (LFT)',
    notes: 'Non-haemolyzed serum protected from direct light prior to bilirubin measurement.',
    fields: [
      { key: 'total_bilirubin', label: 'Total Bilirubin', type: 'number', unit: 'mg/dL', referenceRange: '0.2 - 1.2', required: true },
      { key: 'direct_bilirubin', label: 'Direct Bilirubin', type: 'number', unit: 'mg/dL', referenceRange: '0.0 - 0.3', required: true },
      { key: 'alt_sgpt', label: 'ALT (SGPT)', type: 'number', unit: 'IU/L', referenceRange: '7 - 56', required: true },
      { key: 'ast_sgot', label: 'AST (SGOT)', type: 'number', unit: 'IU/L', referenceRange: '10 - 40', required: true },
      { key: 'alp', label: 'Alkaline Phosphatase (ALP)', type: 'number', unit: 'IU/L', referenceRange: '44 - 147', required: true },
      { key: 'total_protein', label: 'Total Protein', type: 'number', unit: 'g/dL', referenceRange: '6.0 - 8.3', required: true },
      { key: 'albumin', label: 'Serum Albumin', type: 'number', unit: 'g/dL', referenceRange: '3.5 - 5.5', required: true },
    ],
  },
  'serum-protein': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — TOTAL SERUM PROTEIN',
    notes: 'Biuret colorimetric assay.',
    fields: SINGLE_NUMERIC('total_protein', 'Total Serum Protein', 'g/dL', '6.0 - 8.3'),
  },
  'serum-albumin': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — SERUM ALBUMIN',
    notes: 'Bromocresol green (BCG) assay.',
    fields: SINGLE_NUMERIC('albumin', 'Serum Albumin', 'g/dL', '3.5 - 5.5'),
  },
  alp: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — ALKALINE PHOSPHATASE (ALP)',
    notes: 'Kinetic spectrophotometric assay.',
    fields: SINGLE_NUMERIC('alp', 'Alkaline Phosphatase (ALP)', 'IU/L', '44 - 147'),
  },
  'acid-phosphatase': {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'CHEMICAL PATHOLOGY — ACID PHOSPHATASE',
    notes: 'Analyzed promptly on separated serum.',
    fields: SINGLE_NUMERIC('acp', 'Acid Phosphatase', 'IU/L', '0.0 - 6.5'),
  },
  'lipid-profile': {
    formType: 'numeric_table',
    specimen: 'Fasting Serum (8–12 hrs)',
    reportTitle: 'CHEMICAL PATHOLOGY — FULL LIPID PROFILE',
    notes: 'Overnight 8–12 hour fasting specimen recommended.',
    fields: [
      { key: 'total_cholesterol', label: 'Total Cholesterol', type: 'number', unit: 'mg/dL', referenceRange: '0 - 200', required: true },
      { key: 'triglycerides', label: 'Triglycerides', type: 'number', unit: 'mg/dL', referenceRange: '0 - 150', required: true },
      { key: 'hdl', label: 'HDL Cholesterol', type: 'number', unit: 'mg/dL', referenceRange: '40 - 90', required: true },
      { key: 'ldl', label: 'LDL Cholesterol', type: 'number', unit: 'mg/dL', referenceRange: '0 - 100', required: true },
      { key: 'risk_category', label: 'Cardiovascular Risk', type: 'select', options: ['Low Risk', 'Moderate Risk', 'High Risk'], referenceRange: 'Low Risk' },
    ],
  },
  'csf-chemistry': {
    formType: 'numeric_table',
    specimen: 'Cerebrospinal Fluid (CSF)',
    reportTitle: 'CHEMICAL PATHOLOGY — CSF CHEMISTRY REPORT',
    notes: 'Physician-collected sterile CSF analyzed immediately upon arrival.',
    fields: [
      { key: 'csf_appearance', label: 'Appearance', type: 'select', options: ['Clear & Colorless', 'Slightly Turbid', 'Turbid', 'Xanthochromic', 'Blood-Stained'], referenceRange: 'Clear & Colorless', required: true },
      { key: 'csf_glucose', label: 'CSF Glucose', type: 'number', unit: 'mg/dL', referenceRange: '45 - 80', required: true },
      { key: 'csf_protein', label: 'CSF Protein', type: 'number', unit: 'mg/dL', referenceRange: '15 - 45', required: true },
    ],
  },
  fsh: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'ENDOCRINOLOGY — FOLLICLE STIMULATING HORMONE (FSH)',
    notes: 'Chemiluminescence immunoassay. Interpret alongside menstrual cycle phase.',
    fields: SINGLE_NUMERIC('fsh', 'FSH', 'mIU/mL', '3.5 - 12.5 (Follicular)'),
  },
  lh: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'ENDOCRINOLOGY — LUTEINIZING HORMONE (LH)',
    notes: 'Chemiluminescence immunoassay.',
    fields: SINGLE_NUMERIC('lh', 'LH', 'mIU/mL', '2.4 - 12.6 (Follicular)'),
  },
  progesterone: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'ENDOCRINOLOGY — SERUM PROGESTERONE',
    notes: 'Mid-luteal day 21 specimen recommended for ovulation assessment.',
    fields: SINGLE_NUMERIC('progesterone', 'Progesterone', 'ng/mL', '1.8 - 23.9 (Luteal)'),
  },
  prolactin: {
    formType: 'numeric_table',
    specimen: 'Serum (Resting Morning Sample)',
    reportTitle: 'ENDOCRINOLOGY — SERUM PROLACTIN',
    notes: 'Collect rested morning sample to avoid stress-related elevation.',
    fields: SINGLE_NUMERIC('prolactin', 'Prolactin', 'ng/mL', '4.8 - 23.3 (Female)'),
  },
  estradiol: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'ENDOCRINOLOGY — ESTRADIOL (E2)',
    notes: 'Interpret alongside menstrual cycle phase.',
    fields: SINGLE_NUMERIC('estradiol', 'Estradiol (E2)', 'pg/mL', '12.5 - 166 (Follicular)'),
  },
  psa: {
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'IMMUNOASSAY — PROSTATE SPECIFIC ANTIGEN (PSA)',
    notes: 'Total PSA immunoassay.',
    fields: SINGLE_NUMERIC('psa', 'Total PSA', 'ng/mL', '0.0 - 4.0'),
  },
  'urine-mcs': {
    formType: 'mixed_report',
    specimen: 'Clean-Catch Midstream Urine',
    reportTitle: 'MICROBIOLOGY — URINE M/C/S REPORT',
    notes: 'Aerobic culture incubated at 37°C with Kirby-Bauer disc diffusion sensitivity.',
    fields: MCS_FIELDS('Clean-Catch Midstream Urine'),
  },
  'stool-mcs': {
    formType: 'mixed_report',
    specimen: 'Fresh Stool Specimen',
    reportTitle: 'MICROBIOLOGY — STOOL M/C/S REPORT',
    notes: 'Wet mount ova/cysts microscopy plus selective enteric culture.',
    fields: MCS_FIELDS('Fresh Stool Specimen'),
  },
  'hvs-mcs': {
    formType: 'mixed_report',
    specimen: 'Sterile High Vaginal Swab (HVS)',
    reportTitle: 'MICROBIOLOGY — HVS M/C/S REPORT',
    notes: 'Wet prep, Gram stain, culture and antimicrobial susceptibility.',
    fields: MCS_FIELDS('High Vaginal Swab (HVS)'),
  },
  'wound-swab-mcs': {
    formType: 'mixed_report',
    specimen: 'Sterile Wound Swab',
    reportTitle: 'MICROBIOLOGY — WOUND SWAB M/C/S REPORT',
    notes: 'Aerobic isolate identification and antibiotic sensitivity.',
    fields: MCS_FIELDS('Sterile Wound Swab'),
  },
  'urine-microscopy': {
    formType: 'mixed_report',
    specimen: 'Fresh Midstream Urine',
    reportTitle: 'MICROBIOLOGY — URINE MICROSCOPY REPORT',
    notes: 'Centrifuged urine deposit examined at 10x and 40x objectives.',
    fields: [
      { key: 'pus_cells', label: 'Pus Cells (WBC)', type: 'text', unit: '/HPF', referenceRange: '0 - 5', required: true },
      { key: 'rbc_urine', label: 'Red Blood Cells', type: 'text', unit: '/HPF', referenceRange: '0 - 2', required: true },
      { key: 'epithelial', label: 'Epithelial Cells', type: 'select', options: ['Nil', 'Few (+)', 'Moderate (++)', 'Many (+++)'], referenceRange: 'Nil to Few' },
      { key: 'casts_crystals', label: 'Casts / Crystals / Yeast', type: 'text', referenceRange: 'Nil seen' },
    ],
  },
  urinalysis: {
    formType: 'mixed_report',
    specimen: 'Clean Catch Midstream Urine',
    reportTitle: 'CLINICAL URINALYSIS REPORT',
    notes: 'Fresh midstream urine examined within 1 hour of collection.',
    fields: [
      { key: 'color', label: 'Color', type: 'select', options: ['Pale Yellow', 'Amber', 'Straw', 'Deep Yellow', 'Red / Bloody'], referenceRange: 'Pale Yellow to Amber', required: true },
      { key: 'appearance', label: 'Appearance', type: 'select', options: ['Clear', 'Slightly Turbid', 'Cloudy', 'Turbid'], referenceRange: 'Clear', required: true },
      { key: 'ph', label: 'pH', type: 'number', referenceRange: '4.5 - 8.0', required: true },
      { key: 'protein', label: 'Protein', type: 'select', options: ['Negative', 'Trace', '1+', '2+', '3+'], referenceRange: 'Negative', required: true },
      { key: 'glucose', label: 'Glucose', type: 'select', options: ['Negative', 'Trace', '1+', '2+', '3+'], referenceRange: 'Negative', required: true },
      { key: 'nitrite', label: 'Nitrite', type: 'select', options: ['Negative', 'Positive'], referenceRange: 'Negative', required: true },
      { key: 'leukocytes', label: 'Leukocyte Esterase', type: 'select', options: ['Negative', 'Trace', '1+', '2+', '3+'], referenceRange: 'Negative', required: true },
    ],
  },
  'semen-analysis': {
    formType: 'mixed_report',
    specimen: 'Fresh Seminal Fluid (3–5 Days Abstinence)',
    reportTitle: 'MICROBIOLOGY — SEMEN ANALYSIS (WHO PROTOCOL)',
    notes: 'Analyzed within 60 minutes of collection at 37°C.',
    fields: [
      { key: 'volume', label: 'Volume', type: 'number', unit: 'mL', referenceRange: '>= 1.5', required: true },
      { key: 'liquefaction', label: 'Liquefaction Time', type: 'text', unit: 'mins', referenceRange: '< 60 mins', required: true },
      { key: 'count', label: 'Sperm Concentration', type: 'number', unit: 'million/mL', referenceRange: '>= 15', required: true },
      { key: 'motility', label: 'Progressive Motility', type: 'number', unit: '%', referenceRange: '>= 32', required: true },
      { key: 'morphology', label: 'Normal Morphology', type: 'number', unit: '%', referenceRange: '>= 4' },
      { key: 'pus_cells', label: 'Pus Cells', type: 'text', unit: '/HPF', referenceRange: '0 - 2' },
    ],
  },
  'mp-widal': {
    formType: 'mixed_report',
    specimen: 'EDTA Whole Blood & Serum',
    reportTitle: 'PARASITOLOGY & SEROLOGY — MALARIA & WIDAL REPORT',
    notes: '10% Giemsa thick/thin film + Widal tube/slide agglutination.',
    fields: [
      { key: 'mp_microscopy', label: 'Malaria Parasite Microscopy', type: 'select', options: ['Negative (No malaria parasite seen)', 'Positive (+) Low', 'Positive (++) Moderate', 'Positive (+++) High'], referenceRange: 'Negative', required: true },
      { key: 's_typhi_o', label: "Salmonella Typhi 'O'", type: 'select', options: ['< 1:20 (Negative)', '1:20', '1:40', '1:80', '1:160 (Significant)', '1:320 (High)'], referenceRange: '< 1:80', required: true },
      { key: 's_typhi_h', label: "Salmonella Typhi 'H'", type: 'select', options: ['< 1:20 (Negative)', '1:20', '1:40', '1:80', '1:160 (Significant)', '1:320 (High)'], referenceRange: '< 1:80', required: true },
      { key: 's_paratyphi_ao', label: "S. Paratyphi 'A-O'", type: 'select', options: ['< 1:20 (Negative)', '1:20', '1:40', '1:80', '1:160', '1:320'], referenceRange: '< 1:80' },
    ],
  },
  vdrl: {
    formType: 'categorical_panel',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'SEROLOGY — VDRL / SYPHILIS SCREENING',
    notes: 'Rapid reagin screening test.',
    fields: RAPID_SEROLOGY_FIELDS('VDRL / Syphilis Result', 'vdrl_result'),
  },
  hbsag: {
    formType: 'categorical_panel',
    specimen: 'Serum / Plasma',
    reportTitle: 'SEROLOGY — HEPATITIS B (HBsAg) REPORT',
    notes: 'Validated rapid lateral-flow immunoassay.',
    fields: RAPID_SEROLOGY_FIELDS('Hepatitis B Surface Antigen (HBsAg)', 'hbsag_result'),
  },
  hcv: {
    formType: 'categorical_panel',
    specimen: 'Serum / Plasma',
    reportTitle: 'SEROLOGY — HEPATITIS C (Anti-HCV) REPORT',
    notes: 'Validated rapid lateral-flow immunoassay.',
    fields: RAPID_SEROLOGY_FIELDS('Hepatitis C Antibody (Anti-HCV)', 'hcv_result'),
  },
  rvs: {
    formType: 'categorical_panel',
    specimen: 'Whole Blood / Serum',
    reportTitle: 'SEROLOGY — RETROVIRAL SCREENING (RVS)',
    notes: 'Confidential HIV I & II screening performed per national algorithm.',
    fields: RAPID_SEROLOGY_FIELDS('HIV I & II Screening Result', 'rvs_result'),
  },
  'hb-combo': {
    formType: 'categorical_panel',
    specimen: 'Serum / Plasma',
    reportTitle: 'SEROLOGY — HEPATITIS B 5-PANEL PROFILE (Hb-COMBO)',
    notes: 'Complete 5-marker Hepatitis B serological profile.',
    fields: [
      { key: 'hbsag', label: 'HBsAg (Surface Antigen)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
      { key: 'hbsab', label: 'HBsAb (Surface Antibody)', type: 'select', options: ['Non-Reactive', 'Reactive (Immune)'], referenceRange: 'Reactive if vaccinated', required: true },
      { key: 'hbeag', label: 'HBeAg (Envelope Antigen)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
      { key: 'hbeab', label: 'HBeAb (Envelope Antibody)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
      { key: 'hbcab', label: 'HBcAb (Core Antibody)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
    ],
  },
  'h-pylori': {
    formType: 'categorical_panel',
    specimen: 'Serum / Stool',
    reportTitle: 'SEROLOGY — H. PYLORI (ULCER SCREENING)',
    notes: 'Rapid immunoassay for Helicobacter pylori.',
    fields: RAPID_SEROLOGY_FIELDS('H. Pylori Result', 'hpylori_result'),
  },
  rf: {
    formType: 'categorical_panel',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'SEROLOGY — RHEUMATOID FACTOR (RF)',
    notes: 'Latex agglutination rheumatoid factor screening.',
    fields: RAPID_SEROLOGY_FIELDS('Rheumatoid Factor (RF)', 'rf_result'),
  },
  'aso-titre': {
    formType: 'mixed_report',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'SEROLOGY — ASO TITRE REPORT',
    notes: 'Anti-Streptolysin O latex agglutination.',
    fields: [
      { key: 'aso_qual', label: 'ASO Screening', type: 'select', options: ['Non-Reactive (< 200 IU/mL)', 'Reactive (>= 200 IU/mL)'], referenceRange: '< 200 IU/mL', required: true },
      { key: 'aso_titre', label: 'Titre Value (if reactive)', type: 'text', unit: 'IU/mL', referenceRange: '< 200' },
    ],
  },
  'pre-marital-screening': {
    formType: 'categorical_panel',
    specimen: 'EDTA Whole Blood & Serum',
    reportTitle: 'FAST2CARE — PRE-MARITAL SCREENING CERTIFICATE',
    notes: 'Comprehensive confidential genotype, blood group, and viral screening panel.',
    fields: [
      { key: 'genotype', label: 'Haemoglobin Genotype', type: 'select', options: ['AA', 'AS', 'SS', 'AC', 'SC', 'CC'], referenceRange: 'AA', required: true },
      { key: 'blood_group', label: 'ABO & Rhesus Blood Group', type: 'select', options: ['O Positive', 'O Negative', 'A Positive', 'A Negative', 'B Positive', 'B Negative', 'AB Positive', 'AB Negative'], required: true },
      { key: 'hbsag', label: 'Hepatitis B (HBsAg)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
      { key: 'hcv', label: 'Hepatitis C (Anti-HCV)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
      { key: 'rvs', label: 'HIV I & II Screening', type: 'select', options: ['Non-Reactive', 'Reactive (Confirm)'], referenceRange: 'Non-Reactive', required: true },
      { key: 'vdrl', label: 'Syphilis (VDRL)', type: 'select', options: ['Non-Reactive', 'Reactive'], referenceRange: 'Non-Reactive', required: true },
    ],
  },
}

const SEED_ISO = '2026-12-01T08:00:00.000Z'

function buildTemplateFromCatalog(test: LabTest): LabTemplate {
  const spec = SPECS_BY_ID[test.id] ?? {
    formType: 'mixed_report' as TemplateFormType,
    specimen: 'Blood / Clinical Specimen',
    reportTitle: `${test.department.toUpperCase()} — ${test.name.toUpperCase()}`,
    notes: test.specimenNote,
    fields: SINGLE_NUMERIC('result_value', test.name, '', 'See reference range'),
  }
  return {
    id: test.id,
    code: test.code,
    name: test.name,
    category: test.department,
    formType: spec.formType,
    specimen: spec.specimen,
    reportTitle: spec.reportTitle,
    priceNgn: test.priceNaira,
    turnaroundTime: test.tatLabel,
    fields: spec.fields,
    notes: spec.notes,
    isActive: true,
    createdAt: SEED_ISO,
    updatedAt: SEED_ISO,
  }
}

const EXTRA_TEMPLATES: readonly LabTemplate[] = [
  {
    id: 'thyroid-panel',
    code: 'CHM-23',
    name: 'Thyroid Function Panel (TSH, Free T3, Free T4)',
    category: 'Chemical Pathology',
    formType: 'numeric_table',
    specimen: 'Serum (Plain / Gel)',
    reportTitle: 'ENDOCRINOLOGY — THYROID FUNCTION REPORT',
    priceNgn: 15000,
    turnaroundTime: '4HRS',
    notes: 'Chemiluminescence immunoassay (CLIA) thyroid hormone profile.',
    isActive: true,
    createdAt: SEED_ISO,
    updatedAt: SEED_ISO,
    fields: [
      { key: 'tsh', label: 'Thyroid Stimulating Hormone (TSH)', type: 'number', unit: 'µIU/mL', referenceRange: '0.4 - 4.2', required: true },
      { key: 'ft3', label: 'Free Triiodothyronine (Free T3)', type: 'number', unit: 'pg/mL', referenceRange: '2.0 - 4.4', required: true },
      { key: 'ft4', label: 'Free Thyroxine (Free T4)', type: 'number', unit: 'ng/dL', referenceRange: '0.8 - 1.8', required: true },
    ],
  },
]

export const SEED_FAST2CARE_TEMPLATES: readonly LabTemplate[] = [
  ...LAB_TESTS.map(buildTemplateFromCatalog),
  ...EXTRA_TEMPLATES,
]
