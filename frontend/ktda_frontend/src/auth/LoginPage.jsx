import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Brand from '../components/Brand.jsx'
import Icon from '../components/Icon.jsx'
import { useAuth } from './useAuth.jsx'

function LoginPage() {
  const { user, loading, sessionChecked, restoreSession, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!sessionChecked) void restoreSession()
  }, [restoreSession, sessionChecked])

  if (user) return <Navigate to="/workspace" replace />
  if (loading || !sessionChecked) {
    return <div className="screen-state"><span className="loading-dot" />Checking your session…</div>
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signIn({ username: username.trim(), password })
      navigate(location.state?.from?.pathname || '/workspace', { replace: true })
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in. Check your details and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <header className="login-header page-width">
        <Brand />
        <Link className="text-link" to="/">Back to home</Link>
      </header>
      <div className="login-layout">
        <section className="login-intro">
          <p className="eyebrow">Secure workspace</p>
          <h1>Good to have you back.</h1>
          <p>Sign in to view the supply-chain information available to your account.</p>
        </section>
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-heading">
            <h2>Sign in</h2>
            <p>Use your assigned KTDA platform account.</p>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field-label" htmlFor="username">Username or email</label>
          <input
            autoComplete="username"
            id="username"
            name="username"
            onChange={(event) => setUsername(event.target.value)}
            placeholder="you@example.com"
            required
            value={username}
          />
          <label className="field-label" htmlFor="password">Password</label>
          <div className="password-field">
            <input
              autoComplete="current-password"
              id="password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type={showPassword ? 'text' : 'password'}
              value={password}
            />
            <button
              className="password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPassword ? 'view-hide' : 'view-visible'} scale="s" />
            </button>
          </div>
          <button className="button button-primary login-submit" disabled={submitting} type="submit">
            {submitting ? 'Signing in…' : 'Sign in'}
            {!submitting && <Icon name="arrow-right" scale="s" />}
          </button>
          <p className="login-help">
            Demo accounts need a password set by an administrator before first use.
          </p>
        </form>
      </div>
    </main>
  )
}

export default LoginPage
