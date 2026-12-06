import { useCallback, useMemo, useRef, useState } from 'react'
import { getCurrentUser, login as loginRequest, logout as logoutRequest } from './api.jsx'
import AuthContext from './auth-context.jsx'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(false)
  const [sessionChecked, setSessionChecked] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const sessionCheck = useRef(null)

  const restoreSession = useCallback(async ({ force = false } = {}) => {
    if (sessionCheck.current) return sessionCheck.current
    if (sessionChecked && !force) return user

    setLoading(true)
    setSessionError('')
    const check = (async () => {
      try {
        const currentUser = await getCurrentUser()
        setUser(currentUser)
        return currentUser
      } catch (error) {
        if (error.status === 401) {
          setUser(null)
        } else {
          setSessionError(error.message)
        }
        return null
      } finally {
        setSessionChecked(true)
        setLoading(false)
        sessionCheck.current = null
      }
    })()
    sessionCheck.current = check
    return check
  }, [sessionChecked, user])

  const signIn = useCallback(async (credentials) => {
    const signedInUser = await loginRequest(credentials)
    setUser(signedInUser)
    setSessionChecked(true)
    setSessionError('')
    return signedInUser
  }, [])

  const signOut = useCallback(async () => {
    await logoutRequest()
    setUser(null)
    setSessionChecked(true)
  }, [])

  const value = useMemo(
    () => ({ user, loading, sessionChecked, sessionError, signIn, signOut, restoreSession }),
    [user, loading, sessionChecked, sessionError, signIn, signOut, restoreSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
