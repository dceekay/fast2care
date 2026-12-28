import type { Lang } from '../context/useLanguage'

export type KanoOpenStatus = {
  isOpen: boolean
  timeLabel: string
  statusText: string
  subText: string
}

/**
 * Computes real-time open/closed status for Fast2Care Rijiyar Zaki in
 * Africa/Lagos (WAT, UTC+1). Branch walk-in hours: 7:30 AM – 9:30 PM daily.
 */
export function getKanoBranchStatus(lang: Lang, now: Date = new Date()): KanoOpenStatus {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = formatter.formatToParts(now)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12')
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const totalMinutes = hour * 60 + minute

  const isOpen = totalMinutes >= 7 * 60 + 30 && totalMinutes < 21 * 60 + 30
  const isFastingWindow = totalMinutes >= 7 * 60 + 30 && totalMinutes <= 10 * 60 + 45

  const displayClock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Lagos',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now)

  if (lang === 'ha') {
    return {
      isOpen,
      timeLabel: `${displayClock} WAT`,
      statusText: isOpen ? 'A Buɗe Yanzu a Kano' : 'Za a Buɗe 7:30 na Safe',
      subText: isOpen
        ? isFastingWindow
          ? 'Lokaci mafi kyau don gwajin azumi (FBS)'
          : 'Shigo kai tsaye · Babu jira mai tsawo'
        : 'Kira ko tura saƙo ta WhatsApp',
    }
  }

  return {
    isOpen,
    timeLabel: `${displayClock} WAT`,
    statusText: isOpen ? 'Open Now in Kano' : 'Opens 7:30 AM Kano Time',
    subText: isOpen
      ? isFastingWindow
        ? 'Ideal morning window for fasting blood tests'
        : 'Walk-ins welcome · Fast sample drop-off'
      : 'WhatsApp inquiry desk open for morning prep',
  }
}
