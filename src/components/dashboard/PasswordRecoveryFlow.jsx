import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Mail,
  Lock,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react'

const RESEND_COOLDOWN_SEC = 60

function buildRecoveryRedirectUrl(role) {
  const basePath = (import.meta.env.BASE_URL || '/zyaevon/').replace(/\/$/, '')
  if (role === 'admin') {
    return `${window.location.origin}${basePath}/admin?recovery=admin`
  }
  return `${window.location.origin}${basePath}/?recovery=${role}`
}

export default function PasswordRecoveryFlow({
  role = 'user', // 'user' | 'organizer' | 'admin'
  initialEmail = '',
  initialStep = 'email', // 'email' | 'sent' | 'reset' | 'success'
  initialError = '',
  minPasswordLength = role === 'user' ? 6 : 8,
  onRecoverySessionChange,
  onComplete,
  onCancel,
  showToast,
}) {
  const [step, setStep] = useState(initialStep)
  const [email, setEmail] = useState(() => initialEmail.trim())
  const [verified, setVerified] = useState(false)
  const [checkingSession, setCheckingSession] = useState(initialStep === 'reset')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState(initialError)
  const [infoMsg, setInfoMsg] = useState('')
  const [resendWait, setResendWait] = useState(0)

  // Verify recovery session when arriving from a Supabase recovery email link
  useEffect(() => {
    if (step !== 'reset') return undefined

    let active = true

    async function verifyRecoverySession() {
      if (!supabase) {
        await Promise.resolve()
        if (active) {
          setCheckingSession(false)
          setVerified(false)
          setErrorMsg('Authentication service is unavailable.')
          setStep('email')
        }
        return
      }

      onRecoverySessionChange?.(true)

      try {
        const { data, error } = await supabase.auth.getSession()
        if (!active) return

        if (error || !data?.session?.user) {
          onRecoverySessionChange?.(false)
          setVerified(false)
          setErrorMsg('Your recovery link is invalid or has expired. Please request a new recovery link.')
          setStep('email')
        } else {
          const recoveredEmail = data.session.user.email || ''
          if (recoveredEmail) setEmail(recoveredEmail)
          setVerified(true)
          setErrorMsg('')
          setInfoMsg('Recovery link verified. Enter your new password below.')
        }
      } catch {
        if (active) {
          onRecoverySessionChange?.(false)
          setVerified(false)
          setErrorMsg('Could not verify your recovery link. Please request a new one.')
          setStep('email')
        }
      } finally {
        if (active) setCheckingSession(false)
      }
    }

    verifyRecoverySession()

    return () => {
      active = false
    }
  }, [step, onRecoverySessionChange])

  // Resend cooldown timer
  useEffect(() => {
    if (resendWait <= 0) return undefined
    const timer = setTimeout(() => {
      setResendWait((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearTimeout(timer)
  }, [resendWait])

  // Automatic redirect to login screen after success
  useEffect(() => {
    if (step !== 'success') return undefined
    const timer = setTimeout(() => {
      onComplete?.(email.trim().toLowerCase())
    }, 2200)
    return () => clearTimeout(timer)
  }, [step, email, onComplete])

  const roleLabel =
    role === 'admin'
      ? 'Super Admin'
      : role === 'organizer'
        ? 'Organizer'
        : 'User Dashboard'

  const sendRecoveryLink = async (targetEmail, isResend = false) => {
    const cleanEmail = targetEmail.trim().toLowerCase()
    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    if (!supabase) {
      setErrorMsg('Authentication service is unavailable.')
      return
    }
    if (resendWait > 0) {
      setErrorMsg(`Please wait ${resendWait}s before requesting another link.`)
      return
    }

    setLoading(true)
    setErrorMsg('')
    setInfoMsg('')

    try {
      try {
        sessionStorage.setItem('zy_recovery_role', role)
      } catch {
        // Ignore storage errors
      }

      const redirectTo = buildRecoveryRedirectUrl(role)
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      })

      if (error) {
        const isRateLimit =
          error.status === 429 ||
          /rate|limit|security purposes|too many|seconds/i.test(error.message || '')
        if (isRateLimit) {
          setResendWait(RESEND_COOLDOWN_SEC)
          setErrorMsg('Please wait before requesting another recovery email.')
          return
        }
      }

      // Generic confirmation to prevent email-account enumeration
      setEmail(cleanEmail)
      setResendWait(RESEND_COOLDOWN_SEC)
      setInfoMsg(
        isResend
          ? 'If an account exists for that email, a new recovery link has been sent.'
          : 'If an account exists for that email, a password recovery link has been sent. Open the link in your email to set a new password.'
      )
      setStep('sent')
      if (showToast) {
        showToast('Recovery email requested. Check your inbox.')
      }
    } catch {
      setErrorMsg('Unable to process request right now. Please try again shortly.')
    } finally {
      setLoading(false)
    }
  }

  const handleStep1Submit = async (e) => {
    e.preventDefault()
    await sendRecoveryLink(email, false)
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (!verified) {
      setErrorMsg('Please open a valid recovery link from your email first.')
      setStep('email')
      return
    }
    if (!newPassword || newPassword.length < minPasswordLength) {
      setErrorMsg(`Password must be at least ${minPasswordLength} characters.`)
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter both fields.')
      return
    }
    if (!supabase) {
      setErrorMsg('Authentication service is unavailable.')
      return
    }

    setLoading(true)
    setErrorMsg('')

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) {
        setErrorMsg(error.message || 'Could not update password. Please request a new recovery link.')
        return
      }

      // Clear sensitive inputs and end temporary recovery session before returning to login
      setNewPassword('')
      setConfirmPassword('')
      try {
        sessionStorage.removeItem('zy_recovery_role')
      } catch {
        // Ignore storage errors
      }
      await supabase.auth.signOut()
      onRecoverySessionChange?.(false)
      setVerified(false)
      setStep('success')
      if (showToast) {
        showToast('Password changed successfully.')
      }
    } catch {
      setErrorMsg('Failed to update password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleCancelFlow = async () => {
    if (verified && supabase) {
      try {
        await supabase.auth.signOut()
      } catch {
        // Ignore signOut cleanup error
      }
    }
    try {
      sessionStorage.removeItem('zy_recovery_role')
    } catch {
      // Ignore storage errors
    }
    onRecoverySessionChange?.(false)
    setNewPassword('')
    setConfirmPassword('')
    onCancel?.()
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyRound size={16} color="var(--brand-gold)" />
          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
            {roleLabel} Password Recovery
          </span>
        </div>
        {step !== 'success' && (
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {step === 'email' ? 'Step 1 of 3' : step === 'sent' ? 'Step 2 of 3' : 'Step 3 of 3'}
          </span>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '9px 12px',
            borderRadius: 6,
            background: 'rgba(220,84,84,0.15)',
            border: '1px solid var(--danger)',
            color: 'var(--danger)',
            fontSize: 12.5,
            marginBottom: 14,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
          }}
        >
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && step !== 'success' && (
        <div
          role="status"
          style={{
            padding: '9px 12px',
            borderRadius: 6,
            background: 'rgba(34,160,107,0.12)',
            border: '1px solid rgba(34,160,107,0.4)',
            color: 'var(--success)',
            fontSize: 12.5,
            marginBottom: 14,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
          }}
        >
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{infoMsg}</span>
        </div>
      )}

      {step === 'email' && (
        <form onSubmit={handleStep1Submit}>
          <div className="dash-form-group">
            <label className="dash-label" htmlFor={`rec-email-${role}`}>
              Registered Email Address
            </label>
            <input
              id={`rec-email-${role}`}
              type="email"
              className="dash-input"
              autoComplete="email"
              placeholder="Enter your registered email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          <button
            type="submit"
            className="dash-btn dash-btn-primary"
            style={{ width: '100%', marginTop: 8 }}
            disabled={loading}
          >
            <Mail size={15} />
            <span>{loading ? 'Sending Recovery Link...' : 'Send Recovery Link'}</span>
          </button>

          <button
            type="button"
            className="dash-btn dash-btn-secondary"
            style={{ width: '100%', marginTop: 8 }}
            onClick={handleCancelFlow}
            disabled={loading}
          >
            <ArrowLeft size={15} />
            <span>Back to Sign In</span>
          </button>
        </form>
      )}

      {step === 'sent' && (
        <div>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Click the password reset link sent to <b style={{ color: 'var(--text-primary)' }}>{email}</b>. It will bring you directly back here to choose a new password.
          </p>

          <div
            style={{
              display: 'flex',
              gap: 8,
              marginTop: 10,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="dash-btn dash-btn-secondary dash-btn-sm"
              style={{ flex: 1, minWidth: 130 }}
              onClick={() => sendRecoveryLink(email, true)}
              disabled={loading || resendWait > 0}
            >
              <RefreshCw size={13} />
              <span>{resendWait > 0 ? `Resend (${resendWait}s)` : 'Resend Link'}</span>
            </button>
            <button
              type="button"
              className="dash-btn dash-btn-secondary dash-btn-sm"
              style={{ flex: 1, minWidth: 120 }}
              onClick={() => {
                setStep('email')
                setErrorMsg('')
                setInfoMsg('')
              }}
              disabled={loading}
            >
              Change Email
            </button>
          </div>

          <button
            type="button"
            className="dash-btn dash-btn-secondary"
            style={{ width: '100%', marginTop: 10 }}
            onClick={handleCancelFlow}
            disabled={loading}
          >
            <ArrowLeft size={15} />
            <span>Back to Sign In</span>
          </button>
        </div>
      )}

      {step === 'reset' && (
        checkingSession ? (
          <div className="dash-loading-wrap" style={{ padding: '24px 0' }}>
            <span>Verifying recovery link...</span>
          </div>
        ) : verified ? (
          <form onSubmit={handleChangePassword}>
            <div className="dash-form-group">
              <label className="dash-label" htmlFor={`rec-pass-${role}`}>
                New Password (min. {minPasswordLength} characters)
              </label>
              <input
                id={`rec-pass-${role}`}
                type="password"
                autoComplete="new-password"
                className="dash-input"
                placeholder="Enter new password"
                minLength={minPasswordLength}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="dash-form-group">
              <label className="dash-label" htmlFor={`rec-confirm-${role}`}>
                Confirm New Password
              </label>
              <input
                id={`rec-confirm-${role}`}
                type="password"
                autoComplete="new-password"
                className="dash-input"
                placeholder="Re-enter new password"
                minLength={minPasswordLength}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="dash-btn dash-btn-primary"
              style={{ width: '100%', marginTop: 8 }}
              disabled={loading}
            >
              <Lock size={15} />
              <span>{loading ? 'Updating Password...' : 'Update Password'}</span>
            </button>

            <button
              type="button"
              className="dash-btn dash-btn-secondary"
              style={{ width: '100%', marginTop: 8 }}
              onClick={handleCancelFlow}
              disabled={loading}
            >
              Cancel
            </button>
          </form>
        ) : null
      )}

      {step === 'success' && (
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: 'rgba(34,160,107,0.15)',
              border: '1px solid rgba(34,160,107,0.4)',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
            }}
          >
            <CheckCircle2 size={24} />
          </div>
          <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
            Password changed successfully.
          </h3>
          <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Redirecting you to the {roleLabel} sign-in screen...
          </p>
          <button
            type="button"
            className="dash-btn dash-btn-primary"
            style={{ width: '100%' }}
            onClick={() => onComplete?.(email.trim().toLowerCase())}
          >
            Continue to Sign In
          </button>
        </div>
      )}
    </div>
  )
}
