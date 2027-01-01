import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bell, BellRing, Moon, RefreshCw, Sun, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon, type IconName } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { apiBridge, type AdminNotification } from '../services/apiBridge'
import {
  getNotificationSupport,
  requestNotificationPermission,
  sendAppNotification,
  type NotificationSupportState,
} from '../services/notifications'
import { pharmacyDb } from '../services/pharmacyDb'
import { LIMS_DATA_UPDATED_EVENT, limsStore, NEW_NOTIFICATION_EVENT } from '../services/limsStore'
import { getCurrentPharmacyShift, touchPharmacyShift } from '../services/pharmacyShift'
import {
  isLabAlarmMuted,
  playLabUrgentAlarmBurst,
  playOneShotChime,
  setLabAlarmMuted,
  startContinuousLabAlarm,
  stopContinuousLabAlarm,
  unlockAudioContext,
} from '../services/soundAlert'
import { ROLE_LABELS, type ActivityLogItem, type PermissionKey, type StaffRole } from '../types/lims'

function isNotificationRelevantForRole(role: StaffRole, category: string): boolean {
  if (role === 'admin') return true
  if (category === 'auth' || category === 'staff' || category === 'users') return false
  if (role === 'reception') {
    return category === 'lab' || category === 'radiology' || category === 'pricing'
  }
  if (role === 'lab_scientist' || role === 'lab_technician') {
    return category === 'lab' || category === 'pricing'
  }
  if (role === 'radiologist') {
    return category === 'radiology' || category === 'pricing'
  }
  if (role === 'pharmacist') {
    return category === 'pharmacy' || category === 'inventory'
  }
  if (role === 'auditor') {
    return (
      category === 'pharmacy' ||
      category === 'lab' ||
      category === 'radiology' ||
      category === 'inventory' ||
      category === 'pricing' ||
      category === 'audit'
    )
  }
  return false
}

type PortalNavItem = {
  to: string
  label: string
  icon: IconName
  permission: PermissionKey | readonly PermissionKey[]
  end?: boolean
}

const NAV_ITEMS: readonly PortalNavItem[] = [
  { to: '/portal/dashboard', label: 'Dashboard', icon: 'layers', permission: 'users.manage' },
  { to: '/portal/reception', label: 'Book Test', icon: 'plus', permission: 'reception.read', end: true },
  { to: '/portal/reception/orders', label: 'Test Orders', icon: 'building', permission: 'reception.read' },
  {
    to: '/portal/laboratory',
    label: 'Laboratory',
    icon: 'test',
    permission: ['lab.result', 'lab.read'],
  },
  {
    to: '/portal/radiology',
    label: 'Radiology',
    icon: 'spark',
    permission: ['radiology.result', 'radiology.read'],
  },
  { to: '/portal/studio', label: 'Lab Studio', icon: 'spark', permission: 'lab.templates' },
  { to: '/portal/pharmacy', label: 'Pharmacy', icon: 'pill', permission: 'pharmacy.read' },
  { to: '/portal/expenses', label: 'Expenses & Supplies', icon: 'layers', permission: 'users.manage' },
  { to: '/portal/audit', label: 'Audit Oversight', icon: 'shieldCheck', permission: 'audit.review' },
  { to: '/portal/users', label: 'Staff & Roles', icon: 'lock', permission: 'users.manage' },
] as const

