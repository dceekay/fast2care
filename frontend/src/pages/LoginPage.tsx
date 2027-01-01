import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon } from '../components/ui/Icon'
import { StatutoryWarning } from '../components/ui/StatutoryWarning'
import { useAuth } from '../context/useAuth'
import { DEMO_ACCOUNT_HINTS, limsStore } from '../services/limsStore'
import { ROLE_LABELS, getDefaultPortalRoute } from '../types/lims'

const LOCKOUT_STORAGE_KEY = 'f2c_login_guard_v1'
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_DURATION_MS = 60_000

type LoginGuardState = {
  fails: number
  lockedUntil: number
}

function readGuardState(): LoginGuardState {
  try {
    const raw = window.sessionStorage.getItem(LOCKOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LoginGuardState>
      return {
        fails: typeof parsed.fails === 'number' ? parsed.fails : 0,
        lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0,
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { fails: 0, lockedUntil: 0 }
}

function writeGuardState(state: LoginGuardState) {
  try {
    window.sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage errors
  }
}

function makeMathChallenge() {
  const a = 2 + Math.floor(Math.random() * 7)
  const b = 1 + Math.floor(Math.random() * 6)
  return { a, b, answer: a + b }
}

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [showDemos, setShowDemos] = useState(false)

  // Layered Anti-Bot Protection state
  const formLoadedAtRef = useRef<number>(Date.now())
  const [honeypot, setHoneypot] = useState('')
  const [humanVerified, setHumanVerified] = useState(false)
  const [challenge, setChallenge] = useState(() => makeMathChallenge())
  const [challengeInput, setChallengeInput] = useState('')
  const [guard, setGuard] = useState<LoginGuardState>(() => readGuardState())
  const [nowTs, setNowTs] = useState(() => Date.now())

  const remainingLockSec = Math.max(0, Math.ceil((guard.lockedUntil - nowTs) / 1000))
  const needsMathChallenge = guard.fails >= 2

  useEffect(() => {
    if (user) {
      navigate(getDefaultPortalRoute(user.role), { replace: true })
    }
  }, [user, navigate])

  useEffect(() => {
    if (guard.lockedUntil <= Date.now()) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNowTs(current)
      if (current >= guard.lockedUntil) {
        const reset = { fails: 0, lockedUntil: 0 }
        setGuard(reset)
        writeGuardState(reset)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [guard.lockedUntil])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    const now = Date.now()
    if (guard.lockedUntil > now) {
      setError(`Too many failed attempts. Please wait ${Math.ceil((guard.lockedUntil - now) / 1000)}s before trying again.`)
      return
    }

    // 1. Honeypot trap & rapid automated submission check
    const elapsedMs = now - formLoadedAtRef.current
    if (honeypot.trim().length > 0 || elapsedMs < 600) {
      limsStore.logActivity({
        category: 'auth',
        severity: 'flag',
        actorName: username.trim() || 'Unknown Bot',
        actorRole: 'unknown',
        action: 'Automated Bot Blocked',
        summary: `Blocked suspected automated login attempt (${honeypot.trim() ? 'honeypot triggered' : `${elapsedMs}ms submit`}).`,
      })
      setError('Automated sign-in attempt blocked by Fast2Care security.')
      return
    }

    // 2. Interactive human verification
    if (!humanVerified) {
      setError('Please complete the human verification check before signing in.')
      return
    }

    // 3. Escalated math check after 2+ failed attempts
    if (needsMathChallenge && Number(challengeInput.trim()) !== challenge.answer) {
      setError('Security math check did not match. Please try again.')
      setChallenge(makeMathChallenge())
      setChallengeInput('')
      return
    }

    try {
      const signedIn = login(username, password, rememberMe)
      const reset = { fails: 0, lockedUntil: 0 }
      setGuard(reset)
      writeGuardState(reset)
      navigate(getDefaultPortalRoute(signedIn.role), { replace: true })
    } catch (err) {
      const nextFails = guard.fails + 1
      const lockedUntil = nextFails >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0
      const nextGuard = { fails: nextFails, lockedUntil }
      setGuard(nextGuard)
      setNowTs(Date.now())
      writeGuardState(nextGuard)
      if (nextFails >= 2) {
        setChallenge(makeMathChallenge())
        setChallengeInput('')
      }
      setError(
        lockedUntil > 0
          ? 'Too many failed sign-in attempts. Access paused for 60 seconds.'
          : err instanceof Error
            ? err.message
            : 'Unable to sign in.',
      )
    }
  }

  const handleQuickFill = (demoUser: string, demoPass: string) => {
    setUsername(demoUser)
    setPassword(demoPass)
    setHumanVerified(true)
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
              <p>Rijiyar Zaki · Laboratory, Radiology &amp; Pharmacy</p>
            </div>
          </div>

          {error && (
            <div className="login-error" role="alert">
              <Icon name="shieldCheck" />
              <span>{error}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            {/* Invisible Anti-Bot Honeypot Trap */}
            <div className="antibot-honeypot" aria-hidden="true">
              <label htmlFor="f2c-company-fax">Company Fax</label>
              <input
                id="f2c-company-fax"
                name="company_fax"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="f2c-username">Username</label>
              <input
                id="f2c-username"
                type="text"
                autoComplete="username"
                placeholder="e.g. scientist, radiologist, reception, admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={remainingLockSec > 0}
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
                  disabled={remainingLockSec > 0}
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

            {/* Interactive Anti-Bot Human Verification */}
            <div className={`antibot-box${humanVerified ? ' verified' : ''}`}>
              <button
                type="button"
                className="antibot-check-btn"
                aria-pressed={humanVerified}
                disabled={remainingLockSec > 0}
                onClick={() => {
                  setHumanVerified((prev) => !prev)
                  setError('')
                }}
              >
                <span className={`antibot-checkbox${humanVerified ? ' checked' : ''}`}>
                  {humanVerified && <CheckCircle2 size={15} />}
                </span>
                <span className="antibot-label">
                  <strong>{humanVerified ? 'Verified Human Staff' : 'Verify I am authorized staff'}</strong>
                  <small>Fast2Care Anti-Bot Shield</small>
                </span>
                <ShieldCheck size={17} className="antibot-shield-icon" aria-hidden="true" />
              </button>

              {needsMathChallenge && (
                <div className="antibot-math-row">
                  <label htmlFor="f2c-bot-math">
                    Extra check: What is <strong>{challenge.a} + {challenge.b}</strong>?
                  </label>
                  <input
                    id="f2c-bot-math"
                    type="number"
                    inputMode="numeric"
                    placeholder="Answer"
                    value={challengeInput}
                    onChange={(e) => setChallengeInput(e.target.value)}
                    disabled={remainingLockSec > 0}
                    required
                  />
                </div>
              )}
            </div>

            <label className="remember-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Keep me signed in on this device (5 days)</span>
            </label>

            <button
              type="submit"
              className="btn-login-submit"
              disabled={remainingLockSec > 0}
            >
              <span>
                {remainingLockSec > 0
                  ? `Locked (${remainingLockSec}s)`
                  : 'Sign In to Portal'}
              </span>
              <Icon name="arrow" />
            </button>
          </form>

          {/* Folded & Expandable Statutory Warning */}
          <div className="login-statutory-wrap">
            <StatutoryWarning variant="light" />
          </div>

          {/* Local Demo Accounts Drawer */}
          <div className="demo-accounts-box">
            <button
              type="button"
              className="demo-toggle-btn"
              aria-expanded={showDemos}
              onClick={() => setShowDemos((prev) => !prev)}
            >
              <span>Demo Staff Accounts ({DEMO_ACCOUNT_HINTS.length} Roles · Local Mode)</span>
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
