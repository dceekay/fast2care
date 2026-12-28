import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { DEMO_ACCOUNT_HINTS } from '../services/limsStore'
import { ROLE_LABELS, getDefaultPortalRoute } from '../types/lims'

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [showDemos, setShowDemos] = useState(true)

  useEffect(() => {
    if (user) {
      navigate(getDefaultPortalRoute(user.role), { replace: true })
    }
  }, [user, navigate])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    try {
      const signedIn = login(username, password, rememberMe)
      navigate(getDefaultPortalRoute(signedIn.role), { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    }
  }

  const handleQuickFill = (demoUser: string, demoPass: string) => {
    setUsername(demoUser)
    setPassword(demoPass)
    setError('')
  }

  return (
    <div className="login-page">
      <div className="login-shell">
        <Link to="/" className="login-back-link">
          <Icon name="arrow" className="flip-x" />
          <span>Back to Fast2Care website</span>
        </Link>

        <div className="login-card">
          <div className="login-brand">
            <span className="login-logo-box">
              <img src={fast2careLogo} alt="Fast2Care logo" width={54} height={42} />
            </span>
            <div>
              <h1>
                Fast<span>2</span>Care Staff Portal
              </h1>
              <p>Rijiyar Zaki · Laboratory, Reception &amp; Pharmacy</p>
            </div>
          </div>

          {error && (
            <div className="login-error" role="alert">
              <Icon name="shieldCheck" />
              <span>{error}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="f2c-username">Username</label>
              <input
                id="f2c-username"
                type="text"
                autoComplete="username"
                placeholder="e.g. scientist, reception, admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="f2c-password">Password</label>
              <div className="password-wrap">
                <input
                  id="f2c-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <label className="remember-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Keep me signed in on this device (5 days)</span>
            </label>

            <button type="submit" className="btn-login-submit">
              <span>Sign In to Portal</span>
              <Icon name="arrow" />
            </button>
          </form>

          {/* Local Demo Accounts Drawer */}
          <div className="demo-accounts-box">
            <button
              type="button"
              className="demo-toggle-btn"
              aria-expanded={showDemos}
              onClick={() => setShowDemos((prev) => !prev)}
            >
              <span>Demo Staff Accounts (5 Roles · Local Mode)</span>
              <span className="mono-num">{showDemos ? '−' : '+'}</span>
            </button>

            {showDemos && (
              <div className="demo-accounts-list">
                <p className="demo-note">
                  Tap any role below to fill credentials automatically (password:{' '}
                  <code className="mono-num">fast2care123</code>):
                </p>
                <div className="demo-pills-grid">
                  {DEMO_ACCOUNT_HINTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      className={
                        username.trim().toLowerCase() === acc.username
                          ? 'demo-account-pill active'
                          : 'demo-account-pill'
                      }
                      onClick={() => handleQuickFill(acc.username, acc.password)}
                    >
                      <strong>{ROLE_LABELS[acc.role]}</strong>
                      <span className="mono-num">@{acc.username}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
