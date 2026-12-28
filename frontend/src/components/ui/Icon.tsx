import type { ReactNode } from 'react'

export type IconName =
  | 'pill'
  | 'test'
  | 'clinic'
  | 'pin'
  | 'phone'
  | 'whatsapp'
  | 'clock'
  | 'arrow'
  | 'arrowUpRight'
  | 'menu'
  | 'close'
  | 'search'
  | 'bolt'
  | 'shieldCheck'
  | 'qr'
  | 'check'
  | 'plus'
  | 'copy'
  | 'trash'
  | 'spark'
  | 'lock'
  | 'layers'
  | 'map'
  | 'building'
  | 'quote'
  | 'expand'
  | 'home'
  | 'smartphone'
  | 'tag'
  | 'link'

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    pill: (
      <>
        <rect x="7" y="3" width="10" height="18" rx="5" />
        <path d="M7 12h10" />
        <path d="M10 7.5h4" />
      </>
    ),
    test: (
      <>
        <path d="M9 3h6" />
        <path d="M10 3v5.6L5.7 17a2.6 2.6 0 0 0 2.3 3.8h8a2.6 2.6 0 0 0 2.3-3.8L14 8.6V3" />
        <path d="M7.6 14.5h8.8" />
        <circle cx="10.5" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
        <circle cx="13.8" cy="16.8" r="0.8" fill="currentColor" stroke="none" />
      </>
    ),
    clinic: (
      <>
        <rect x="4" y="3.5" width="16" height="17" rx="3.2" />
        <path d="M12 8.5v7" />
        <path d="M8.5 12h7" />
      </>
    ),
    pin: (
      <>
        <path d="M19.5 10c0 5.2-7.5 11-7.5 11S4.5 15.2 4.5 10a7.5 7.5 0 1 1 15 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    phone: (
      <>
        <path d="M6.8 3.5H4.4A1.4 1.4 0 0 0 3 4.9C3 13.8 10.2 21 19.1 21a1.4 1.4 0 0 0 1.4-1.4v-2.4l-3.8-1.1-1.7 2.2a13.4 13.4 0 0 1-7.3-7.3l2.2-1.7-1.1-3.8Z" />
      </>
    ),
    whatsapp: (
      <>
        <path d="M20.2 11.8a8.2 8.2 0 0 1-12.1 7.2L3.5 20.3l1.4-4.4a8.2 8.2 0 1 1 15.3-4.1Z" />
        <path d="M9.4 8.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c.5.9 1.3 1.6 2.2 2.1l.6-.5c.2-.2.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .4-.3.8-.8 1-.7.3-1.9.2-3.3-.5-1.7-.9-3.1-2.4-3.7-3.9-.4-.9-.4-1.9.1-2.6Z" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8.8" />
        <path d="M12 7.2v5l3.2 2" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m13.5 6.5 5.5 5.5-5.5 5.5" />
      </>
    ),
    arrowUpRight: (
      <>
        <path d="M7 17 17 7" />
        <path d="M8.5 7H17v8.5" />
      </>
    ),
    menu: (
      <>
        <path d="M4 7h16" />
        <path d="M4 12h16" />
        <path d="M4 17h16" />
      </>
    ),
    close: (
      <>
        <path d="M6 6l12 12" />
        <path d="M18 6 6 18" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6.8" />
        <path d="m16.2 16.2 4.3 4.3" />
      </>
    ),
    bolt: (
      <>
        <path d="M13.2 2.8 5.5 13.2h5.7l-1 8 8.3-10.4h-5.8l.5-8Z" />
      </>
    ),
    shieldCheck: (
      <>
        <path d="M12 3 4.5 6.2v5.4c0 5 3.3 8.5 7.5 9.9 4.2-1.4 7.5-4.9 7.5-9.9V6.2L12 3Z" />
        <path d="m8.8 12.2 2.2 2.2 4.4-4.5" />
      </>
    ),
    qr: (
      <>
        <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
        <path d="M14 14h2.5v2.5H14z" />
        <path d="M18 14h2.5v2.5H18z" />
        <path d="M14 18h2.5v2.5H14z" />
        <path d="M17.5 17.5h3v3h-3z" />
      </>
    ),
    check: (
      <>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </>
    ),
    copy: (
      <>
        <rect x="9" y="9" width="11" height="11" rx="2.2" />
        <path d="M15 9V6.2A2.2 2.2 0 0 0 12.8 4H6.2A2.2 2.2 0 0 0 4 6.2v6.6A2.2 2.2 0 0 0 6.2 15H9" />
      </>
    ),
    trash: (
      <>
        <path d="M4.5 7h15" />
        <path d="M9.5 3.8h5" />
        <path d="M6.8 7l.9 12a2 2 0 0 0 2 1.8h4.6a2 2 0 0 0 2-1.8l.9-12" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 1.9 5.5L19.5 10l-5.6 1.8L12 17.5l-1.9-5.7L4.5 10l5.6-1.5L12 3Z" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2.4" />
        <path d="M8 11V7.8a4 4 0 0 1 8 0V11" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3.5 8.5 4.5L12 12.5 3.5 8 12 3.5Z" />
        <path d="m3.5 12 8.5 4.5 8.5-4.5" />
        <path d="m3.5 16 8.5 4.5 8.5-4.5" />
      </>
    ),
    map: (
      <>
        <path d="m3.5 6.2 5.5-2.2 6 2.4 5.5-2.2v13.6l-5.5 2.2-6-2.4-5.5 2.2V6.2Z" />
        <path d="M9 4v13.6" />
        <path d="M15 6.4V20" />
      </>
    ),
    building: (
      <>
        <rect x="4" y="3.5" width="16" height="17" rx="2.4" />
        <path d="M8.5 8h2.5M13 8h2.5M8.5 12h2.5M13 12h2.5M10 20.5v-4h4v4" />
      </>
    ),
    quote: (
      <>
        <path d="M10 8.5H6.5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2H9a2 2 0 0 1-2 2.5" />
        <path d="M19.5 8.5H16a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h2.5a2 2 0 0 1-2 2.5" />
      </>
    ),
    expand: (
      <>
        <path d="M15 4h5v5" />
        <path d="m20 4-6 6" />
        <path d="M9 20H4v-5" />
        <path d="m4 20 6-6" />
      </>
    ),
    home: (
      <>
        <path d="m3.5 10.5 8.5-7 8.5 7" />
        <path d="M6 8.8V20h12V8.8" />
        <path d="M10 20v-5.5h4V20" />
      </>
    ),
    smartphone: (
      <>
        <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4" />
        <path d="M10.5 5.6h3" />
        <circle cx="12" cy="18.2" r="0.8" fill="currentColor" stroke="none" />
      </>
    ),
    tag: (
      <>
        <path d="M12.4 3.5H5.8A2.3 2.3 0 0 0 3.5 5.8v6.6c0 .6.2 1.2.7 1.6l6.8 6.8a2.3 2.3 0 0 0 3.2 0l6.6-6.6a2.3 2.3 0 0 0 0-3.2L14 4.2a2.3 2.3 0 0 0-1.6-.7Z" />
        <circle cx="8.2" cy="8.2" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
    link: (
      <>
        <path d="M10 14a4.2 4.2 0 0 0 6 .4l2.6-2.6a4.2 4.2 0 0 0-6-6L11.2 7.2" />
        <path d="M14 10a4.2 4.2 0 0 0-6-.4l-2.6 2.6a4.2 4.2 0 0 0 6 6l1.4-1.4" />
      </>
    ),
  }

  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
