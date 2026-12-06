import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth.jsx'

function ProtectedRoute({ children }) {
  const { user, loading, sessionChecked, sessionError, restoreSession } = useAuth()
  const location = useLocation()

  useEffect(() => {
    if (!sessionChecked) void restoreSession()
  }, [restoreSession, sessionChecked])

  if (loading || !sessionChecked) {
    return <div className="screen-state"><span className="loading-dot" />Checking your session…</div>
  }

  if (sessionError) {
    return (
      <div className="screen-state state-error">
        <p>We couldn’t connect to the platform.</p>
        <span>{sessionError}</span>
        <button className="button button-outline" onClick={() => restoreSession({ force: true })} type="button">Try again</button>
      </div>
    )
  }

  return user ? children : <Navigate to="/login" replace state={{ from: location }} />
}

export default ProtectedRoute
