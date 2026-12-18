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
const MAX_VERIFY_ATTEMPTS = 5
const LOCKOUT_COOLDOWN_SEC = 60

export default function PasswordRecoveryFlow({
  role = 'user', // 'user' | 'organizer' | 'admin'
  initialEmail = '',
  minPasswordLength = role === 'user' ? 6 : 8,
  onRecoverySessionChange,
  onComplete,
  onCancel,
  showToast,
}) {
  const [step, setStep] = useState('email') // 'email' | 'verify' | 'reset' | 'success'
  const [email, setEmail] = useState(() => initialEmail.trim())
  const [otpCode, setOtpCode] = useState('')
  const [verified, setVerified] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [infoMsg, setInfoMsg] = useState('')

  const [resendWait, setResendWait] = useState(0)
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockWait, setLockWait] = useState(0)

  // Resend cooldown timer
  useEffect(() => {
    if (resendWait <= 0) return undefined
    const timer = setTimeout(() => {
      setResendWait((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearTimeout(timer)
  }, [resendWait])

  // Failed attempt lockout timer
  useEffect(() => {
    if (lockWait <= 0) return undefined
    const timer = setTimeout(() => {
      setLockWait((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearTimeout(timer)
  }, [lockWait])

  // Automatic redirect to login screen after Step 5 success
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
        : 'Student Portal'

  const sendRecoveryCode = async (targetEmail, isResend = false) => {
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
      setErrorMsg(`Please wait ${resendWait}s before requesting another code.`)
      return
    }

    setLoading(true)
    setErrorMsg('')
    setInfoMsg('')

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail)
      if (error) {
        const isRateLimit =
          error.status === 429 ||
          /rate|limit|security purposes|too many|seconds/i.test(error.message || '')
        if (isRateLimit) {
          setResendWait(RESEND_COOLDOWN_SEC)
          setErrorMsg('Please wait before requesting another verification code.')
          return
        }
      }

      // Generic confirmation to prevent email-account enumeration
      setEmail(cleanEmail)
      setOtpCode('')
      setFailedAttempts(0)
      setLockWait(0)
      setResendWait(RESEND_COOLDOWN_SEC)
      setInfoMsg(
        isResend
          ? 'If an account exists for that email, a new verification code has been sent.'
          : 'If an account exists for that email, a recovery verification code has been sent. Check your inbox and spam folder.'
      )
      setStep('verify')
      if (showToast) {
        showToast('Recovery request submitted. Check your inbox.')
      }
    } catch {
      setErrorMsg('Unable to process request right now. Please try again shortly.')
    } finally {
      setLoading(false)
    }
  }

  const handleStep1Submit = async (e) => {
    e.preventDefault()
    await sendRecoveryCode(email, false)
  }

  const handleVerifyCode = async (e) => {
    e.preventDefault()
    if (lockWait > 0) {
      setErrorMsg(`Too many failed attempts. Wait ${lockWait}s or request a new code.`)
      return
    }
    const cleanCode = otpCode.trim()
    if (!cleanCode || cleanCode.length < 6) {
      setErrorMsg('Enter the verification code sent to your email.')
      return
    }
    if (!supabase) {
      setErrorMsg('Authentication service is unavailable.')
      return
    }

    setLoading(true)
    setErrorMsg('')

    try {
      onRecoverySessionChange?.(true)
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: cleanCode,
        type: 'recovery',
      })

      if (error || !data?.session) {
        onRecoverySessionChange?.(false)
        const nextAttempts = failedAttempts + 1
        setFailedAttempts(nextAttempts)
        if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
          setLockWait(LOCKOUT_COOLDOWN_SEC)
          setOtpCode('')
          setErrorMsg('Too many failed attempts. Please wait 60 seconds or request a new verification code.')
        } else {
          setErrorMsg('Invalid or expired verification code. Please check the code and try again.')
        }
        return
      }

      setVerified(true)
      setOtpCode('')
      setFailedAttempts(0)
      setLockWait(0)
      setInfoMsg('Email verified. Enter your new password below.')
      setStep('reset')
    } catch {
      onRecoverySessionChange?.(false)
      setErrorMsg('Verification failed. Please check your code and try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (!verified) {
      setErrorMsg('Email verification is required before updating your password.')
      setStep('verify')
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
        setErrorMsg(error.message || 'Could not update password. Please request a new code.')
        return
      }

      // Clear sensitive inputs and end temporary recovery session before redirecting to login
      setNewPassword('')
      setConfirmPassword('')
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
        // ignore signOut cleanup error
      }
    }
    onRecoverySessionChange?.(false)
    setNewPassword('')
    setConfirmPassword('')
    setOtpCode('')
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
            {step === 'email' ? 'Step 1 of 3' : step === 'verify' ? 'Step 2 of 3' : 'Step 3 of 3'}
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
            <span>{loading ? 'Sending Verification Code...' : 'Send Verification Code'}</span>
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

      {step === 'verify' && (
        <form onSubmit={handleVerifyCode}>
          <div className="dash-form-group">
            <label className="dash-label" htmlFor={`rec-otp-${role}`}>
              Verification Code
            </label>
            <input
              id={`rec-otp-${role}`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="dash-input"
              placeholder="Enter the code from your email"
              maxLength={12}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              required
              autoFocus
            />
          </div>

          <button
            type="submit"
            className="dash-btn dash-btn-primary"
            style={{ width: '100%', marginTop: 8 }}
            disabled={loading || lockWait > 0}
          >
            {loading
              ? 'Verifying...'
              : lockWait > 0
                ? `Locked (${lockWait}s)`
                : 'Verify Code'}
          </button>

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
              onClick={() => sendRecoveryCode(email, true)}
              disabled={loading || resendWait > 0}
            >
              <RefreshCw size={13} />
              <span>{resendWait > 0 ? `Resend (${resendWait}s)` : 'Resend Code'}</span>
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
            style={{ width: '100%', marginTop: 8 }}
            onClick={handleCancelFlow}
            disabled={loading}
          >
            <ArrowLeft size={15} />
            <span>Back to Sign In</span>
          </button>
        </form>
      )}

      {step === 'reset' && verified && (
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