export function PortalLayout({ children }: { children: ReactNode }) {
  const { user, logout, hasPermission } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [syncBadge, setSyncBadge] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [notifState, setNotifState] = useState<NotificationSupportState>(() =>
    getNotificationSupport(),
  )
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('f2c_portal_theme') === 'dark'
    } catch {
      return false
    }
  })
  const [themeGlow, setThemeGlow] = useState(false)
  const [showSignOutOptions, setShowSignOutOptions] = useState(false)
  const [adminAlerts, setAdminAlerts] = useState<AdminNotification[]>([])
  const [showNotifDrawer, setShowNotifDrawer] = useState(false)
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all')
  const [activityFeed, setActivityFeed] = useState<ActivityLogItem[]>(() =>
    limsStore.listActivityLogs().slice(0, 60),
  )
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('f2c_read_notifs_v1')
      const parsed = raw ? (JSON.parse(raw) as string[]) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })
  const [liveToast, setLiveToast] = useState<{
    id: string
    title: string
    body: string
    actor: string
    category: string
  } | null>(null)
  const [pendingLabCount, setPendingLabCount] = useState<number>(
    () =>
      limsStore
        .listRequests()
        .filter((r) => r.status === 'pending' && r.template.category !== 'Radiology').length,
  )
  const [pendingRadiologyCount, setPendingRadiologyCount] = useState<number>(
    () =>
      limsStore
        .listRequests()
        .filter((r) => r.status === 'pending' && r.template.category === 'Radiology').length,
  )
  const [alarmMuted, setAlarmMuted] = useState<boolean>(() => isLabAlarmMuted())
  const [readyAlert, setReadyAlert] = useState<{
    title: string
    body: string
    requestNumber?: string
  } | null>(null)
  const syncingRef = useRef(false)
  const toastTimerRef = useRef<number | null>(null)

  const markNotifRead = useCallback((id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id].slice(-400)
      try {
        window.localStorage.setItem('f2c_read_notifs_v1', JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }, [])

  const markAllNotifsRead = useCallback(() => {
    const allIds = [
      ...activityFeed.map((a) => a.id),
      ...adminAlerts.map((a) => a.id),
    ]
    setReadIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds])).slice(-400)
      try {
        window.localStorage.setItem('f2c_read_notifs_v1', JSON.stringify(merged))
      } catch {
        // Ignore
      }
      return merged
    })
    if (adminAlerts.length > 0) {
      for (const a of adminAlerts) {
        void apiBridge.markAdminNotificationRead(a.id)
      }
      setAdminAlerts([])
    }
  }, [activityFeed, adminAlerts])

  // Listen for actions relevant to this user's role -> add to Notification Center + play sound + show live toast
  useEffect(() => {
    const role = user?.role
    if (!role) return
    const onNewAction = (e: Event) => {
      const entry = (e as CustomEvent<ActivityLogItem>).detail
      if (!entry) return
      setActivityFeed((prev) => [entry, ...prev.filter((x) => x.id !== entry.id)].slice(0, 60))
      if (!isNotificationRelevantForRole(role, entry.category)) return

      if (!isLabAlarmMuted()) {
        if (entry.severity === 'flag' || entry.severity === 'warning') {
          playOneShotChime('alert')
        } else if (entry.action.toLowerCase().includes('signed')) {
          playOneShotChime('ready')
        } else {
          playOneShotChime('success')
        }
      }
      setLiveToast({
        id: entry.id,
        title: entry.action,
        body: entry.summary,
        actor: entry.actorName,
        category: entry.category,
      })
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      toastTimerRef.current = window.setTimeout(() => {
        setLiveToast((curr) => (curr?.id === entry.id ? null : curr))
      }, 4500)
    }

    window.addEventListener(NEW_NOTIFICATION_EVENT, onNewAction)
    return () => {
      window.removeEventListener(NEW_NOTIFICATION_EVENT, onNewAction)
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [user?.role])

  const isLabRole = user?.role === 'lab_scientist' || user?.role === 'lab_technician'
  const isRadiologistRole = user?.role === 'radiologist'
  const isAdminRole = user?.role === 'admin'
  const activeAlarmCount = isRadiologistRole
    ? pendingRadiologyCount
    : isLabRole
      ? pendingLabCount
      : isAdminRole
        ? pendingLabCount + pendingRadiologyCount
        : 0

  // Unlock Web Audio on first tap/click anywhere in the portal
  useEffect(() => {
    const unlock = () => unlockAudioContext()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Keep continuous alarm ringing ONLY for the matching department (Lab vs Radiology) until collected/started
  useEffect(() => {
    const syncLocalPending = () => {
      const all = limsStore.listRequests()
      const localLab = all.filter(
        (r) => r.status === 'pending' && r.template.category !== 'Radiology',
      ).length
      const localRad = all.filter(
        (r) => r.status === 'pending' && r.template.category === 'Radiology',
      ).length
      setPendingLabCount((prev) => Math.max(localLab, prev === 0 ? 0 : localLab))
      setPendingRadiologyCount((prev) => Math.max(localRad, prev === 0 ? 0 : localRad))
    }
    window.addEventListener(LIMS_DATA_UPDATED_EVENT, syncLocalPending)
    return () => window.removeEventListener(LIMS_DATA_UPDATED_EVENT, syncLocalPending)
  }, [])

  useEffect(() => {
    if (activeAlarmCount > 0 && !alarmMuted) {
      startContinuousLabAlarm()
    } else {
      stopContinuousLabAlarm()
    }
    return () => {
      stopContinuousLabAlarm()
    }
  }, [activeAlarmCount, alarmMuted])

  // Real-time Server-Sent Events (SSE) subscription for live Reception <-> Lab <-> Radiology <-> Admin alerts
  useEffect(() => {
    if (!user || !isOnline) return
    const streamUrl = apiBridge.getEventsStreamUrl()
    if (!streamUrl || typeof EventSource === 'undefined') return

    const es = new EventSource(streamUrl)
    es.onmessage = (msg) => {
      try {
        const evt = JSON.parse(msg.data) as {
          type?: string
          title?: string
          body?: string
          url?: string
          pendingLabCount?: number
          pendingRadiologyCount?: number
          requestNumber?: string
        }
        if (typeof evt.pendingLabCount === 'number') {
          setPendingLabCount(evt.pendingLabCount)
        }
        if (typeof evt.pendingRadiologyCount === 'number') {
          setPendingRadiologyCount(evt.pendingRadiologyCount)
        }
        if (evt.type === 'lab.request.created' || evt.type === 'radiology.request.created') {
          window.dispatchEvent(new Event('f2c:sse-lab-event'))
          const isRadEvt = evt.type === 'radiology.request.created'
          void sendAppNotification({
            title: evt.title || (isRadEvt ? 'New Radiology Scan Waiting' : 'New Lab Test Waiting'),
            body:
              evt.body ||
              (isRadEvt
                ? 'A patient scan has been sent from Reception. Start scan to stop alarm.'
                : 'A patient has been sent from Reception. Collect sample to stop alarm.'),
            tag: `sse-req-${Date.now()}`,
            url: evt.url || (isRadEvt ? '/portal/radiology' : '/portal/laboratory'),
          })
        } else if (evt.type === 'lab.sample.collected' || evt.type === 'radiology.sample.collected') {
          window.dispatchEvent(new Event('f2c:sse-lab-event'))
          const isRadEvt = evt.type === 'radiology.sample.collected'
          if ((isRadEvt && evt.pendingRadiologyCount === 0) || (!isRadEvt && evt.pendingLabCount === 0)) {
            stopContinuousLabAlarm()
          }
          void sendAppNotification({
            title: evt.title || (isRadEvt ? 'Scan Started' : 'Sample Collected'),
            body: evt.body || (isRadEvt ? 'Patient scan has started in Radiology.' : 'Sample has been collected by the lab.'),
            tag: `sse-collect-${Date.now()}`,
            url: evt.url || (isRadEvt ? '/portal/radiology' : '/portal/laboratory'),
          })
        } else if (evt.type === 'lab.pending_approval') {
          window.dispatchEvent(new Event('f2c:sse-lab-event'))
          playOneShotChime('alert')
          void sendAppNotification({
            title: evt.title || 'Awaiting Sign-Off',
            body: evt.body || 'A result is ready for sign-off.',
            tag: `sse-mls-${Date.now()}`,
            url: evt.url || '/portal/laboratory',
          })
        } else if (evt.type === 'lab.report.ready') {
          window.dispatchEvent(new Event('f2c:sse-lab-event'))
          playOneShotChime('ready')
          if (user.role === 'reception' || user.role === 'admin') {
            setReadyAlert({
              title: evt.title || 'Test Result Ready!',
              body: evt.body || 'A signed lab/radiology report is ready for the patient.',
              requestNumber: evt.requestNumber,
            })
          }
          void sendAppNotification({
            title: evt.title || 'Test Result Ready',
            body: evt.body || 'A signed lab/radiology report is ready for the patient.',
            tag: `sse-ready-${Date.now()}`,
            url: evt.url || '/portal/reception/orders',
          })
        }
      } catch {
        // Ignore non-JSON heartbeat
      }
    }
    return () => {
      es.close()
    }
  }, [user, isOnline])

  const toggleDarkMode = () => {
    setThemeGlow(true)
    window.setTimeout(() => setThemeGlow(false), 760)
    setDarkMode((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('f2c_portal_theme', next ? 'dark' : 'light')
      } catch {
        // Ignore storage error
      }
      return next
    })
  }

  const canSyncPharmacy = hasPermission('pharmacy.dispense')

  const runAutoSync = useCallback(
    async (force = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return
      if (!apiBridge.getToken() || syncingRef.current) return

      if (!force) {
        const pendingActivity = limsStore.getPendingActivityLogCount()
        let pendingPharmacy = 0
        try {
          if (canSyncPharmacy) pendingPharmacy = await pharmacyDb.getPendingOutboxCount()
        } catch {
          pendingPharmacy = 0
        }
        if (pendingActivity === 0 && pendingPharmacy === 0) return
      }

      syncingRef.current = true
      setSyncing(true)
      try {
        const res = await apiBridge.syncAllToMySql(canSyncPharmacy)
        if (res.syncedSales > 0 || res.syncedLogs > 0 || res.syncedVerdicts > 0 || force) {
          setSyncBadge(
            `Auto-Synced (${res.syncedMedicines} meds · ${res.syncedSales} sales)`,
          )
          if (res.syncedSales > 0) {
            void sendAppNotification({
              title: 'Fast2Care Back Online & Synced',
              body: `Synced ${res.syncedSales} offline sale(s) and ${res.syncedMedicines} stock items to MySQL.`,
              tag: 'f2c-auto-sync',
              url: '/portal/pharmacy',
            })
          }
          window.setTimeout(() => setSyncBadge(null), 4500)
        }
      } catch {
        // Backend unreachable; keep everything safely queued in local IndexedDB
      } finally {
        syncingRef.current = false
        setSyncing(false)
      }
    },
    [canSyncPharmacy],
  )

  useEffect(() => {
    // 1. Auto-sync immediately when device comes back online
    const onOnline = () => {
      setIsOnline(true)
      void runAutoSync(true)
    }
    const onOffline = () => setIsOnline(false)

    // 2. Auto-sync when staff returns to the browser tab while online
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void runAutoSync(false)
      }
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)

    // 3. Initial check on portal mount + quiet 30s retry while online if outbox has pending items
    const initTimer = window.setTimeout(() => {
      if (navigator.onLine) void runAutoSync(false)
    }, 500)
    const retryTimer = window.setInterval(() => {
      if (navigator.onLine) void runAutoSync(false)
    }, 30000)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(initTimer)
      window.clearInterval(retryTimer)
    }
  }, [runAutoSync])

  useEffect(() => {
    if (user?.role !== 'pharmacist') return
    const inactiveLimitMs = 30 * 60 * 1000
    let lastWriteAt = 0

    const recordActivity = () => {
      const now = Date.now()
      if (now - lastWriteAt < 60_000) return
      lastWriteAt = now
      touchPharmacyShift(user.id)
      void apiBridge.recordPharmacyShiftActivity()
    }

    const checkInactivity = () => {
      const shift = getCurrentPharmacyShift(user.id)
      if (!shift || shift.status !== 'active') return
      if (Date.now() - new Date(shift.lastActiveAt).getTime() >= inactiveLimitMs) {
        logout('inactivity')
        navigate('/login', { replace: true })
        return
      }
      void apiBridge.getPharmacyShift().then((remoteShift) => {
        if (remoteShift?.status === 'closed') {
          logout(remoteShift.endReason === 'handoff' ? 'handoff' : 'inactivity')
          navigate('/login', { replace: true })
        }
      })
    }

    const activityEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'keydown',
      'touchstart',
      'scroll',
    ]
    activityEvents.forEach((eventName) => window.addEventListener(eventName, recordActivity, { passive: true }))
    const interval = window.setInterval(checkInactivity, 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkInactivity()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, recordActivity))
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, logout, navigate])

  useEffect(() => {
    if (user?.role !== 'admin') return
    let cancelled = false
    const seenKey = `f2c_admin_alert_seen_v1:${user.id}`
    let seenIds = new Set<string>()
    try {
      const saved = JSON.parse(window.localStorage.getItem(seenKey) ?? '[]') as string[]
      if (Array.isArray(saved)) seenIds = new Set(saved)
    } catch {
      seenIds = new Set()
    }

    const pollAlerts = async () => {
      const alerts = await apiBridge.getAdminNotifications()
      if (cancelled) return
      setAdminAlerts(alerts)
      let seenChanged = false
      for (const alert of alerts) {
        if (seenIds.has(alert.id)) continue
        seenIds.add(alert.id)
        seenChanged = true
        void sendAppNotification({
          title: alert.title,
          body: alert.body,
          tag: `admin-${alert.id}`,
          url: '/portal/dashboard',
        })
      }
      if (seenChanged) {
        try {
          window.localStorage.setItem(seenKey, JSON.stringify([...seenIds].slice(-100)))
        } catch {
          // The in-app alert list remains available without local storage.
        }
      }
    }

    void pollAlerts()
    // Efficient 60s fallback poll (pauses when tab is hidden since SSE delivers real-time events)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void pollAlerts()
    }, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [user?.id, user?.role])

  if (!user) return null

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      hasPermission(item.permission) &&
      !(user.role === 'pharmacist' && ['/portal/reception', '/portal/laboratory'].includes(item.to)),
  )

  const handleLogout = (reason: 'break' | 'end' = 'end') => {
    logout(reason)
    setShowSignOutOptions(false)
    navigate('/login', { replace: true })
  }

  const handleReadAdminAlert = async (id: string) => {
    markNotifRead(id)
    const marked = await apiBridge.markAdminNotificationRead(id)
    if (marked) setAdminAlerts((alerts) => alerts.filter((alert) => alert.id !== id))
  }

  const readIdSet = useMemo(() => new Set(readIds), [readIds])

  const unifiedNotifications = useMemo(() => {
    const role = user?.role
    if (!role) return []
    const serverItems =
      role === 'admin'
        ? adminAlerts.map((a) => ({
            id: a.id,
            category: a.type === 'high_sale' ? 'pharmacy' : 'inventory',
            title: a.title,
            body: a.body,
            actor: 'Server Alert',
            createdAt: a.createdAt,
            isServerAlert: true,
            unread: !readIdSet.has(a.id),
          }))
        : []

    const localItems = activityFeed
      .filter((a) => isNotificationRelevantForRole(role, a.category))
      .map((a) => ({
        id: a.id,
        category: a.category,
        title: a.action,
        body: a.summary,
        actor: a.actorName,
        createdAt: a.createdAt,
        isServerAlert: false,
        unread: !readIdSet.has(a.id),
      }))

    return [...serverItems, ...localItems]
  }, [adminAlerts, activityFeed, readIdSet, user?.role])

  const unreadCount = useMemo(
    () => unifiedNotifications.reduce((acc, n) => acc + (n.unread ? 1 : 0), 0),
    [unifiedNotifications],
  )

  const visibleNotifications = useMemo(
    () =>
      notifFilter === 'unread'
        ? unifiedNotifications.filter((n) => n.unread)
        : unifiedNotifications,
    [unifiedNotifications, notifFilter],
  )

  return (
    <div className={`portal-shell${darkMode ? ' theme-dark' : ''}${themeGlow ? ' theme-glow' : ''}`}>
      {sidebarOpen && (
        <div
          className="portal-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={sidebarOpen ? 'portal-sidebar open' : 'portal-sidebar'}>
        <div className="portal-brand-head">
          <Link to="/" className="portal-brand-link">
            <span className="portal-logo-badge">
              <img src={fast2careLogo} alt="Fast2Care" width={36} height={28} />
            </span>
            <div>
              <strong>
                Fast<span>2</span>Care
              </strong>
              <small>KANO LIMS PORTAL</small>
            </div>
          </Link>
          <button
            type="button"
            className="portal-close-btn"
            aria-label="Close portal menu"
            onClick={() => setSidebarOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="portal-nav" aria-label="Portal navigation">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive ? 'portal-nav-link active' : 'portal-nav-link'
              }
              onClick={() => setSidebarOpen(false)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="portal-sidebar-foot">
          <div className="portal-user-chip">
            <div className="portal-avatar" aria-hidden="true">
              {user.fullName.charAt(0).toUpperCase()}
            </div>
            <div className="portal-user-meta">
              <strong>{user.fullName}</strong>
              <span>{ROLE_LABELS[user.role]}</span>
              {user.role === 'pharmacist' && (() => {
                const shift = getCurrentPharmacyShift(user.id)
                return shift ? (
                  <small>
                    Shift started {new Date(shift.startedAt).toLocaleTimeString('en-NG', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </small>
                ) : null
              })()}
            </div>
          </div>

          <div className="portal-foot-actions">
            <Link to="/" className="portal-foot-link">
              Public Site
            </Link>
            <button
              type="button"
              className="portal-signout-btn"
              onClick={() =>
                user.role === 'pharmacist' ? setShowSignOutOptions(true) : handleLogout('end')
              }
            >
              {user.role === 'pharmacist' ? 'Shift options' : 'Sign Out'}
            </button>
          </div>
        </div>
      </aside>

      <div className="portal-main-wrap">
        <header className="portal-topbar">
          <button
            type="button"
            className="portal-menu-btn"
            aria-label="Open portal menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Icon name="menu" />
          </button>

          <div className="portal-topbar-meta">
            <span className={isOnline ? 'portal-mode-pill' : 'portal-mode-pill offline'}>
              {syncing ? (
                <RefreshCw size={14} className="spin-icon" />
              ) : isOnline ? (
                <Wifi size={14} />
              ) : (
                <WifiOff size={14} />
              )}
              <span>
                {syncing
                  ? 'Syncing…'
                  : syncBadge ?? (isOnline ? 'Online' : 'Offline')}
              </span>
            </span>

            {notifState !== 'unsupported' && (
              <button
                type="button"
                className={
                  notifState === 'granted'
                    ? 'btn-portal-ghost accent topbar-notif-btn'
                    : 'btn-portal-ghost topbar-notif-btn'
                }
                title={
                  notifState === 'ios-needs-install'
                    ? 'On iPhone/iPad: tap Share -> Add to Home Screen to enable alerts'
                    : notifState === 'granted'
                      ? 'Push alerts are active (click to send test alert)'
                      : 'Turn on push alerts for Android, Windows, Mac & iOS'
                }
                onClick={async () => {
                  const next = await requestNotificationPermission()
                  setNotifState(next)
                }}
              >
                {notifState === 'granted' ? <BellRing size={14} /> : <Bell size={14} />}
                <span>
                  {notifState === 'granted'
                    ? 'Alerts On'
                    : notifState === 'ios-needs-install'
                      ? 'Add to Home (iOS)'
                      : 'Enable Alerts'}
                </span>
              </button>
            )}

            <button
              type="button"
              className="btn-portal-ghost admin-alert-trigger"
              aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              aria-expanded={showNotifDrawer}
              onClick={() => setShowNotifDrawer((open) => !open)}
            >
              {unreadCount > 0 ? <BellRing size={14} /> : <Bell size={14} />}
              <span>Notifications</span>
              {unreadCount > 0 && <em>{unreadCount > 99 ? '99+' : unreadCount}</em>}
            </button>

            <button
              type="button"
              className="btn-portal-ghost topbar-notif-btn"
              title="Test loud speaker alert sound"
              onClick={() => {
                unlockAudioContext()
                if (
                  user.role === 'lab_scientist' ||
                  user.role === 'lab_technician' ||
                  user.role === 'radiologist'
                ) {
                  playLabUrgentAlarmBurst()
                } else {
                  playOneShotChime('ready')
                }
              }}
            >
              <Volume2 size={14} />
              <span>Test Sound</span>
            </button>

            <button
              type="button"
              className="btn-portal-ghost topbar-notif-btn"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleDarkMode}
            >
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>

            <span className="portal-role-pill">{ROLE_LABELS[user.role]}</span>
          </div>
        </header>

        {activeAlarmCount > 0 && (
          <div className="lab-alarm-banner" role="alert">
            <div className="lab-alarm-left">
              <BellRing size={19} className="lab-alarm-bell" />
              <div>
                <strong>
                  {isRadiologistRole
                    ? `${pendingRadiologyCount} New Radiology Scan${pendingRadiologyCount === 1 ? '' : 's'} Waiting`
                    : isLabRole
                      ? `${pendingLabCount} New Lab Test${pendingLabCount === 1 ? '' : 's'} Waiting for Sample`
                      : `${activeAlarmCount} Pending Order${activeAlarmCount === 1 ? '' : 's'} (${pendingLabCount} Lab · ${pendingRadiologyCount} Radiology)`}
                </strong>
                <span>
                  {isRadiologistRole
                    ? 'Alarm continues until scan is marked started in Radiology.'
                    : 'Alarm continues until sample/scan is marked started.'}
                </span>
              </div>
            </div>
            <div className="lab-alarm-actions">
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => {
                  const next = !alarmMuted
                  setAlarmMuted(next)
                  setLabAlarmMuted(next)
                }}
              >
                {alarmMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>{alarmMuted ? 'Unmute Alarm' : 'Mute Alarm'}</span>
              </button>
              <Link
                to={
                  isRadiologistRole || (isAdminRole && pendingRadiologyCount > 0 && pendingLabCount === 0)
                    ? '/portal/radiology'
                    : '/portal/laboratory'
                }
                className="btn-create-order"
                style={{ minHeight: 34, fontSize: 12.5 }}
              >
                {isRadiologistRole ? 'Open Radiology Queue' : 'Open Lab Queue'}
              </Link>
            </div>
          </div>
        )}

        {readyAlert && (user.role === 'reception' || user.role === 'admin') && (
          <div className="lab-ready-banner" role="alert">
            <div className="lab-alarm-left">
              <BellRing size={19} />
              <div>
                <strong>{readyAlert.title}</strong>
                <span>{readyAlert.body}</span>
              </div>
            </div>
            <div className="lab-alarm-actions">
              {readyAlert.requestNumber && (
                <Link
                  to={`/verify/lab/${encodeURIComponent(readyAlert.requestNumber)}`}
                  className="btn-create-order"
                  style={{ minHeight: 38, fontSize: 13 }}
                >
                  View / Print Result
                </Link>
              )}
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => setReadyAlert(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="portal-content">{children}</main>
      </div>

      {showNotifDrawer && (
        <section className="admin-alert-popover portal-notif-drawer" aria-label="Notifications">
          <div className="admin-alert-popover-head">
            <div>
              <strong>Activity &amp; Notifications</strong>
              <span>{unreadCount} unread</span>
            </div>
            <div className="notif-head-actions">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="notif-mark-all-btn"
                  onClick={markAllNotifsRead}
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                className="notif-close-btn"
                onClick={() => setShowNotifDrawer(false)}
                aria-label="Close notifications"
              >
                ×
              </button>
            </div>
          </div>

          <div className="notif-drawer-tabs">
            <button
              type="button"
              className={notifFilter === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
              onClick={() => setNotifFilter('all')}
            >
              All ({unifiedNotifications.length})
            </button>
            <button
              type="button"
              className={notifFilter === 'unread' ? 'studio-cat-pill active' : 'studio-cat-pill'}
              onClick={() => setNotifFilter('unread')}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {visibleNotifications.length === 0 ? (
            <p className="admin-alert-empty">You’re all caught up.</p>
          ) : (
            <div className="admin-alert-list">
              {visibleNotifications.slice(0, 35).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.unread ? 'admin-alert-item unread' : 'admin-alert-item'}
                  onClick={() => {
                    if (item.isServerAlert) void handleReadAdminAlert(item.id)
                    else markNotifRead(item.id)
                  }}
                >
                  <div className="notif-item-top">
                    <span className="admin-alert-type stock">{item.category.toUpperCase()}</span>
                    {item.unread && <i className="notif-unread-dot" aria-hidden="true" />}
                  </div>
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                  <small>
                    {item.actor} ·{' '}
                    {new Date(item.createdAt).toLocaleTimeString('en-NG', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </small>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {liveToast && (
        <div
          className="live-notif-toast"
          role="status"
          onClick={() => {
            setLiveToast(null)
            setShowNotifDrawer(true)
          }}
        >
          <BellRing size={16} />
          <div>
            <strong>{liveToast.title}</strong>
            <span>{liveToast.body}</span>
          </div>
        </div>
      )}

      {showSignOutOptions && user.role === 'pharmacist' && (
        <div className="shift-signout-backdrop" role="presentation" onMouseDown={() => setShowSignOutOptions(false)}>
          <section
            className="shift-signout-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shift-signout-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="shift-signout-title">Leaving the pharmacy?</h2>
            <p>Choose what should happen to your shift.</p>
            <button type="button" className="shift-signout-choice" onClick={() => handleLogout('break')}>
              <strong>Log out for a break</strong>
              <span>Pause your shift and resume it when you return.</span>
            </button>
            <button type="button" className="shift-signout-choice end" onClick={() => handleLogout('end')}>
              <strong>End my shift</strong>
              <span>Close today’s shift and sign out.</span>
            </button>
            <button type="button" className="shift-signout-cancel" onClick={() => setShowSignOutOptions(false)}>
              Stay signed in
            </button>
          </section>
        </div>
      )}
    </div>
  )
}
