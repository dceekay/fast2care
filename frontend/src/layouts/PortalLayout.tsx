import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, BellRing, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { Bell, BellRing, Moon, RefreshCw, Sun, Wifi, WifiOff } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon, type IconName } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { apiBridge } from '../services/apiBridge'
import {
  getNotificationSupport,
  requestNotificationPermission,
  sendAppNotification,
  type NotificationSupportState,
} from '../services/notifications'
import { pharmacyDb } from '../services/pharmacyDb'
import { ROLE_LABELS, type PermissionKey } from '../types/lims'

type PortalNavItem = {
  to: string
  label: string
  icon: IconName
  permission: PermissionKey | readonly PermissionKey[]
}

const NAV_ITEMS: readonly PortalNavItem[] = [
  { to: '/portal/dashboard', label: 'Dashboard', icon: 'layers', permission: 'users.manage' },
  { to: '/portal/reception', label: 'Reception', icon: 'building', permission: 'reception.read' },
  {
    to: '/portal/laboratory',
    label: 'Laboratory',
    icon: 'test',
    permission: ['lab.result', 'lab.read'],
  },
  { to: '/portal/studio', label: 'Lab Studio', icon: 'spark', permission: 'lab.templates' },
  { to: '/portal/pharmacy', label: 'Pharmacy', icon: 'pill', permission: 'pharmacy.read' },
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
  const syncingRef = useRef(false)

  const toggleDarkMode = () => {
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

      if (!force && canSyncPharmacy) {
        try {
          const pending = await pharmacyDb.getPendingOutboxCount()
          if (pending === 0) return
        } catch {
          return
        }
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

  if (!user) return null

  const visibleItems = NAV_ITEMS.filter((item) => hasPermission(item.permission))

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="portal-shell">
      <div className={darkMode ? 'portal-shell theme-dark' : 'portal-shell'}>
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
              </div>
            </div>

            <div className="portal-foot-actions">
              <Link to="/" className="portal-foot-link">
                Public Site
              </Link>
              <button type="button" className="portal-signout-btn" onClick={handleLogout}>
                Sign Out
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
                    ? 'Syncing to Server…'
                    : syncBadge ??
                    (isOnline
                      ? 'Online · Auto-Sync On'
                      : 'Offline · Saving on Device')}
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

          <main className="portal-content">{children}</main>
        </div>
      </div>
      )
}
