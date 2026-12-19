import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import DashboardLayout from './DashboardLayout'
import PaymentComingSoon from './PaymentComingSoon'
import PasswordRecoveryFlow from './PasswordRecoveryFlow'
import {
  LayoutDashboard,
  User as UserIcon,
  Compass,
  CalendarCheck,
  Ticket,
  HandHeart,
  CheckCircle2,
  Clock,
  CreditCard,
  Settings,
  Shield,
  AlertCircle,
} from 'lucide-react'

export default function UserDashboard({
  isOpen,
  onClose,
  events = [],
  onOpenRegister,
  onOpenVolunteer,
  showToast,
  initialRecovery = null,
  onRecoveryDone,
}) {
  const [activeNav, setActiveNav] = useState('overview')
  const [user, setUser] = useState(null)
  const [userEmail, setUserEmail] = useState('')
  const [userName, setUserName] = useState('')
  const [userCollege, setUserCollege] = useState('')
  const [userAvatar, setUserAvatar] = useState(null)

  // Auth / Identification form state (Verified Supabase Authentication)
  const [authMode, setAuthMode] = useState('otp') // 'otp' | 'login' | 'signup'
  const [showRecovery, setShowRecovery] = useState(() => Boolean(initialRecovery))
  const [recoveryStep, setRecoveryStep] = useState(() => initialRecovery?.step || 'email')
  const [recoveryError, setRecoveryError] = useState(() => initialRecovery?.error || '')
  const recoveryActiveRef = useRef(Boolean(initialRecovery))
  const [otpSent, setOtpSent] = useState(false)
  const [otpToken, setOtpToken] = useState('')
  const [inputEmail, setInputEmail] = useState('')
  const [inputPass, setInputPass] = useState('')
  const [inputName, setInputName] = useState('')
  const [inputCollege, setInputCollege] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  // Settings state
  const [newPassword, setNewPassword] = useState('')
  const [passwordUpdating, setPasswordUpdating] = useState(false)

  // Data
  const [myRegistrations, setMyRegistrations] = useState([])
  const [myVolunteerApps, setMyVolunteerApps] = useState([])
  const [loadingData, setLoadingData] = useState(false)

  // Load user data whenever verified userEmail is present
  const loadUserData = useCallback(async (email) => {
    if (!email || !supabase) return
    setLoadingData(true)
    try {
      // 1. Fetch registrations for this verified email with ticket and attendance attributes
      const { data: regData, error: regError } = await supabase
        .from('registrations')
        .select('id, event_id, name, email, college, ticket_code, status, attended, checked_in_at, created_at, events(title, event_date, event_time, venue, area, cat, price)')
        .ilike('email', email.trim().toLowerCase())
        .order('created_at', { ascending: false })

      if (!regError && regData) {
        setMyRegistrations(regData)
      } else {
        // Fallback for pre-migration schema
        const { data: fallbackData } = await supabase
          .from('registrations')
          .select('id, event_id, name, email, college, created_at, events(title, event_date, event_time, venue, area, cat, price)')
          .ilike('email', email.trim().toLowerCase())
          .order('created_at', { ascending: false })
        setMyRegistrations(fallbackData || [])
      }

      // 2. Fetch volunteer applications for this verified email
      const { data: volData, error: volError } = await supabase
        .from('volunteer_apps')
        .select('id, event_id, role_id, name, email, college, reason, status, created_at, events(title, event_date, venue)')
        .ilike('email', email.trim().toLowerCase())
        .order('created_at', { ascending: false })

      if (!volError && volData) {
        setMyVolunteerApps(volData)
      } else {
        setMyVolunteerApps([])
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoadingData(false)
    }
  }, [])

  // Check verified auth session on mount & listen to state changes
  useEffect(() => {
    // Proactively clean up legacy unverified keys from localStorage for privacy
    try {
      localStorage.removeItem('zx_student_email')
      localStorage.removeItem('zx_student_name')
      localStorage.removeItem('zx_student_college')
    } catch {
      // ignore
    }

    if (!supabase) return

    async function checkAuth() {
      if (recoveryActiveRef.current || initialRecovery) return
      try {
        const { data } = await supabase.auth.getSession()
        if (recoveryActiveRef.current || initialRecovery) return
        if (data?.session?.user) {
          const u = data.session.user
          setUser(u)
          const mail = u.email || ''
          setUserEmail(mail)
          setUserName(u.user_metadata?.full_name || u.user_metadata?.name || mail.split('@')[0])
          setUserCollege(u.user_metadata?.college || '')
          loadUserData(mail)
        } else {
          setUser(null)
          setUserEmail('')
        }
      } catch {
        setUser(null)
        setUserEmail('')
      }
    }

    checkAuth()

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        recoveryActiveRef.current = true
        setShowRecovery(true)
        setRecoveryStep('reset')
        setRecoveryError('')
        return
      }
      if (recoveryActiveRef.current || initialRecovery) return
      if (session?.user) {
        const u = session.user
        setUser(u)
        const mail = u.email || ''
        setUserEmail(mail)
        setUserName(u.user_metadata?.full_name || u.user_metadata?.name || mail.split('@')[0])
        setUserCollege(u.user_metadata?.college || '')
        loadUserData(mail)
      } else {
        setUser(null)
        setUserEmail('')
        setMyRegistrations([])
        setMyVolunteerApps([])
      }
    })

    return () => {
      authListener?.subscription?.unsubscribe()
    }
  }, [loadUserData, initialRecovery])

  if (!isOpen) return null

  const isRecoveryVisible = Boolean(initialRecovery) || showRecovery
  const activeRecoveryStep = initialRecovery ? (initialRecovery.step || 'email') : recoveryStep
  const activeRecoveryError = initialRecovery ? (initialRecovery.error || '') : recoveryError

  // Verified Auth Handlers
  const handleSendOtp = async (e) => {
    e.preventDefault()
    const cleanMail = inputEmail.trim().toLowerCase()
    if (!cleanMail || !/\S+@\S+\.\S+/.test(cleanMail)) {
      setAuthError('Please enter a valid email address')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanMail,
        options: {
          emailRedirectTo: window.location.origin,
        },
      })
      if (error) {
        setAuthError(error.message)
        return
      }
      setOtpSent(true)
      showToast('Verification code sent to ' + cleanMail)
    } catch {
      setAuthError('Failed to send verification code. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (!otpToken.trim()) {
      setAuthError('Please enter the verification code received')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: inputEmail.trim().toLowerCase(),
        token: otpToken.trim(),
        type: 'email',
      })
      if (error) {
        setAuthError(error.message)
        return
      }
      if (data?.user) {
        setUser(data.user)
        const mail = data.user.email || inputEmail.trim().toLowerCase()
        setUserEmail(mail)
        setUserName(data.user.user_metadata?.full_name || mail.split('@')[0])
        loadUserData(mail)
        showToast('Successfully verified!')
      }
    } catch {
      setAuthError('Invalid or expired verification code.')
    } finally {
      setAuthLoading(false)
    }
  }

  const handlePasswordLogin = async (e) => {
    e.preventDefault()
    if (!inputEmail.trim() || !inputPass) {
      setAuthError('Please enter email and password')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: inputEmail.trim(),
        password: inputPass,
      })
      if (error) {
        setAuthError(error.message)
        return
      }
      setUser(data.user)
      const mail = data.user.email || inputEmail.trim()
      setUserEmail(mail)
      loadUserData(mail)
      showToast('Welcome back!')
    } catch {
      setAuthError('Login failed')
    } finally {
      setAuthLoading(false)
    }
  }

  const handlePasswordSignup = async (e) => {
    e.preventDefault()
    if (!inputEmail.trim() || !inputPass) {
      setAuthError('Please enter email and password')
      return
    }
    if (inputPass.length < 6) {
      setAuthError('Password must be at least 6 characters')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const { data, error } = await supabase.auth.signUp({
        email: inputEmail.trim(),
        password: inputPass,
        options: {
          data: {
            full_name: inputName.trim() || undefined,
            college: inputCollege.trim() || undefined,
          },
        },
      })
      if (error) {
        setAuthError(error.message)
        return
      }
      if (data?.session?.user) {
        setUser(data.session.user)
        const mail = data.session.user.email || inputEmail.trim()
        setUserEmail(mail)
        loadUserData(mail)
        showToast('Account created and signed in!')
      } else {
        showToast('Confirmation email sent! Please check your inbox.')
        setAuthMode('login')
      }
    } catch {
      setAuthError('Sign up failed. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
    setUserEmail('')
    setMyRegistrations([])
    setMyVolunteerApps([])
    try {
      localStorage.removeItem('zx_student_email')
      localStorage.removeItem('zx_student_name')
      localStorage.removeItem('zx_student_college')
      sessionStorage.clear()
    } catch {
      // ignore
    }
    showToast('Signed out of User Dashboard')
  }

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    if (!newPassword || newPassword.length < 6) {
      showToast('Password must be at least 6 characters')
      return
    }
    setPasswordUpdating(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) {
        showToast('Failed to update password: ' + error.message)
      } else {
        showToast('Password updated successfully')
        setNewPassword('')
      }
    } catch {
      showToast('Error updating password')
    } finally {
      setPasswordUpdating(false)
    }
  }

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (uploadEvent) => {
        const url = uploadEvent.target?.result
        setUserAvatar(url)
        showToast('Profile photo updated for session')
      }
      reader.readAsDataURL(file)
    }
  }

  // 10 Navigation Items required by specification
  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    { id: 'discover', label: 'Discover Events', icon: Compass },
    { id: 'registrations', label: 'My Event Registrations', icon: CalendarCheck, badge: myRegistrations.length },
    { id: 'tickets', label: 'My Tickets', icon: Ticket, badge: myRegistrations.length },
    { id: 'volunteer_apps', label: 'My Volunteer Applications', icon: HandHeart, badge: myVolunteerApps.length },
    { id: 'status', label: 'Application Status', icon: CheckCircle2 },
    { id: 'attendance', label: 'Attendance & Volunteer Hours', icon: Clock },
    { id: 'payments', label: 'My Payments', icon: CreditCard, comingSoon: true },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ]

  // Render Auth View if not authenticated
  if (!userEmail) {
    return (
      <DashboardLayout
        role="user"
        roleTitle="User Dashboard"
        navItems={navItems}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        userEmail="Guest"
        userName="User Dashboard"
        onClose={onClose}
      >
        <div style={{ maxWidth: 460, margin: '40px auto' }}>
          <div className="dash-card">
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: 'rgba(212,175,55,0.15)',
                  border: '1px solid rgba(212,175,55,0.3)',
                  color: 'var(--brand-gold)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                }}
              >
                <UserIcon size={26} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Access Your User Dashboard
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                Sign in with verified authentication to access your event passes, digital tickets, and volunteer application status.
              </p>
            </div>

            {isRecoveryVisible ? (
              <PasswordRecoveryFlow
                key={`${activeRecoveryStep}_${activeRecoveryError}`}
                role="user"
                initialEmail={inputEmail}
                initialStep={activeRecoveryStep}
                initialError={activeRecoveryError}
                minPasswordLength={6}
                onRecoverySessionChange={(active) => {
                  recoveryActiveRef.current = active
                }}
                onComplete={(recoveredEmail) => {
                  recoveryActiveRef.current = false
                  setShowRecovery(false)
                  setRecoveryStep('email')
                  setRecoveryError('')
                  setAuthMode('login')
                  if (recoveredEmail) setInputEmail(recoveredEmail)
                  setInputPass('')
                  setAuthError('')
                  onRecoveryDone?.()
                }}
                onCancel={() => {
                  recoveryActiveRef.current = false
                  setShowRecovery(false)
                  setRecoveryStep('email')
                  setRecoveryError('')
                  setAuthError('')
                  onRecoveryDone?.()
                }}
                showToast={showToast}
              />
            ) : (
              <>
                {/* Mode Switcher */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 4,
                    background: 'var(--bg-secondary)',
                    padding: 4,
                    borderRadius: 8,
                    marginBottom: 20,
                    border: '1px solid var(--border-default)',
                  }}
                >
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '7px 0',
                      fontSize: 12.5,
                      fontWeight: 600,
                      borderRadius: 6,
                      border: 'none',
                      background: authMode === 'otp' ? 'var(--bg-card)' : 'transparent',
                      color: authMode === 'otp' ? 'var(--brand-gold)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                    onClick={() => { setAuthMode('otp'); setAuthError(''); setOtpSent(false); }}
                  >
                    One-Time Code / Link
                  </button>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '7px 0',
                      fontSize: 12.5,
                      fontWeight: 600,
                      borderRadius: 6,
                      border: 'none',
                      background: authMode === 'login' ? 'var(--bg-card)' : 'transparent',
                      color: authMode === 'login' ? 'var(--brand-gold)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                    onClick={() => { setAuthMode('login'); setAuthError(''); }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '7px 0',
                      fontSize: 12.5,
                      fontWeight: 600,
                      borderRadius: 6,
                      border: 'none',
                      background: authMode === 'signup' ? 'var(--bg-card)' : 'transparent',
                      color: authMode === 'signup' ? 'var(--brand-gold)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                    onClick={() => { setAuthMode('signup'); setAuthError(''); }}
                  >
                    Create Account
                  </button>
                </div>

                {authError && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      background: 'rgba(220,84,84,0.15)',
                      border: '1px solid var(--danger)',
                      color: 'var(--danger)',
                      fontSize: 12.5,
                      marginBottom: 16,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <AlertCircle size={15} />
                    <span>{authError}</span>
                  </div>
                )}

                {authMode === 'otp' ? (
                  !otpSent ? (
                    <form onSubmit={handleSendOtp}>
                      <div className="dash-form-group">
                        <label className="dash-label">Your Email Address</label>
                        <input
                          type="email"
                          className="dash-input"
                          placeholder="e.g. rahul.sharma@gmail.com"
                          value={inputEmail}
                          onChange={(e) => setInputEmail(e.target.value)}
                          required
                        />
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                          We will send a secure verification code / magic link to verify your identity.
                        </span>
                      </div>

                      <button
                        type="submit"
                        className="dash-btn dash-btn-primary"
                        style={{ width: '100%', marginTop: 8 }}
                        disabled={authLoading}
                      >
                        {authLoading ? 'Sending Code...' : 'Send Verification Code'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp}>
                      <div className="dash-form-group">
                        <label className="dash-label">Enter 6-Digit Code</label>
                        <input
                          type="text"
                          className="dash-input"
                          placeholder="e.g. 123456"
                          value={otpToken}
                          onChange={(e) => setOtpToken(e.target.value)}
                          required
                          autoFocus
                        />
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                          Check your email inbox or spam folder for the code sent to {inputEmail}.
                        </span>
                      </div>

                      <button
                        type="submit"
                        className="dash-btn dash-btn-primary"
                        style={{ width: '100%', marginTop: 8 }}
                        disabled={authLoading}
                      >
                        {authLoading ? 'Verifying...' : 'Verify Code & Sign In'}
                      </button>

                      <button
                        type="button"
                        className="dash-btn dash-btn-secondary"
                        style={{ width: '100%', marginTop: 8 }}
                        onClick={() => setOtpSent(false)}
                      >
                        Change Email
                      </button>
                    </form>
                  )
                ) : authMode === 'login' ? (
                  <form onSubmit={handlePasswordLogin}>
                    <div className="dash-form-group">
                      <label className="dash-label">Email Address</label>
                      <input
                        type="email"
                        className="dash-input"
                        placeholder="name@domain.com"
                        value={inputEmail}
                        onChange={(e) => setInputEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="dash-form-group">
                      <label className="dash-label">Password</label>
                      <input
                        type="password"
                        className="dash-input"
                        placeholder="Enter your password"
                        value={inputPass}
                        onChange={(e) => setInputPass(e.target.value)}
                        required
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--brand-gold)',
                            fontSize: 12,
                            fontWeight: 600,
                            padding: '2px 0',
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            setAuthError('')
                            setRecoveryStep('email')
                            setRecoveryError('')
                            setShowRecovery(true)
                          }}
                        >
                          Forgot Password?
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="dash-btn dash-btn-primary"
                      style={{ width: '100%', marginTop: 8 }}
                      disabled={authLoading}
                    >
                      {authLoading ? 'Signing in...' : 'Sign In'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePasswordSignup}>
                    <div className="dash-form-group">
                      <label className="dash-label">Email Address *</label>
                      <input
                        type="email"
                        className="dash-input"
                        placeholder="name@domain.com"
                        value={inputEmail}
                        onChange={(e) => setInputEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="dash-form-group">
                      <label className="dash-label">Password (Min 6 chars) *</label>
                      <input
                        type="password"
                        className="dash-input"
                        placeholder="Create a strong password"
                        value={inputPass}
                        onChange={(e) => setInputPass(e.target.value)}
                        required
                      />
                    </div>

                    <div className="dash-form-group">
                      <label className="dash-label">Full Name (Optional)</label>
                      <input
                        type="text"
                        className="dash-input"
                        placeholder="e.g. Rahul Sharma"
                        value={inputName}
                        onChange={(e) => setInputName(e.target.value)}
                      />
                    </div>

                    <div className="dash-form-group">
                      <label className="dash-label">College / Institution (Optional)</label>
                      <input
                        type="text"
                        className="dash-input"
                        placeholder="e.g. RV College of Engineering"
                        value={inputCollege}
                        onChange={(e) => setInputCollege(e.target.value)}
                      />
                    </div>

                    <button
                      type="submit"
                      className="dash-btn dash-btn-primary"
                      style={{ width: '100%', marginTop: 8 }}
                      disabled={authLoading}
                    >
                      {authLoading ? 'Creating Account...' : 'Create User Account'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </DashboardLayout>
    )
  }

  // Active Main Dashboard View
  const renderContent = () => {
    if (loadingData) {
      return (
        <div className="dash-loading-wrap">
          <Clock size={20} />
          <span>Synchronizing account data...</span>
        </div>
      )
    }

    switch (activeNav) {
      case 'overview':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Stat Tiles */}
            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <CalendarCheck size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Event Registrations</span>
                  <span className="dash-stat-value">{myRegistrations.length}</span>
                  <span className="dash-stat-sub">Confirmed event seats</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Ticket size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Active Tickets</span>
                  <span className="dash-stat-value">{myRegistrations.length}</span>
                  <span className="dash-stat-sub">Ready for entry</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <HandHeart size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Volunteer Apps</span>
                  <span className="dash-stat-value">{myVolunteerApps.length}</span>
                  <span className="dash-stat-sub">
                    {myVolunteerApps.filter((a) => a.status === 'approved').length} Approved
                  </span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Clock size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Verified Hours</span>
                  <span className="dash-stat-value">
                    {myVolunteerApps.filter((a) => a.status === 'approved' && a.attended).length * 4}h
                  </span>
                  <span className="dash-stat-sub">
                    {myVolunteerApps.filter((a) => a.status === 'approved').length} shift(s) approved
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Overview Cards */}
            <div className="dash-grid-2">
              {/* Upcoming Registered Events */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <h3 className="dash-card-title">
                    <CalendarCheck size={18} color="var(--brand-gold)" />
                    <span>My Upcoming Events</span>
                  </h3>
                  <button
                    className="dash-btn dash-btn-secondary dash-btn-sm"
                    onClick={() => setActiveNav('registrations')}
                    type="button"
                  >
                    View All
                  </button>
                </div>

                {myRegistrations.length === 0 ? (
                  <div className="dash-empty-state">
                    <Ticket className="dash-empty-icon" />
                    <h4 className="dash-empty-title">No event registrations yet</h4>
                    <p className="dash-empty-desc">Discover campus, tech, and cultural events happening across Bengaluru.</p>
                    <button
                      className="dash-btn dash-btn-primary dash-btn-sm"
                      onClick={() => setActiveNav('discover')}
                      type="button"
                    >
                      Browse Events
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {myRegistrations.slice(0, 3).map((reg) => (
                      <div
                        key={reg.id}
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          background: 'rgba(255,255,255,0.02)',
                          border: '1px solid var(--border-default)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                            {reg.events?.title || 'Registered Event'}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {reg.events?.event_date || 'Upcoming'} · {reg.events?.venue || 'Bengaluru'}
                          </div>
                        </div>
                        <span className="dash-badge dash-badge-approved">Confirmed</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Volunteer Status Tracker */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <h3 className="dash-card-title">
                    <HandHeart size={18} color="var(--brand-gold)" />
                    <span>Volunteer Application Status</span>
                  </h3>
                  <button
                    className="dash-btn dash-btn-secondary dash-btn-sm"
                    onClick={() => setActiveNav('volunteer_apps')}
                    type="button"
                  >
                    View All
                  </button>
                </div>

                {myVolunteerApps.length === 0 ? (
                  <div className="dash-empty-state">
                    <HandHeart className="dash-empty-icon" />
                    <h4 className="dash-empty-title">No volunteer applications</h4>
                    <p className="dash-empty-desc">Apply for volunteer roles to gain hands-on event management experience.</p>
                    <button
                      className="dash-btn dash-btn-secondary dash-btn-sm"
                      onClick={() => setActiveNav('discover')}
                      type="button"
                    >
                      Find Open Roles
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {myVolunteerApps.slice(0, 3).map((app) => {
                      const st = (app.status || 'pending').toLowerCase()
                      const badgeClass =
                        st === 'approved' ? 'dash-badge-approved' : st === 'declined' ? 'dash-badge-declined' : 'dash-badge-pending'
                      return (
                        <div
                          key={app.id}
                          style={{
                            padding: 12,
                            borderRadius: 8,
                            background: 'rgba(255,255,255,0.02)',
                            border: '1px solid var(--border-default)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                              {app.events?.title || 'Volunteer Role'}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                              Applied: {new Date(app.created_at).toLocaleDateString()}
                            </div>
                          </div>
                          <span className={`dash-badge ${badgeClass}`} style={{ textTransform: 'capitalize' }}>
                            {app.status || 'Pending'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )

      case 'profile':
        return (
          <div className="dash-card" style={{ maxWidth: 650 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <UserIcon size={18} color="var(--brand-gold)" />
                <span>User Profile</span>
              </h3>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 20, marginBottom: 24, paddingBottom: 20, borderBottom: '1px solid var(--border-default)' }}>
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 16,
                  background: 'rgba(212,175,55,0.15)',
                  border: '2px solid rgba(212,175,55,0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  position: 'relative',
                  flexShrink: 0,
                }}
              >
                {userAvatar ? (
                  <img src={userAvatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--brand-gold)' }}>
                    {(userName || userEmail).substring(0, 2).toUpperCase()}
                  </span>
                )}
              </div>

              <div>
                <h4 style={{ margin: '0 0 4px', fontSize: 16, color: 'var(--text-primary)' }}>{userName || 'User'}</h4>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>{userEmail}</div>
                <label className="dash-btn dash-btn-secondary dash-btn-sm" style={{ cursor: 'pointer' }}>
                  <span>Upload Photo</span>
                  <input type="file" accept="image/*" onChange={handleAvatarChange} style={{ display: 'none' }} />
                </label>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                localStorage.setItem('zx_student_name', userName)
                localStorage.setItem('zx_student_college', userCollege)
                showToast('Profile information saved')
              }}
            >
              <div className="dash-form-group">
                <label className="dash-label">Full Name</label>
                <input
                  type="text"
                  className="dash-input"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                />
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Email Address (Read-only)</label>
                <input
                  type="email"
                  className="dash-input"
                  value={userEmail}
                  readOnly
                  disabled
                  style={{ opacity: 0.7 }}
                />
              </div>

              <div className="dash-form-group">
                <label className="dash-label">College / University</label>
                <input
                  type="text"
                  className="dash-input"
                  placeholder="e.g. BMS College of Engineering"
                  value={userCollege}
                  onChange={(e) => setUserCollege(e.target.value)}
                />
              </div>

              <button type="submit" className="dash-btn dash-btn-primary" style={{ marginTop: 12 }}>
                Save Profile Changes
              </button>
            </form>
          </div>
        )

      case 'discover':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-card-header">
              <div>
                <h3 className="dash-card-title" style={{ fontSize: 18 }}>
                  <Compass size={20} color="var(--brand-gold)" />
                  <span>Discover Live Events</span>
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Browse genuine, verified events currently hosted across Bengaluru.
                </p>
              </div>
            </div>

            <div className="dash-grid-cards">
              {events.map((e) => (
                <div key={e.id} className="dash-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span className="dash-badge dash-badge-gold">{e.cat}</span>
                      <span style={{ fontSize: 12, color: 'var(--brand-silver)' }}>{e.seats - e.taken} seats left</span>
                    </div>
                    <h4 style={{ margin: '0 0 6px', fontSize: 15, color: 'var(--text-primary)' }}>{e.title}</h4>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{e.date} · {e.time}</div>
                    <div style={{ fontSize: 12, color: 'var(--brand-silver)', marginTop: 4 }}>📍 {e.venue}, {e.area}</div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border-default)' }}>
                    <button
                      className="dash-btn dash-btn-primary dash-btn-sm"
                      style={{ flex: 1 }}
                      type="button"
                      onClick={() => {
                        if (onOpenRegister) onOpenRegister(e)
                      }}
                    >
                      Register
                    </button>
                    {e.roles && e.roles.length > 0 && (
                      <button
                        className="dash-btn dash-btn-secondary dash-btn-sm"
                        type="button"
                        onClick={() => {
                          if (onOpenVolunteer) onOpenVolunteer(e)
                        }}
                      >
                        Volunteer
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )

      case 'registrations':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <CalendarCheck size={18} color="var(--brand-gold)" />
                <span>My Confirmed Event Registrations</span>
              </h3>
            </div>

            {myRegistrations.length === 0 ? (
              <div className="dash-empty-state">
                <Ticket className="dash-empty-icon" />
                <h4 className="dash-empty-title">No registrations recorded</h4>
                <p className="dash-empty-desc">When you register for an event, your booking confirmation will appear here.</p>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Event Title</th>
                      <th>Category</th>
                      <th>Date & Time</th>
                      <th>Venue</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myRegistrations.map((reg) => (
                      <tr key={reg.id}>
                        <td style={{ fontWeight: 600 }}>{reg.events?.title || 'Event Registration'}</td>
                        <td>
                          <span className="dash-badge dash-badge-silver">{reg.events?.cat || 'General'}</span>
                        </td>
                        <td>{reg.events?.event_date || 'Upcoming'} {reg.events?.event_time || ''}</td>
                        <td>{reg.events?.venue || '-'}, {reg.events?.area || ''}</td>
                        <td>
                          <span className="dash-badge dash-badge-approved">Confirmed</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )

      case 'tickets':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-card-header">
              <div>
                <h3 className="dash-card-title">
                  <Ticket size={20} color="var(--brand-gold)" />
                  <span>My Digital Event Tickets</span>
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Show your digital pass or QR verification at event entry gates.
                </p>
              </div>
            </div>

            {myRegistrations.length === 0 ? (
              <div className="dash-card">
                <div className="dash-empty-state">
                  <Ticket className="dash-empty-icon" />
                  <h4 className="dash-empty-title">No active event tickets</h4>
                  <p className="dash-empty-desc">You do not have any confirmed tickets right now.</p>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 20 }}>
                {myRegistrations.map((reg) => (
                  <div
                    key={reg.id}
                    className="dash-card"
                    style={{
                      borderTop: '4px solid var(--brand-gold)',
                      background: 'linear-gradient(180deg, rgba(32,36,40,0.95), rgba(27,30,33,0.95))',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <span className="dash-badge dash-badge-gold">ZYAEVON PASS</span>
                        <h4 style={{ margin: '8px 0 2px', fontSize: 16, color: 'var(--text-primary)' }}>
                          {reg.events?.title || 'Event Pass'}
                        </h4>
                        <div style={{ fontSize: 12, color: 'var(--brand-silver)' }}>
                          {reg.events?.venue}, {reg.events?.area}
                        </div>
                      </div>
                    </div>

                    <div style={{ padding: '12px 0', borderTop: '1px dashed var(--border-default)', borderBottom: '1px dashed var(--border-default)', margin: '12px 0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        <span>Passholder:</span>
                        <b style={{ color: 'var(--text-primary)' }}>{userName || reg.name}</b>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        <span>Event Date:</span>
                        <b style={{ color: 'var(--text-primary)' }}>{reg.events?.event_date || 'TBD'}</b>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                        <span>Ticket Code:</span>
                        <span style={{ fontFamily: 'monospace', color: 'var(--brand-gold)', fontSize: 11 }}>
                          {reg.ticket_code || `ZY-PASS-${reg.id}`}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                      {reg.attended ? (
                        <span className="dash-badge dash-badge-approved">
                          Checked In {reg.checked_in_at ? `(${new Date(reg.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
                        </span>
                      ) : (
                        <span className="dash-badge dash-badge-silver">Valid for 1 Entry</span>
                      )}
                      <button
                        className="dash-btn dash-btn-secondary dash-btn-sm"
                        type="button"
                        onClick={() => window.print()}
                      >
                        Print Pass
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )

      case 'volunteer_apps':
      case 'status':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <HandHeart size={18} color="var(--brand-gold)" />
                <span>My Volunteer Applications & Statuses</span>
              </h3>
            </div>

            {myVolunteerApps.length === 0 ? (
              <div className="dash-empty-state">
                <HandHeart className="dash-empty-icon" />
                <h4 className="dash-empty-title">No volunteer applications submitted</h4>
                <p className="dash-empty-desc">Check out events that need volunteers to apply for stage, guest, or tech roles.</p>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Applied Date</th>
                      <th>Statement / Reason</th>
                      <th>Current Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myVolunteerApps.map((app) => {
                      const st = (app.status || 'pending').toLowerCase()
                      const badgeClass =
                        st === 'approved' ? 'dash-badge-approved' : st === 'declined' ? 'dash-badge-declined' : 'dash-badge-pending'
                      return (
                        <tr key={app.id}>
                          <td style={{ fontWeight: 600 }}>{app.events?.title || 'Event Role'}</td>
                          <td style={{ fontSize: 12 }}>{new Date(app.created_at).toLocaleDateString()}</td>
                          <td style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 280 }}>
                            {app.reason || '-'}
                          </td>
                          <td>
                            <span className={`dash-badge ${badgeClass}`} style={{ textTransform: 'capitalize' }}>
                              {app.status || 'Pending'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )

      case 'attendance':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Clock size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Logged Volunteer Hours</span>
                  <span className="dash-stat-value">
                    {myVolunteerApps.filter((a) => a.status === 'approved' && a.attended).length * 4} Hours
                  </span>
                  <span className="dash-stat-sub">
                    {myVolunteerApps.filter((a) => a.status === 'approved' && a.attended).length > 0
                      ? 'Based on verified event check-ins'
                      : 'Verified upon gate check-in'}
                  </span>
                </div>
              </div>
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Shield size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Volunteer Certificates</span>
                  <span className="dash-stat-value">
                    {myVolunteerApps.filter((a) => a.status === 'approved' && a.attended).length}
                  </span>
                  <span className="dash-stat-sub">
                    {myVolunteerApps.filter((a) => a.status === 'approved').length} shift(s) approved
                  </span>
                </div>
              </div>
            </div>

            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">
                  <Clock size={18} color="var(--brand-gold)" />
                  <span>Attendance History & Hour Logs</span>
                </h3>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Event organizers record and verify attendance upon check-in. Once verified, volunteer service hours are automatically logged towards your activity portfolio.
              </p>
            </div>
          </div>
        )

      case 'payments':
        return <PaymentComingSoon role="user" />

      case 'settings':
        return (
          <div className="dash-card" style={{ maxWidth: 550 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Settings size={18} color="var(--brand-gold)" />
                <span>Account & Session Settings</span>
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: 14, background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: '1px solid var(--border-default)' }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>Signed In As</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{userEmail}</div>
                {user?.id && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontFamily: 'monospace' }}>
                    UID: {user.id}
                  </div>
                )}
              </div>

              <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label className="dash-label">Set New Account Password</label>
                <input
                  type="password"
                  className="dash-input"
                  placeholder="Enter at least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                />
                <button
                  type="submit"
                  className="dash-btn dash-btn-secondary"
                  disabled={passwordUpdating || !newPassword}
                  style={{ alignSelf: 'flex-start' }}
                >
                  {passwordUpdating ? 'Updating...' : 'Update Password'}
                </button>
              </form>

              <button
                type="button"
                className="dash-btn dash-btn-danger"
                onClick={handleLogout}
                style={{ width: '100%', marginTop: 8 }}
              >
                Sign Out of User Dashboard
              </button>
            </div>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <DashboardLayout
      role="user"
      roleTitle="User Dashboard"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      userEmail={userEmail}
      userName={userName}
      userAvatar={userAvatar}
      onLogout={handleLogout}
      onClose={onClose}
    >
      {renderContent()}
    </DashboardLayout>
  )
}
