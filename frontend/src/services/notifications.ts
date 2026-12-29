/**
 * Cross-platform OS Push & Web Notification helper for Fast2Care.
 * Works on Android (Chrome/Edge), Windows (Chrome/Edge), macOS (Chrome/Edge/Safari 16+),
 * and iOS 16.4+ when installed as a Home Screen PWA.
 */

export type NotificationSupportState =
  | 'granted'
  | 'default'
  | 'denied'
  | 'ios-needs-install'
  | 'unsupported'

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  const navStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches === true
  return navStandalone || mediaStandalone
}

export function getNotificationSupport(): NotificationSupportState {
  if (typeof window === 'undefined') return 'unsupported'
  if (isIosDevice() && !isStandalonePwa() && !('Notification' in window)) {
    return 'ios-needs-install'
  }
  if (!('Notification' in window)) {
    return 'unsupported'
  }
  if (isIosDevice() && !isStandalonePwa()) {
    return 'ios-needs-install'
  }
  return Notification.permission
}

export async function requestNotificationPermission(): Promise<NotificationSupportState> {
  const current = getNotificationSupport()
  if (current === 'unsupported' || current === 'ios-needs-install') {
    return current
  }
  if (current === 'granted') {
    await sendAppNotification({
      title: 'Fast2Care Alerts Are On',
      body: 'You will now receive instant alerts for sales, low stock, and server sync on this device.',
      tag: 'f2c-welcome-alert',
      url: '/portal/pharmacy',
    })
    return 'granted'
  }
  try {
    const result = await Notification.requestPermission()
    if (result === 'granted') {
      await sendAppNotification({
        title: 'Fast2Care Alerts Activated',
        body: 'Notifications are now enabled for Android, Windows, Mac & iOS PWA.',
        tag: 'f2c-welcome-alert',
        url: '/portal/pharmacy',
      })
    }
    return result
  } catch {
    return 'denied'
  }
}

export async function sendAppNotification(input: {
  title: string
  body: string
  tag?: string
  url?: string
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  const options: NotificationOptions & { vibrate?: number[] } = {
    body: input.body,
    icon: '/favicon.png',
    badge: '/favicon.png',
    tag: input.tag ?? `f2c-${Date.now()}`,
    data: { url: input.url ?? '/portal/pharmacy' },
    vibrate: [110, 50, 110],
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(input.title, options)
        return true
      }
    }
  } catch {
    // Fall back to direct window Notification
  }

  try {
    new Notification(input.title, options)
    return true
  } catch {
    return false
  }
}
