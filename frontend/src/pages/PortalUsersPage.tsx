import { useState, type FormEvent } from 'react'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { limsStore } from '../services/limsStore'
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  type PermissionKey,
  type StaffRole,
  type StaffUser,
} from '../types/lims'

const ROLES: readonly StaffRole[] = [
  'admin',
  'reception',
  'lab_scientist',
  'lab_technician',
  'radiologist',
  'pharmacist',
  'auditor',
] as const

export function PortalUsersPage() {
  const { user: currentUser, refreshUser } = useAuth()
  const [users, setUsers] = useState<StaffUser[]>(() => limsStore.listUsers())
  const [editingId, setEditingId] = useState<string | null>(null)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<StaffRole>('lab_scientist')
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const reload = () => {
    setUsers(limsStore.listUsers())
    refreshUser()
  }

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormMsg(null)
    setConfirmConfig({
      tone: 'confirm',
      title: 'Are you sure you want to create this staff account?',
      message: 'This person will be able to sign into their assigned Fast2Care department.',
      details: [
        { label: 'Full Name', value: fullName.trim() || username.trim() },
        { label: 'Username', value: `@${username.trim().toLowerCase()}` },
        { label: 'Role', value: ROLE_LABELS[role], highlight: true },
      ],
      confirmLabel: 'Yes, Create Account',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        try {
          limsStore.createUser({ username, password, fullName, phone, role })
          setConfirmConfig(null)
          setUsername('')
          setPassword('')
          setFullName('')
          setPhone('')
          setFormMsg({ type: 'ok', text: 'Staff account created successfully.' })
          reload()
        } catch (err) {
          setConfirmConfig(null)
          setFormMsg({
            type: 'err',
            text: err instanceof Error ? err.message : 'Could not create staff account.',
          })
        }
      },
    })
  }

  const handleToggleActive = (target: StaffUser) => {
    if (target.id === currentUser?.id) return
    const disabling = target.isActive
    setConfirmConfig({
      tone: disabling ? 'danger' : 'success',
      title: disabling
        ? `Are you sure you want to disable ${target.fullName}?`
        : `Are you sure you want to re-enable ${target.fullName}?`,
      message: disabling
        ? 'They will no longer be able to sign into Fast2Care until re-enabled.'
        : 'They will regain access to their assigned Fast2Care role.',
      details: [
        { label: 'Username', value: `@${target.username}` },
        { label: 'Role', value: ROLE_LABELS[target.role] },
      ],
      confirmLabel: disabling ? 'Yes, Disable Account' : 'Yes, Enable Account',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        limsStore.updateUser(target.id, { isActive: !target.isActive })
        setConfirmConfig(null)
        reload()
      },
    })
  }

  const handleRoleChange = (target: StaffUser, nextRole: StaffRole) => {
    setConfirmConfig({
      tone: 'warning',
      title: `Change ${target.fullName}'s role?`,
      message: 'Their portal access permissions will switch to the new role preset immediately.',
      details: [
        { label: 'Current Role', value: ROLE_LABELS[target.role] },
        { label: 'New Role', value: ROLE_LABELS[nextRole], highlight: true },
      ],
      confirmLabel: 'Yes, Change Role',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        limsStore.updateUser(target.id, {
          role: nextRole,
          permissions: [...DEFAULT_ROLE_PERMISSIONS[nextRole]],
        })
        setConfirmConfig(null)
        reload()
      },
    })
  }

  const handleTogglePermission = (target: StaffUser, perm: PermissionKey) => {
    const has = target.permissions.includes(perm)
    const next = has
      ? target.permissions.filter((p) => p !== perm)
      : [...target.permissions, perm]
    limsStore.updateUser(target.id, { permissions: next })
    reload()
  }

  return (
    <div className="portal-page">
      <div className="portal-page-header">
        <div>
          <p className="portal-kicker">ROLE-BASED ACCESS CONTROL (RBAC)</p>
          <h1>Staff Accounts &amp; Permissions</h1>
          <p className="portal-sub">
            Manage who can register patients, enter bench results, sign final MLS reports, edit
            templates, or access the pharmacy counter.
          </p>
        </div>
      </div>

      <div className="portal-two-col">
        {/* Left: Staff List & Per-Permission RBAC Editor */}
        <div className="portal-card">
          <h2>Active Staff Directory ({users.length})</h2>
          <div className="staff-list">
            {users.map((staff) => {
              const isSelf = staff.id === currentUser?.id
              const isExpanded = editingId === staff.id
              return (
                <div key={staff.id} className="staff-row-card">
                  <div className="staff-row-top">
                    <div>
                      <strong>{staff.fullName}</strong>
                      <div className="staff-meta-line">
                        <span className="mono-num">@{staff.username}</span>
                        <span>·</span>
                        <span>{ROLE_LABELS[staff.role]}</span>
                        <span>·</span>
                        <span className={staff.isActive ? 'status-on' : 'status-off'}>
                          {staff.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                    </div>

                    <div className="staff-row-actions">
                      <button
                        type="button"
                        className="btn-portal-ghost"
                        onClick={() => setEditingId(isExpanded ? null : staff.id)}
                      >
                        {isExpanded ? 'Done' : 'Permissions'}
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          className="btn-portal-ghost"
                          onClick={() => handleToggleActive(staff)}
                        >
                          {staff.isActive ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="staff-perm-drawer">
                      <div className="role-select-row">
                        <label htmlFor={`role-${staff.id}`}>Role Preset:</label>
                        <select
                          id={`role-${staff.id}`}
                          value={staff.role}
                          onChange={(e) =>
                            handleRoleChange(staff, e.target.value as StaffRole)
                          }
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="perm-check-grid">
                        {ALL_PERMISSIONS.map((perm) => {
                          const checked = staff.permissions.includes(perm.key)
                          return (
                            <label key={perm.key} className="perm-check-item">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleTogglePermission(staff, perm.key)}
                              />
                              <div>
                                <strong>{perm.label}</strong>
                                <span className="mono-num">{perm.key}</span>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Right: Add New Staff Account */}
        <div className="portal-card">
          <h2>Add Staff Account</h2>
          {formMsg && (
            <div className={formMsg.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'}>
              <Icon name={formMsg.type === 'ok' ? 'check' : 'shieldCheck'} />
              <span>{formMsg.text}</span>
            </div>
          )}

          <form className="portal-form" onSubmit={handleCreate}>
            <div className="form-field">
              <label htmlFor="new-fullname">Full Name</label>
              <input
                id="new-fullname"
                type="text"
                placeholder="e.g. MLS Hauwa Garba"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="new-username">Username</label>
              <input
                id="new-username"
                type="text"
                placeholder="e.g. hauwa"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="new-password">Temporary Password</label>
              <input
                id="new-password"
                type="password"
                placeholder="Min. 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="new-phone">Phone Number</label>
              <input
                id="new-phone"
                type="tel"
                placeholder="080..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="new-role">Staff Role</label>
              <select
                id="new-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <button type="submit" className="btn-login-submit">
              <Icon name="plus" />
              <span>Create Staff Account</span>
            </button>
          </form>
        </div>
      </div>
      <SweetConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />
    </div>
  )
}
