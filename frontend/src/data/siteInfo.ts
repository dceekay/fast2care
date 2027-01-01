export const SITE_INFO = {
  brandName: 'Fast2Care',
  brandTagline: 'PHARMACY · LAB · CLINIC',
  fullTitle: 'Fast2Care Pharmacy, Laboratory & Diagnostics Center',
  streetArea: 'Rafin Dan Nana, Gwarzo Road (Rijiyar Zaki)',
  landmarks: 'Opposite Season 7, next to Zeen Noor Hotel',
  cityCountry: 'Kano, Nigeria',
  proximityNote: 'A few minutes from BUK New Site',
  shortLocation: 'Rafin Dan Nana, Gwarzo Road, Opp. Season 7 — Rijiyar Zaki, Kano',
  fullAddressCopy:
    'Fast2Care Pharmacy, Laboratory & Diagnostics Center — Rafin Dan Nana, Gwarzo Road (Rijiyar Zaki), Opposite Season 7, next to Zeen Noor Hotel, Kano, Nigeria. Tel: 0904 547 8249 / 0813 416 3228',
  primaryPhoneDisplay: '0904 547 8249',
  primaryPhoneHref: 'tel:+2349045478249',
  secondaryPhoneDisplay: '0813 416 3228',
  secondaryPhoneHref: 'tel:+2348134163228',
  whatsappNumber: '2349045478249',
  whatsappHref:
    'https://wa.me/2349045478249?text=Hello%20Fast2Care%2C%20I%20would%20like%20to%20ask%20about%20a%20lab%20test%20or%20medicine.',
  googleMapsHref:
    'https://www.google.com/maps/search/?api=1&query=Rijiyar+Zaki+Gwarzo+Road+Opposite+Season+7+Zeen+Noor+Hotel+Kano+Nigeria',
  hoursSummary: 'Open every day for lab tests, pharmacy and clinic visits',
  /** Add the General Manager's name here to show it under her quote. */
  gmName: '',
  gmTitle: 'General Manager, Fast2Care',
} as const

export function buildWhatsappHref(message: string): string {
  return `https://wa.me/${SITE_INFO.whatsappNumber}?text=${encodeURIComponent(message)}`
}
