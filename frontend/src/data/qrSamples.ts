export type QrDemoReport = {
  token: string
  chipLabel: string
  status: 'verified' | 'processing'
  assayTitle: string
  department: string
  specimenType: string
  collectedAt: string
  verifiedAt: string
  tatAchieved: string
  scientistSignOff: string
  integrityHash: string
  branchOrigin: string
  summaryNote: string
  qrBits: readonly number[]
}

export const QR_DEMO_REPORTS: readonly QrDemoReport[] = [
  {
    token: 'F2C-KN-8842',
    chipLabel: 'Ready',
    status: 'verified',
    assayTitle: 'Full Blood Count (FBC) + Malaria & Typhoid',
    department: 'Haematology & Microbiology',
    specimenType: 'Blood sample',
    collectedAt: '9:14 AM · Walk-in reception',
    verifiedAt: '10:54 AM · Checked & signed',
    tatAchieved: '1 hr 40 mins',
    scientistSignOff: 'Signed by Fast2Care Lab Scientist',
    integrityHash: 'F2C · 9F4C…B82E',
    branchOrigin: 'Rijiyar Zaki · Gwarzo Road (Opp. Season 7)',
    summaryNote:
      'This is a real Fast2Care lab result. Its QR code matches our laboratory record.',
    qrBits: [
      1, 1, 1, 0, 1, 0, 1, 1, 1,
      1, 0, 1, 1, 0, 1, 1, 0, 1,
      1, 1, 1, 0, 1, 1, 1, 1, 1,
      0, 1, 0, 1, 1, 0, 0, 1, 0,
      1, 0, 1, 1, 0, 1, 1, 0, 1,
      0, 1, 1, 0, 1, 0, 1, 1, 0,
      1, 1, 1, 0, 1, 1, 1, 0, 1,
      1, 0, 1, 1, 0, 0, 0, 1, 1,
      1, 1, 1, 0, 1, 1, 1, 0, 1,
    ],
  },
  {
    token: 'F2C-KN-1094',
    chipLabel: 'In Progress',
    status: 'processing',
    assayTitle: 'Kidney Function Test (E/U/Cr)',
    department: 'Chemical Pathology',
    specimenType: 'Blood sample',
    collectedAt: '11:20 AM · Walk-in reception',
    verifiedAt: 'Expected ready around 1:10 PM',
    tatAchieved: 'Testing now',
    scientistSignOff: 'Being tested in our lab',
    integrityHash: 'PENDING-FINAL-SEAL',
    branchOrigin: 'Rijiyar Zaki · Gwarzo Road (Opp. Season 7)',
    summaryNote:
      'Your sample is in the lab right now. The QR seal will be active once the lab scientist signs it off.',
    qrBits: [
      1, 1, 1, 0, 0, 1, 1, 1, 1,
      1, 0, 1, 0, 1, 0, 1, 0, 1,
      1, 1, 1, 1, 0, 1, 1, 1, 1,
      0, 0, 1, 1, 1, 1, 0, 0, 1,
      1, 1, 0, 1, 1, 0, 1, 1, 0,
      0, 1, 0, 0, 1, 1, 0, 1, 0,
      1, 1, 1, 0, 1, 0, 1, 1, 0,
      1, 0, 1, 1, 0, 1, 0, 0, 1,
      1, 1, 1, 0, 1, 0, 1, 1, 1,
    ],
  },
  {
    token: 'F2C-KN-5521',
    chipLabel: 'Pre-Marital',
    status: 'verified',
    assayTitle: 'Pre-Marital Screening (Genotype, Blood Group & Infections)',
    department: 'Haematology & Serology',
    specimenType: 'Blood sample',
    collectedAt: '8:35 AM · Private screening room',
    verifiedAt: '10:22 AM · Checked & signed',
    tatAchieved: '1 hr 47 mins',
    scientistSignOff: 'Signed by Senior Lab Scientist',
    integrityHash: 'F2C · 4A18…E70D',
    branchOrigin: 'Rijiyar Zaki · Gwarzo Road (Opp. Season 7)',
    summaryNote:
      'This is an official Fast2Care pre-marital screening report checked and signed by our lab team.',
    qrBits: [
      1, 1, 1, 1, 0, 1, 1, 1, 1,
      1, 0, 1, 0, 1, 1, 1, 0, 1,
      1, 1, 1, 0, 0, 0, 1, 1, 1,
      0, 1, 1, 0, 1, 1, 0, 1, 0,
      1, 0, 0, 1, 1, 1, 0, 0, 1,
      0, 1, 1, 1, 0, 1, 1, 1, 0,
      1, 1, 1, 0, 1, 0, 1, 0, 1,
      1, 0, 1, 0, 1, 1, 0, 1, 0,
      1, 1, 1, 1, 0, 0, 1, 1, 1,
    ],
  },
] as const
