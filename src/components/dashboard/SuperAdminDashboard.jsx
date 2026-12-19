import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { ADMIN_EMAIL, ADMIN_NAME } from '../../lib/constants'
import { fmtDT, exportCsv } from '../../lib/utils'
import DashboardLayout from './DashboardLayout'
import PaymentComingSoon from './PaymentComingSoon'
import PasswordRecoveryFlow from './PasswordRecoveryFlow'
import {
  LayoutDashboard,
  BarChart3,
  Users,
  Building,
  Calendar,
  CalendarCheck,
  HandHeart,
  CreditCard,
  FileText,
  Settings,
  Shield,
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

export default function SuperAdminDashboard({
  isOpen,
  onClose,
  showToast,
  initialRecovery = null,
  onRecoveryDone,
}) {
  const [activeNav, setActiveNav] = useState('overview')
  const [view, setView] = useState(() => (initialRecovery ? 'login' : 'loading')) // 'loading' | 'login' | 'dash'
  const [showRecovery, setShowRecovery] = useState(() => Boolean(initialRecovery))
  const [recoveryStep, setRecoveryStep] = useState(() => initialRecovery?.step || 'email')
  const [recoveryError, setRecoveryError] = useState(() => initialRecovery?.error || '')
  const recoveryActiveRef = useRef(Boolean(initialRecovery))
  const [adminUser, setAdminUser] = useState(null)
  const [msg, setMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Auth inputs
  const [mail, setMail] = useState('')
  const [pass, setPass] = useState('')

  // Data lists
  const [organizers, setOrganizers] = useState([])
  const [registrations, setRegistrations] = useState([])
  const [volunteerApps, setVolunteerApps] = useState([])

  // Filters for registrations
  const [regEvFilter, setRegEvFilter] = useState('')
  const [regQ, setRegQ] = useState('')
  const [regFrom, setRegFrom] = useState('')
  const [regTo, setRegTo] = useState('')

  // Filters for volunteers
  const [volStatusFilter, setVolStatusFilter] = useState('')
  const [volEvFilter, setVolEvFilter] = useState('')
  const [volOrgFilter, setVolOrgFilter] = useState('')
  const [volQ, setVolQ] = useState('')

  const loadAllData = useCallback(async () => {
    if (!supabase) return

    try {
      // 1. Organizers
      const { data: orgData } = await supabase
        .from('organizers')
        .select('*')
        .order('created_at', { ascending: false })
      if (orgData) setOrganizers(orgData)

      // 2. Registrations
      const { data: regData } = await supabase.rpc('admin_registrations')
      if (regData) setRegistrations(regData)

      // 3. Volunteer Applications
      const { data: volData } = await supabase.rpc('admin_volunteer_apps')
      if (volData) setVolunteerApps(volData)
    } catch {
      if (showToast) showToast('Failed to load admin records')
    }
  }, [showToast])

  useEffect(() => {
    let isMounted = true

    async function checkSession() {
      if (recoveryActiveRef.current || initialRecovery) return
      if (!supabase) {
        if (isMounted) {
          setView('login')
          setMsg('Supabase client is not configured')
        }
        return
      }

      try {
        const { data } = await supabase.auth.getSession()
        const u = data?.session?.user
        if (!isMounted || recoveryActiveRef.current || initialRecovery) return

        if (u && (u.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          setAdminUser(u)
          setView('dash')
          loadAllData()
        } else {
          setView('login')
        }
      } catch {
        if (isMounted && !recoveryActiveRef.current && !initialRecovery) setView('login')
      }
    }

    checkSession()

    return () => {
      isMounted = false
    }
  }, [loadAllData, initialRecovery])

  if (!isOpen) return null

  // Super Admin Login
  const handleLogin = async (e) => {
    e.preventDefault()
    setMsg('')
    setSubmitting(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: mail.trim(),
        password: pass,
      })

      if (error) {
        setMsg('Invalid email or password')
        setSubmitting(false)
        return
      }

      if ((data.user?.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await supabase.auth.signOut()
        setMsg('Access denied. This account is not authorized as Super Admin.')
        setSubmitting(false)
        return
      }

      setAdminUser(data.user)
      setView('dash')
      loadAllData()
    } catch {
      setMsg('Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setAdminUser(null)
    setView('login')
    setMsg('')
  }

  const handleToggleOrganizerVerification = async (orgItem) => {
    const newStatus = !orgItem.verified
    try {
      const { error } = await supabase
        .from('organizers')
        .update({ verified: newStatus })
        .eq('id', orgItem.id)

      if (error) {
        if (showToast) showToast('Could not update organizer status: ' + error.message)
        return
      }

      setOrganizers((prev) =>
        prev.map((o) => (o.id === orgItem.id ? { ...o, verified: newStatus } : o))
      )
      if (showToast) showToast(newStatus ? 'Organizer verified' : 'Verification revoked')
    } catch {
      if (showToast) showToast('Error updating organizer status')
    }
  }

  const handleSetVolunteerStatus = async (appId, newStatus) => {
    try {
      const { error } = await supabase.rpc('admin_set_volunteer_status', {
        p_id: appId,
        p_app_id: appId,
        p_status: newStatus,
      })

      if (error) {
        if (showToast) showToast('Could not update application status: ' + (error.message || ''))
        return
      }

      setVolunteerApps((prev) =>
        prev.map((a) => (String(a.id) === String(appId) ? { ...a, status: newStatus } : a))
      )
      if (showToast) showToast(`Application marked as ${newStatus}`)

      // Notify organizer dashboard
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('zynovex:volunteer_status_updated', {
            detail: { appId, status: newStatus },
          })
        )
      }
    } catch {
      if (showToast) showToast('Failed to change volunteer status')
    }
  }

  // Filtered Registrations
  const filteredRegs = registrations.filter((r) => {
    if (regEvFilter && r.event_title !== regEvFilter) return false
    if (regFrom && new Date(r.created_at) < new Date(regFrom)) return false
    if (regTo && new Date(r.created_at) > new Date(regTo + 'T23:59:59')) return false
    if (regQ) {
      const q = regQ.toLowerCase()
      const haystack = (
        (r.name || '') + ' ' +
        (r.email || '') + ' ' +
        (r.college || '') + ' ' +
        (r.event_title || '') + ' ' +
        (r.organizer || '')
      ).toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })

  // Filtered Volunteers
  const filteredVols = volunteerApps.filter((v) => {
    if (volStatusFilter && v.status !== volStatusFilter) return false
    if (volEvFilter && v.event_title !== volEvFilter) return false
    if (volOrgFilter && v.organizer !== volOrgFilter) return false
    if (volQ) {
      const q = volQ.toLowerCase()
      const haystack = (
        (v.name || '') + ' ' +
        (v.email || '') + ' ' +
        (v.college || '') + ' ' +
        (v.event_title || '') + ' ' +
        (v.organizer || '') + ' ' +
        (v.role || '') + ' ' +
        (v.reason || '')
      ).toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })

  const exportRegistrationsCsv = () => {
    if (filteredRegs.length === 0) {
      if (showToast) showToast('No registrations to export')
      return
    }
    const rows = [
      ['Name', 'Email', 'College', 'Event', 'Organizer', 'Registered at'],
      ...filteredRegs.map((r) => [r.name, r.email, r.college || '-', r.event_title, r.organizer, r.created_at]),
    ]
    exportCsv('zyaevon-admin-registrations', rows)
  }

  const exportVolunteersCsv = () => {
    if (filteredVols.length === 0) {
      if (showToast) showToast('No volunteer applications to export')
      return
    }
    const rows = [
      ['Name', 'Email', 'College', 'Event', 'Organizer', 'Preferred role', 'Reason', 'Status', 'Applied at'],
      ...filteredVols.map((v) => [v.name, v.email, v.college || '-', v.event_title, v.organizer, v.role, v.reason, v.status, v.created_at]),
    ]
    exportCsv('zyaevon-admin-volunteer-applications', rows)
  }

  const uniqueRegEvents = Array.from(new Set(registrations.map((r) => r.event_title).filter(Boolean)))
  const uniqueVolEvents = Array.from(new Set(volunteerApps.map((v) => v.event_title).filter(Boolean)))
  const uniqueVolOrgs = Array.from(new Set(volunteerApps.map((v) => v.organizer).filter(Boolean)))

  // 10 Navigation Items required by specification
  const pendingOrgsCount = organizers.filter((o) => !o.verified).length
  const pendingVolsCount = volunteerApps.filter((a) => a.status === 'pending').length

  const navItems = [
    { id: 'overview', label: 'Platform Overview', icon: LayoutDashboard },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'users', label: 'Manage Users', icon: Users },
    { id: 'organizers', label: 'Manage Organizers', icon: Building, badge: pendingOrgsCount },
    { id: 'events', label: 'Manage Events', icon: Calendar },
    { id: 'attendees', label: 'Manage Attendees', icon: CalendarCheck, badge: registrations.length },
    { id: 'volunteers', label: 'Manage Volunteers', icon: HandHeart, badge: pendingVolsCount },
    { id: 'payments', label: 'Payment Management', icon: CreditCard, comingSoon: true },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ]

  // Render Login if not authenticated
  const isRecoveryVisible = Boolean(initialRecovery) || showRecovery
  const activeRecoveryStep = initialRecovery ? (initialRecovery.step || 'email') : recoveryStep
  const activeRecoveryError = initialRecovery ? (initialRecovery.error || '') : recoveryError

  if (view !== 'dash' || isRecoveryVisible) {
    return (
      <DashboardLayout
        role="admin"
        roleTitle="Super Admin Suite"
        navItems={navItems}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        userEmail="Restricted"
        userName={ADMIN_NAME}
        onClose={onClose}
      >
        <div style={{ maxWidth: 440, margin: '60px auto' }}>
          <div className="dash-card">
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 14,
                  background: 'rgba(229,160,0,0.15)',
                  border: '1px solid rgba(229,160,0,0.4)',
                  color: 'var(--warning)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                }}
              >
                <Shield size={28} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Super Admin Authentication
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                Restricted platform access. Only authorized administrators can proceed.
              </p>
            </div>

            {isRecoveryVisible ? (
              <PasswordRecoveryFlow
                key={`${activeRecoveryStep}_${activeRecoveryError}`}
                role="admin"
                initialEmail={mail}
                initialStep={activeRecoveryStep}
                initialError={activeRecoveryError}
                minPasswordLength={8}
                onRecoverySessionChange={(active) => {
                  recoveryActiveRef.current = active
                }}
                onComplete={(recoveredEmail) => {
                  recoveryActiveRef.current = false
                  setShowRecovery(false)
                  setRecoveryStep('email')
                  setRecoveryError('')
                  if (recoveredEmail) setMail(recoveredEmail)
                  setPass('')
                  setMsg('')
                  onRecoveryDone?.()
                }}
                onCancel={() => {
                  recoveryActiveRef.current = false
                  setShowRecovery(false)
                  setRecoveryStep('email')
                  setRecoveryError('')
                  setMsg('')
                  onRecoveryDone?.()
                }}
                showToast={showToast}
              />
            ) : (
              <>
                {msg && (
                  <div
                    style={{
                      padding: '10px 14px',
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
                    <span>{msg}</span>
                  </div>
                )}

                <form onSubmit={handleLogin}>
                  <div className="dash-form-group">
                    <label className="dash-label">Administrator Email</label>
                    <input
                      type="email"
                      className="dash-input"
                      placeholder="admin@zyaevon.com"
                      value={mail}
                      onChange={(e) => setMail(e.target.value)}
                      required
                    />
                  </div>

                  <div className="dash-form-group">
                    <label className="dash-label">Security Password</label>
                    <input
                      type="password"
                      className="dash-input"
                      placeholder="Enter administrator password"
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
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
                          setMsg('')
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
                    disabled={submitting}
                  >
                    {submitting ? 'Verifying Credentials...' : 'Sign In as Super Admin'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </DashboardLayout>
    )
  }

  // Active Main Admin Dashboard View
  const renderContent = () => {
    switch (activeNav) {
      case 'overview':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Welcome Banner */}
            <div
              className="dash-card"
              style={{
                padding: '18px 22px',
                background: 'linear-gradient(135deg, rgba(212,175,55,0.08) 0%, rgba(27,30,33,0.6) 100%)',
                border: '1px solid rgba(212,175,55,0.25)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 4px', color: 'var(--text-primary)' }}>
                    Welcome back, {ADMIN_NAME}
                  </h2>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                    Super Administrator · Platform oversight and Bengaluru event ecosystem management.
                  </p>
                </div>
                <span className="dash-badge dash-badge-gold" style={{ fontSize: 12, padding: '4px 12px' }}>
                  Super Admin
                </span>
              </div>
            </div>

            {/* Stat Tiles */}
            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Building size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Organizers</span>
                  <span className="dash-stat-value">{organizers.length}</span>
                  <span className="dash-stat-sub">
                    {organizers.filter((o) => o.verified).length} Verified · {pendingOrgsCount} Pending
                  </span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <CalendarCheck size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Total Registrations</span>
                  <span className="dash-stat-value">{registrations.length}</span>
                  <span className="dash-stat-sub">Across all Bengaluru events</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <HandHeart size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Volunteer Apps</span>
                  <span className="dash-stat-value">{volunteerApps.length}</span>
                  <span className="dash-stat-sub">
                    {volunteerApps.filter((a) => a.status === 'approved').length} Accepted · {pendingVolsCount} Pending
                  </span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Shield size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Platform Security</span>
                  <span className="dash-stat-value" style={{ fontSize: 16, color: 'var(--success)' }}>Active ✓</span>
                  <span className="dash-stat-sub">RLS & Definer RPCs enforced</span>
                </div>
              </div>
            </div>

            {/* Quick Summary Tables */}
            <div className="dash-grid-2">
              {/* Organizers Awaiting Verification */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <h3 className="dash-card-title">
                    <Building size={18} color="var(--brand-gold)" />
                    <span>Organizers Awaiting Verification</span>
                  </h3>
                  <button
                    className="dash-btn dash-btn-secondary dash-btn-sm"
                    onClick={() => setActiveNav('organizers')}
                    type="button"
                  >
                    View All
                  </button>
                </div>

                {pendingOrgsCount === 0 ? (
                  <div className="dash-empty-state" style={{ padding: '24px 16px' }}>
                    <CheckCircle2 size={32} color="var(--success)" />
                    <h4 className="dash-empty-title">All organizers verified</h4>
                    <p className="dash-empty-desc">No new organizer accounts awaiting approval.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {organizers
                      .filter((o) => !o.verified)
                      .slice(0, 4)
                      .map((o) => (
                        <div
                          key={o.id}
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
                              {o.org_name || 'Organizer'}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{o.email}</div>
                          </div>
                          <button
                            className="dash-btn dash-btn-primary dash-btn-sm"
                            onClick={() => handleToggleOrganizerVerification(o)}
                            type="button"
                          >
                            Verify Organizer
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Recent Volunteer Submissions */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <h3 className="dash-card-title">
                    <HandHeart size={18} color="var(--brand-gold)" />
                    <span>Pending Volunteer Reviews</span>
                  </h3>
                  <button
                    className="dash-btn dash-btn-secondary dash-btn-sm"
                    onClick={() => setActiveNav('volunteers')}
                    type="button"
                  >
                    View All
                  </button>
                </div>

                {pendingVolsCount === 0 ? (
                  <div className="dash-empty-state" style={{ padding: '24px 16px' }}>
                    <CheckCircle2 size={32} color="var(--success)" />
                    <h4 className="dash-empty-title">No pending volunteer applications</h4>
                    <p className="dash-empty-desc">All volunteer applications have been reviewed.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {volunteerApps
                      .filter((a) => a.status === 'pending')
                      .slice(0, 4)
                      .map((v) => (
                        <div
                          key={v.id}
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
                              {v.name} · <span style={{ color: 'var(--brand-gold)' }}>{v.role || 'Volunteer'}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                              {v.event_title} · {v.organizer}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="dash-btn dash-btn-success dash-btn-sm"
                              onClick={() => handleSetVolunteerStatus(v.id, 'approved')}
                              type="button"
                            >
                              Approve
                            </button>
                            <button
                              className="dash-btn dash-btn-danger dash-btn-sm"
                              onClick={() => handleSetVolunteerStatus(v.id, 'declined')}
                              type="button"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )

      case 'analytics':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <BarChart3 size={20} color="var(--brand-gold)" />
                <span>Platform Analytics & Event Health</span>
              </h3>
            </div>

            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Users size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Total Platform Attendees</span>
                  <span className="dash-stat-value">{registrations.length}</span>
                  <span className="dash-stat-sub">Total bookings verified</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Building size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Verified Organizer Ratio</span>
                  <span className="dash-stat-value">
                    {organizers.length > 0 ? `${Math.round((organizers.filter(o => o.verified).length / organizers.length) * 100)}%` : '0%'}
                  </span>
                  <span className="dash-stat-sub">Vetted organizers</span>
                </div>
              </div>
            </div>
          </div>
        )

      case 'users':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Users size={18} color="var(--brand-gold)" />
                <span>Platform Users (Attendees & Volunteers)</span>
              </h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Total unique attendee and volunteer profiles recorded across platform events: <b>{new Set(registrations.map(r => r.email).concat(volunteerApps.map(v => v.email))).size}</b>
            </p>
          </div>
        )

      case 'organizers':
        return (
          <div className="dash-card">
            <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <h3 className="dash-card-title">
                <Building size={18} color="var(--brand-gold)" />
                <span>Organizer Management & Verification</span>
              </h3>
              <span className="dash-badge dash-badge-gold">
                {organizers.filter((o) => o.verified).length} verified of {organizers.length} total
              </span>
            </div>

            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Organization Name</th>
                    <th>Official Email</th>
                    <th>Registered Date</th>
                    <th>Status</th>
                    <th>Verification Action</th>
                  </tr>
                </thead>
                <tbody>
                  {organizers.map((o) => (
                    <tr key={o.id}>
                      <td style={{ fontWeight: 600 }}>{o.org_name || 'Organizer'}</td>
                      <td>{o.email}</td>
                      <td style={{ fontSize: 12 }}>{fmtDT(o.created_at)}</td>
                      <td>
                        <span className={`dash-badge ${o.verified ? 'dash-badge-approved' : 'dash-badge-pending'}`}>
                          {o.verified ? 'Verified' : 'Pending Review'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`dash-btn dash-btn-sm ${o.verified ? 'dash-btn-danger' : 'dash-btn-success'}`}
                          onClick={() => handleToggleOrganizerVerification(o)}
                        >
                          {o.verified ? 'Revoke Verification' : 'Verify Organizer'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )

      case 'events':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Calendar size={18} color="var(--brand-gold)" />
                <span>Global Event Oversight</span>
              </h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Monitor and inspect all published and draft events across Bengaluru zones.
            </p>
          </div>
        )

      case 'attendees':
        return (
          <div className="dash-card">
            <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <h3 className="dash-card-title">
                <CalendarCheck size={18} color="var(--brand-gold)" />
                <span>Global Attendee Registrations</span>
              </h3>
              <button
                type="button"
                className="dash-btn dash-btn-secondary dash-btn-sm"
                onClick={exportRegistrationsCsv}
              >
                <Download size={14} />
                <span>Export Registrations CSV</span>
              </button>
            </div>

            {/* Filters Row */}
            <div className="dash-filters-row">
              <div className="dash-search-box">
                <Search />
                <input
                  type="text"
                  className="dash-input"
                  placeholder="Search name, email, college, event..."
                  value={regQ}
                  onChange={(e) => setRegQ(e.target.value)}
                />
              </div>

              <select
                className="dash-select"
                style={{ width: 'auto', maxWidth: '100%' }}
                value={regEvFilter}
                onChange={(e) => setRegEvFilter(e.target.value)}
              >
                <option value="">All Events</option>
                {uniqueRegEvents.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <input
                type="date"
                className="dash-input"
                style={{ width: 'auto' }}
                value={regFrom}
                onChange={(e) => setRegFrom(e.target.value)}
                title="From Date"
              />

              <input
                type="date"
                className="dash-input"
                style={{ width: 'auto' }}
                value={regTo}
                onChange={(e) => setRegTo(e.target.value)}
                title="To Date"
              />
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              Showing {filteredRegs.length} of {registrations.length} registrations
            </div>

            {filteredRegs.length === 0 ? (
              <div className="dash-empty-state">
                <CalendarCheck className="dash-empty-icon" />
                <h4 className="dash-empty-title">No matching registrations</h4>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Attendee</th>
                      <th>College</th>
                      <th>Event</th>
                      <th>Organizer</th>
                      <th>Registered At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegs.map((r, idx) => (
                      <tr key={idx}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.email}</div>
                        </td>
                        <td>{r.college || '-'}</td>
                        <td style={{ fontWeight: 600, color: 'var(--brand-gold)' }}>{r.event_title}</td>
                        <td style={{ fontSize: 12 }}>{r.organizer || '-'}</td>
                        <td style={{ fontSize: 12 }}>{fmtDT(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )

      case 'volunteers':
        return (
          <div className="dash-card">
            <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <h3 className="dash-card-title">
                <HandHeart size={18} color="var(--brand-gold)" />
                <span>Global Volunteer Applications Moderation</span>
              </h3>
              <button
                type="button"
                className="dash-btn dash-btn-secondary dash-btn-sm"
                onClick={exportVolunteersCsv}
              >
                <Download size={14} />
                <span>Export Volunteers CSV</span>
              </button>
            </div>

            {/* Filters */}
            <div className="dash-filters-row">
              <div className="dash-search-box">
                <Search />
                <input
                  type="text"
                  className="dash-input"
                  placeholder="Search applicant, college, role, event..."
                  value={volQ}
                  onChange={(e) => setVolQ(e.target.value)}
                />
              </div>

              <select
                className="dash-select"
                style={{ width: 'auto', maxWidth: '100%' }}
                value={volStatusFilter}
                onChange={(e) => setVolStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="declined">Declined</option>
              </select>

              <select
                className="dash-select"
                style={{ width: 'auto', maxWidth: '100%' }}
                value={volEvFilter}
                onChange={(e) => setVolEvFilter(e.target.value)}
              >
                <option value="">All Events</option>
                {uniqueVolEvents.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                className="dash-select"
                style={{ width: 'auto', maxWidth: '100%' }}
                value={volOrgFilter}
                onChange={(e) => setVolOrgFilter(e.target.value)}
              >
                <option value="">All Organizers</option>
                {uniqueVolOrgs.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              Showing {filteredVols.length} of {volunteerApps.length} applications
            </div>

            {filteredVols.length === 0 ? (
              <div className="dash-empty-state">
                <HandHeart className="dash-empty-icon" />
                <h4 className="dash-empty-title">No matching applications</h4>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Applicant</th>
                      <th>College</th>
                      <th>Event & Organizer</th>
                      <th>Role</th>
                      <th>Reason / Statement</th>
                      <th>Status</th>
                      <th>Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVols.map((v) => (
                      <tr key={v.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{v.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{v.email}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>{v.college || '-'}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{v.event_title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>by {v.organizer}</div>
                        </td>
                        <td style={{ color: 'var(--brand-gold)', fontWeight: 600 }}>{v.role || '-'}</td>
                        <td style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 220 }}>
                          {v.reason || '-'}
                        </td>
                        <td>
                          <span
                            className={`dash-badge ${
                              v.status === 'approved'
                                ? 'dash-badge-approved'
                                : v.status === 'declined'
                                ? 'dash-badge-declined'
                                : 'dash-badge-pending'
                            }`}
                            style={{ textTransform: 'capitalize' }}
                          >
                            {v.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {v.status !== 'approved' && (
                              <button
                                type="button"
                                className="dash-btn dash-btn-success dash-btn-sm"
                                onClick={() => handleSetVolunteerStatus(v.id, 'approved')}
                              >
                                Approve
                              </button>
                            )}
                            {v.status !== 'declined' && (
                              <button
                                type="button"
                                className="dash-btn dash-btn-danger dash-btn-sm"
                                onClick={() => handleSetVolunteerStatus(v.id, 'declined')}
                              >
                                Decline
                              </button>
                            )}
                            {v.status !== 'pending' && (
                              <button
                                type="button"
                                className="dash-btn dash-btn-secondary dash-btn-sm"
                                onClick={() => handleSetVolunteerStatus(v.id, 'pending')}
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )

      case 'payments':
        return <PaymentComingSoon role="admin" />

      case 'reports':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <FileText size={18} color="var(--brand-gold)" />
                <span>Platform Reports & Audit Logs</span>
              </h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Full cross-table compliance audit records and downloadable system activity reports.
            </p>
          </div>
        )

      case 'settings':
        return (
          <div className="dash-card" style={{ maxWidth: 540 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Settings size={18} color="var(--brand-gold)" />
                <span>Super Administrator Platform Settings</span>
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: 16, background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: '1px solid var(--border-default)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                  <div
                    className="dash-user-avatar"
                    style={{
                      width: 44,
                      height: 44,
                      fontSize: 16,
                      background: 'rgba(212,175,55,0.2)',
                      border: '1px solid var(--brand-gold)',
                      color: 'var(--brand-gold)',
                    }}
                  >
                    ZY
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
                      {ADMIN_NAME}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--brand-gold)' }}>
                      Super Administrator
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border-default)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Administrator Name:</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{ADMIN_NAME}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Authorized Email:</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{adminUser?.email || ADMIN_EMAIL}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Security Level:</span>
                    <span style={{ color: 'var(--success)', fontWeight: 600 }}>Root Super Admin</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="dash-btn dash-btn-danger"
                onClick={handleLogout}
                style={{ width: '100%', marginTop: 8 }}
              >
                Sign Out of Super Admin Suite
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
      role="admin"
      roleTitle="Super Admin Suite"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      userEmail={adminUser?.email || ADMIN_EMAIL}
      userName={ADMIN_NAME}
      onLogout={handleLogout}
      onClose={onClose}
    >
      {renderContent()}
    </DashboardLayout>
  )
}
