import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import './portal.css'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import { PortalLayout } from './layouts/PortalLayout'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AuditorPage } from './pages/AuditorPage'
import { ExpensesAndSuppliesPage } from './pages/ExpensesAndSuppliesPage'
import { LabStudioPage } from './pages/LabStudioPage'
import { LaboratoryPage } from './pages/LaboratoryPage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { PharmacyPage } from './pages/PharmacyPage'
import { PortalUsersPage } from './pages/PortalUsersPage'
import { ReceptionPage } from './pages/ReceptionPage'
import { TestDetailPage } from './pages/TestDetailPage'
import { VerifyLabPage } from './pages/VerifyLabPage'
import { getDefaultPortalRoute, type PermissionKey } from './types/lims'

const BOOT_START_MS = typeof performance !== 'undefined' ? performance.now() : 0
const MIN_LOADER_VISIBLE_MS = 680

function ProtectedRoute({
  permission,
  children,
}: {
  permission?: PermissionKey | readonly PermissionKey[]
  children: ReactNode
}) {
  const { user, hasPermission } = useAuth()
  if (!user) {
    return <Navigate to="/login" replace />
  }
  if (permission && !hasPermission(permission)) {
    return <Navigate to={getDefaultPortalRoute(user.role)} replace />
  }
  return <PortalLayout>{children}</PortalLayout>
}

function PortalIndexRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={getDefaultPortalRoute(user.role)} replace />
}

function App() {
  useEffect(() => {
    const loader = document.getElementById('f2c-boot-loader')
    if (!loader) return

    const elapsed =
      typeof performance !== 'undefined' ? performance.now() - BOOT_START_MS : MIN_LOADER_VISIBLE_MS
    const waitMs = Math.max(0, MIN_LOADER_VISIBLE_MS - elapsed)

    const fadeTimer = window.setTimeout(() => {
      loader.classList.add('is-exiting')
      loader.setAttribute('aria-hidden', 'true')
    }, waitMs)

    const removeTimer = window.setTimeout(() => {
      loader.remove()
    }, waitMs + 420)

    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(removeTimer)
    }
  }, [])

  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/tests/:slug" element={<TestDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify/lab/:id" element={<VerifyLabPage />} />
          <Route path="/portal" element={<PortalIndexRedirect />} />

          <Route
            path="/portal/dashboard"
            element={
              <ProtectedRoute permission="users.manage">
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/reception"
            element={
              <ProtectedRoute permission="reception.read">
                <ReceptionPage view="booking" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/reception/orders"
            element={
              <ProtectedRoute permission="reception.read">
                <ReceptionPage view="orders" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/laboratory"
            element={
              <ProtectedRoute permission={['lab.result', 'lab.read']}>
                <LaboratoryPage key="lab" department="lab" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/radiology"
            element={
              <ProtectedRoute permission={['radiology.result', 'radiology.read']}>
                <LaboratoryPage key="radiology" department="radiology" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/studio"
            element={
              <ProtectedRoute permission="lab.templates">
                <LabStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/pharmacy"
            element={
              <ProtectedRoute permission="pharmacy.read">
                <PharmacyPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/expenses"
            element={
              <ProtectedRoute permission="users.manage">
                <ExpensesAndSuppliesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/audit"
            element={
              <ProtectedRoute permission="audit.review">
                <AuditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/users"
            element={
              <ProtectedRoute permission="users.manage">
                <PortalUsersPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
