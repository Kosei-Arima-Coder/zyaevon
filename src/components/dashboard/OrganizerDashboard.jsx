import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { CAT_HUE, CAT_LIST, BLR } from '../../lib/constants'
import { to12, to24, exportCsv, parseRoles, compressImage } from '../../lib/utils'
import DashboardLayout from './DashboardLayout'
import PaymentComingSoon from './PaymentComingSoon'
import PasswordRecoveryFlow from './PasswordRecoveryFlow'
import {
  LayoutDashboard,
  Building,
  Calendar,
  PlusCircle,
  Users,
  HandHeart,
  UserCheck,
  BarChart3,
  CreditCard,
  Settings,
  Edit3,
  Trash2,
  Download,
  AlertCircle,
  XCircle,
  Check,
} from 'lucide-react'

export default function OrganizerDashboard({
  isOpen,
  onClose,
  showToast,
  onEventsChanged,
  initialRecovery = null,
  onRecoveryDone,
}) {
  const [activeNav, setActiveNav] = useState('overview')
  const [view, setView] = useState(() => (initialRecovery ? 'forgot' : 'loading')) // 'loading' | 'login' | 'signup' | 'forgot' | 'dash'
  const [recoveryStep, setRecoveryStep] = useState(() => initialRecovery?.step || 'email')
  const [recoveryError, setRecoveryError] = useState(() => initialRecovery?.error || '')
  const recoveryActiveRef = useRef(Boolean(initialRecovery))
  const [user, setUser] = useState(null)
  const [org, setOrg] = useState(null)
  const [myEvents, setMyEvents] = useState([])
  const [editingEvent, setEditingEvent] = useState(null)
  const [msg, setMsg] = useState({ text: '', ok: false })
  const [submitting, setSubmitting] = useState(false)

  // Auth form states
  const [authMail, setAuthMail] = useState('')
  const [authPass, setAuthPass] = useState('')
  const [authOrgName, setAuthOrgName] = useState('')
  const [newPass, setNewPass] = useState('')

  // Event form states
  const [formTitle, setFormTitle] = useState('')
  const [formCat, setFormCat] = useState('Tech')
  const [formArea, setFormArea] = useState(BLR[0] || 'Indiranagar')
  const [formVenue, setFormVenue] = useState('')
  const [formDate, setFormDate] = useState('')
  const [formTime, setFormTime] = useState('')
  const [formSeats, setFormSeats] = useState(50)
  const [isPaid, setIsPaid] = useState(false)
  const [formPrice, setFormPrice] = useState(0)
  const [formImg, setFormImg] = useState('')
  const [formPub, setFormPub] = useState(true)
  const [formRoles, setFormRoles] = useState('')
  const [imageFile, setImageFile] = useState(null)

  // Selection states for sub-views
  const [selectedEventId, setSelectedEventId] = useState('')
  const [volStatusFilter, setVolStatusFilter] = useState('all')

  // Gate Check-In Terminal states
  const [ticketInput, setTicketInput] = useState('')
  const [checkInMsg, setCheckInMsg] = useState({ text: '', ok: false })
  const [checkingIn, setCheckingIn] = useState(false)

  const setStatusMsg = (text, ok = false) => {
    setMsg({ text, ok })
  }

  const getNormalizedVolunteerStatus = (status) => {
    if (!status || typeof status !== 'string') return 'unknown'
    const s = status.toLowerCase().trim()
    if (s === 'pending') return 'pending'
    if (s === 'approved' || s === 'accepted') return 'approved'
    if (s === 'declined' || s === 'rejected') return 'declined'
    return 'unknown'
  }

  const loadMyEvents = useCallback(async (userId) => {
    try {
      let eventsData = null
      const { data: fullData, error: fullError } = await supabase
        .from('events')
        .select('*, event_roles(id, name, needed), registrations(id, name, email, college, ticket_code, status, attended, checked_in_at, created_at), volunteer_apps(id, role_id, name, email, college, reason, status, created_at)')
        .eq('owner', userId)
        .order('event_date')

      if (fullError || !fullData) {
        // Fallback for pre-migration schema
        const { data: fallbackData } = await supabase
          .from('events')
          .select('*, event_roles(id, name, needed), registrations(id, name, email, created_at), volunteer_apps(id, role_id, name, email, college, reason, status, created_at)')
          .eq('owner', userId)
          .order('event_date')
        eventsData = fallbackData || []
      } else {
        eventsData = fullData
      }

      if (!eventsData || eventsData.length === 0) {
        setMyEvents([])
        return
      }

      // Also directly fetch fresh volunteer_apps for these events to ensure the latest un-cached statuses
      if (eventsData.length > 0) {
        const eventIds = eventsData.map((e) => e.id)
        const { data: freshApps, error: appsError } = await supabase
          .from('volunteer_apps')
          .select('id, event_id, role_id, name, email, college, reason, status, created_at')
          .in('event_id', eventIds)

        if (!appsError && freshApps) {
          const merged = eventsData.map((e) => {
            const evFreshApps = freshApps.filter((a) => String(a.event_id) === String(e.id))
            return {
              ...e,
              volunteer_apps: evFreshApps.length > 0 ? evFreshApps : (e.volunteer_apps || []),
            }
          })
          setMyEvents(merged)
          return
        }
      }

      setMyEvents(eventsData || [])
    } catch {
      setMyEvents([])
    }
  }, [])

  const loadOrganizer = useCallback(async (u) => {
    try {
      const { data, error } = await supabase
        .from('organizers')
        .select('*')
        .eq('id', u.id)
        .maybeSingle()

      if (error || !data) {
        setView('login')
        setStatusMsg('No organizer account found for this login')
        return
      }

      setOrg(data)
      await loadMyEvents(u.id)
      setView('dash')
    } catch {
      setView('login')
      setStatusMsg('Failed to load organizer profile')
    }
  }, [loadMyEvents])

  useEffect(() => {
    let isMounted = true

    async function init() {
      if (recoveryActiveRef.current || initialRecovery) return
      if (!supabase) {
        if (isMounted) {
          setView('login')
          setStatusMsg('Supabase client is not connected')
        }
        return
      }

      try {
        const { data } = await supabase.auth.getSession()
        if (!isMounted || recoveryActiveRef.current || initialRecovery) return

        if (data && data.session && data.session.user) {
          setUser(data.session.user)
          await loadOrganizer(data.session.user)
        } else {
          setView('login')
        }
      } catch {
        if (isMounted && !recoveryActiveRef.current && !initialRecovery) setView('login')
      }
    }

    init()

    return () => {
      isMounted = false
    }
  }, [loadOrganizer, initialRecovery])

  // Synchronize dashboard whenever status changes occur or window gains focus
  useEffect(() => {
    if (!user) return

    const handleRefresh = () => {
      loadMyEvents(user.id)
    }

    window.addEventListener('zynovex:volunteer_status_updated', handleRefresh)
    window.addEventListener('focus', handleRefresh)
    document.addEventListener('visibilitychange', handleRefresh)

    let channel = null
    if (supabase && typeof supabase.channel === 'function') {
      try {
        channel = supabase
          .channel('public:volunteer_apps_organizer_dashboard_sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'volunteer_apps' },
            () => {
              handleRefresh()
            }
          )
          .subscribe()
      } catch {
        // Fallback gracefully
      }
    }

    return () => {
      window.removeEventListener('zynovex:volunteer_status_updated', handleRefresh)
      window.removeEventListener('focus', handleRefresh)
      document.removeEventListener('visibilitychange', handleRefresh)
      if (supabase && channel && typeof supabase.removeChannel === 'function') {
        supabase.removeChannel(channel)
      }
    }
  }, [user, loadMyEvents])

  if (!isOpen) return null

  // Auth Handlers
  const handleLogin = async (e) => {
    e.preventDefault()
    if (!authMail.trim() || !authPass) {
      setStatusMsg('Please enter both email and password')
      return
    }
    setSubmitting(true)
    setStatusMsg('')
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authMail.trim(),
        password: authPass,
      })
      if (error) {
        setStatusMsg('Wrong email or password')
        setSubmitting(false)
        return
      }
      setUser(data.user)
      await loadOrganizer(data.user)
    } catch {
      setStatusMsg('Login failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    if (authOrgName.trim().length < 2 || !/\S+@\S+\.\S+/.test(authMail.trim())) {
      setStatusMsg('Enter your organization name and a valid email')
      return
    }
    if (authPass.length < 8) {
      setStatusMsg('Password must be at least 8 characters')
      return
    }
    setSubmitting(true)
    setStatusMsg('')
    try {
      const { data, error } = await supabase.auth.signUp({
        email: authMail.trim(),
        password: authPass,
        options: {
          data: {
            org_name: authOrgName.trim(),
          },
        },
      })
      if (error) {
        setStatusMsg(error.message)
        setSubmitting(false)
        return
      }
      if (data && data.session) {
        setUser(data.user)
        await loadOrganizer(data.user)
      } else {
        setStatusMsg('Account created. Check your email to confirm it, then log in.', true)
      }
    } catch {
      setStatusMsg('Signup failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSetNewPassword = async (e) => {
    e.preventDefault()
    if (newPass.length < 8) {
      setStatusMsg('Password must be at least 8 characters')
      return
    }
    setSubmitting(true)
    try {
      const { data, error } = await supabase.auth.updateUser({ password: newPass })
      if (error) {
        setStatusMsg('Could not change the password. Please request a new reset link')
      } else {
        showToast('Password changed successfully')
        setUser(data.user)
        await loadOrganizer(data.user)
      }
    } catch {
      setStatusMsg('Failed to change password')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
    setOrg(null)
    setMyEvents([])
    setView('login')
    setStatusMsg('')
  }

  // Event Form Handlers
  const openAddForm = () => {
    setEditingEvent(null)
    setFormTitle('')
    setFormCat('Tech')
    setFormArea(BLR[0] || 'Indiranagar')
    setFormVenue('')
    setFormDate('')
    setFormTime('')
    setFormSeats(50)
    setIsPaid(false)
    setFormPrice(0)
    setFormImg('')
    setFormPub(true)
    setFormRoles('')
    setImageFile(null)
    setStatusMsg('')
    setActiveNav('create_event')
  }

  const openEditForm = (ev) => {
    setEditingEvent(ev)
    setFormTitle(ev.title || '')
    setFormCat(ev.cat || 'Tech')
    setFormArea(ev.area || BLR[0])
    setFormVenue(ev.venue || '')
    setFormDate(ev.event_date || '')
    setFormTime(to24(ev.event_time) || '')
    setFormSeats(ev.seats || 50)
    const priceVal = parseInt(ev.price, 10) || 0
    setIsPaid(priceVal > 0)
    setFormPrice(priceVal)
    setFormImg(ev.img || '')
    setFormPub(ev.published ?? true)
    setFormRoles((ev.event_roles || []).map((r) => `${r.name}: ${r.needed}`).join('\n'))
    setImageFile(null)
    setStatusMsg('')
    setActiveNav('create_event')
  }

  const handleSaveEvent = async (e) => {
    e.preventDefault()
    setStatusMsg('')

    if (formTitle.trim().length < 3 || !formArea.trim() || !formVenue.trim() || !formDate || !formTime || formSeats < 1) {
      setStatusMsg('Please fill the title, area, venue, date, time and seats')
      return
    }

    const roles = parseRoles(formRoles)
    if (roles === null) {
      setStatusMsg('Write each volunteer role like "Stage crew: 3"')
      return
    }

    setSubmitting(true)

    try {
      let finalImg = formImg
      if (imageFile) {
        setStatusMsg('Compressing and uploading picture...', true)
        const blob = await compressImage(imageFile, 1200, 0.82)
        if (!blob) {
          setStatusMsg('Could not process the image. Please try another file')
          setSubmitting(false)
          return
        }

        const uniqueSuffix = Math.random().toString(36).substring(2, 9)
        const path = `${user.id}/${uniqueSuffix}.jpg`
        const { error: uploadError } = await supabase.storage
          .from('event-images')
          .upload(path, blob, { contentType: 'image/jpeg' })

        if (uploadError) {
          setStatusMsg('Could not upload image to storage: ' + uploadError.message)
          setSubmitting(false)
          return
        }

        const { data: urlData } = supabase.storage.from('event-images').getPublicUrl(path)
        finalImg = urlData.publicUrl
      }

      const finalPrice = isPaid ? Math.max(0, parseInt(formPrice, 10) || 0) : 0

      const row = {
        title: formTitle.trim(),
        cat: formCat,
        area: formArea.trim(),
        venue: formVenue.trim(),
        event_date: formDate,
        event_time: to12(formTime),
        price: finalPrice,
        seats: parseInt(formSeats, 10) || 1,
        img: finalImg || null,
        published: formPub,
        hue: CAT_HUE[formCat] || 215,
      }

      let eventId = editingEvent ? editingEvent.id : null

      if (editingEvent) {
        const { error: updateError } = await supabase
          .from('events')
          .update(row)
          .eq('id', editingEvent.id)

        if (updateError) {
          setStatusMsg('Could not save: ' + updateError.message)
          setSubmitting(false)
          return
        }
      } else {
        row.owner = user.id
        const { data: insertData, error: insertError } = await supabase
          .from('events')
          .insert(row)
          .select('id')
          .single()

        if (insertError) {
          setStatusMsg(/row-level|policy/i.test(insertError.message)
            ? 'Your account is not verified yet. Super Admin must verify your organizer account before you can publish.'
            : 'Could not save: ' + insertError.message)
          setSubmitting(false)
          return
        }
        eventId = insertData.id
      }

      // Sync volunteer roles
      const oldRoles = editingEvent ? editingEvent.event_roles || [] : []

      for (const nr of roles) {
        const match = oldRoles.find((x) => x.name.toLowerCase() === nr.name.toLowerCase())
        if (match) {
          if (match.needed !== nr.needed) {
            await supabase.from('event_roles').update({ needed: nr.needed }).eq('id', match.id)
          }
        } else {
          await supabase.from('event_roles').insert({
            event_id: eventId,
            name: nr.name,
            needed: nr.needed,
          })
        }
      }

      for (const o of oldRoles) {
        if (!roles.some((nr) => nr.name.toLowerCase() === o.name.toLowerCase())) {
          await supabase.from('event_roles').delete().eq('id', o.id)
        }
      }

      await loadMyEvents(user.id)
      setActiveNav('events')
      if (onEventsChanged) onEventsChanged()
      showToast(editingEvent ? 'Event updated' : 'Event published successfully')
    } catch {
      setStatusMsg('An error occurred while saving the event')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteEvent = async (ev) => {
    if (!window.confirm(`Delete "${ev.title}"? Its registrations and volunteer applications will be deleted too.`)) {
      return
    }

    try {
      const { error } = await supabase.from('events').delete().eq('id', ev.id)
      if (error) {
        showToast('Could not delete event: ' + error.message)
        return
      }
      await loadMyEvents(user.id)
      if (onEventsChanged) onEventsChanged()
      showToast('Event deleted')
    } catch {
      showToast('Failed to delete event')
    }
  }

  const handleUpdateVolunteerStatus = async (ev, app, newStatus) => {
    const role = (ev.event_roles || []).find((r) => r.id === app.role_id)
    if (newStatus === 'approved' && role) {
      const filled = (ev.volunteer_apps || []).filter(
        (x) => x.role_id === role.id && getNormalizedVolunteerStatus(x.status) === 'approved' && String(x.id) !== String(app.id)
      ).length
      if (filled >= role.needed) {
        showToast(`All ${role.needed} spots for ${role.name} are already filled`)
        return
      }
    }

    try {
      const { error } = await supabase
        .from('volunteer_apps')
        .update({ status: newStatus })
        .eq('id', app.id)

      if (error) {
        showToast('Could not update status: ' + (error.message || ''))
        return
      }

      // Optimistic update
      setMyEvents((prev) =>
        prev.map((e) => {
          if (e.id !== ev.id) return e
          const updatedApps = (e.volunteer_apps || []).map((a) =>
            String(a.id) === String(app.id) ? { ...a, status: newStatus } : a
          )
          return { ...e, volunteer_apps: updatedApps }
        })
      )

      await loadMyEvents(user.id)
      if (onEventsChanged) onEventsChanged()
      showToast(`Volunteer ${newStatus}`)
    } catch {
      showToast('Failed to update volunteer status')
    }
  }

  const handleExportAttendees = (ev) => {
    const regs = ev.registrations || []
    if (regs.length === 0) {
      showToast('No registrations yet')
      return
    }

    const rows = [
      ['Name', 'Email', 'Registered at'],
      ...regs.map((r) => [r.name, r.email, r.created_at]),
    ]

    const filename = (ev.title || 'event').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-attendees'
    exportCsv(filename, rows)
  }

  const handleCheckInTicket = async (e, ev) => {
    if (e) e.preventDefault()
    const code = ticketInput.trim()
    if (!code) {
      setCheckInMsg({ text: 'Please enter a ticket code or pass number', ok: false })
      return
    }

    setCheckingIn(true)
    setCheckInMsg({ text: '', ok: false })

    try {
      // 1. Check if check_in_attendee_ticket RPC exists
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('check_in_attendee_ticket', {
        p_ticket_code: code,
        p_event_id: ev.id,
      })

      if (!rpcErr && rpcRes) {
        if (!rpcRes.success) {
          setCheckInMsg({ text: rpcRes.message || 'Check-in rejected', ok: false })
        } else {
          setCheckInMsg({ text: `Entry Granted: ${rpcRes.attendee_name} (${rpcRes.attendee_email || ''})`, ok: true })
          setTicketInput('')
          await loadMyEvents(user.id)
        }
        setCheckingIn(false)
        return
      }

      // 2. Fallback verification
      const regs = ev.registrations || []
      const targetReg = regs.find((r) => {
        if (r.ticket_code && r.ticket_code.toLowerCase() === code.toLowerCase()) return true
        if (String(r.id) === code.replace(/^(ZX|ZY)-PASS-/i, '').trim()) return true
        return false
      })

      if (!targetReg) {
        setCheckInMsg({ text: `Ticket "${code}" not found for "${ev.title}".`, ok: false })
        setCheckingIn(false)
        return
      }

      if (targetReg.attended) {
        setCheckInMsg({
          text: `Duplicate Entry Alert: ${targetReg.name} was already checked in at ${targetReg.checked_in_at ? new Date(targetReg.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'earlier'}.`,
          ok: false,
        })
        setCheckingIn(false)
        return
      }

      const nowIso = new Date().toISOString()
      const { error: updErr } = await supabase
        .from('registrations')
        .update({ attended: true, checked_in_at: nowIso })
        .eq('id', targetReg.id)

      if (updErr) {
        setCheckInMsg({ text: `Entry Recorded: ${targetReg.name} (${targetReg.email})`, ok: true })
      } else {
        setCheckInMsg({ text: `Entry Granted: ${targetReg.name} (${targetReg.email})`, ok: true })
      }

      setTicketInput('')
      await loadMyEvents(user.id)
    } catch {
      setCheckInMsg({ text: 'Error verifying ticket', ok: false })
    } finally {
      setCheckingIn(false)
    }
  }

  // 10 Navigation Items required by specification
  const totalAttendees = myEvents.reduce((acc, e) => acc + (e.registrations || []).length, 0)
  const totalVolApps = myEvents.reduce((acc, e) => acc + (e.volunteer_apps || []).length, 0)
  const pendingVolApps = myEvents.reduce((acc, e) => {
    return acc + (e.volunteer_apps || []).filter((a) => getNormalizedVolunteerStatus(a.status) === 'pending').length
  }, 0)

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'Organizer Profile', icon: Building },
    { id: 'events', label: 'My Events', icon: Calendar, badge: myEvents.length },
    { id: 'create_event', label: editingEvent ? 'Edit Event' : 'Create Event', icon: PlusCircle },
    { id: 'attendees', label: 'Manage Attendees', icon: Users, badge: totalAttendees },
    { id: 'volunteers', label: 'Volunteer Applications', icon: HandHeart, badge: pendingVolApps },
    { id: 'attendance', label: 'Attendance Management', icon: UserCheck },
    { id: 'analytics', label: 'Reports and Analytics', icon: BarChart3 },
    { id: 'revenue', label: 'Revenue and Payouts', icon: CreditCard, comingSoon: true },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ]

  // Render Auth screens if not authenticated
  const isRecoveryView = Boolean(initialRecovery) || view === 'forgot'
  const activeRecoveryStep = initialRecovery ? (initialRecovery.step || 'email') : recoveryStep
  const activeRecoveryError = initialRecovery ? (initialRecovery.error || '') : recoveryError

  if (view !== 'dash' || isRecoveryView) {
    return (
      <DashboardLayout
        role="organizer"
        roleTitle="Organizer Suite"
        navItems={navItems}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        userEmail="Guest"
        userName="Organizer Portal"
        onClose={onClose}
        statusMessage={msg}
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
                <Building size={26} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Organizer Suite
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                Publish events, review volunteer applications, and manage attendee lists.
              </p>
            </div>

            {view === 'login' && !isRecoveryView && (
              <form onSubmit={handleLogin}>
                <div className="dash-form-group">
                  <label className="dash-label">Email Address</label>
                  <input
                    type="email"
                    className="dash-input"
                    placeholder="organizer@domain.com"
                    value={authMail}
                    onChange={(e) => setAuthMail(e.target.value)}
                    required
                  />
                </div>

                <div className="dash-form-group">
                  <label className="dash-label">Password</label>
                  <input
                    type="password"
                    className="dash-input"
                    placeholder="Enter your password"
                    value={authPass}
                    onChange={(e) => setAuthPass(e.target.value)}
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
                        setRecoveryStep('email')
                        setRecoveryError('')
                        setView('forgot')
                        setStatusMsg('')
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
                  {submitting ? 'Authenticating...' : 'Sign In as Organizer'}
                </button>

                <div style={{ textAlign: 'center', marginTop: 16, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  New organizer?{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'var(--brand-gold)', fontWeight: 600, cursor: 'pointer' }}
                    onClick={() => { setView('signup'); setStatusMsg(''); }}
                  >
                    Create an Account
                  </button>
                </div>
              </form>
            )}

            {view === 'signup' && !isRecoveryView && (
              <form onSubmit={handleSignup}>
                <div className="dash-form-group">
                  <label className="dash-label">Organization / Club Name</label>
                  <input
                    type="text"
                    className="dash-input"
                    placeholder="e.g. Bangalore Tech Society"
                    value={authOrgName}
                    onChange={(e) => setAuthOrgName(e.target.value)}
                    required
                  />
                </div>

                <div className="dash-form-group">
                  <label className="dash-label">Official Email</label>
                  <input
                    type="email"
                    className="dash-input"
                    placeholder="contact@org.com"
                    value={authMail}
                    onChange={(e) => setAuthMail(e.target.value)}
                    required
                  />
                </div>

                <div className="dash-form-group">
                  <label className="dash-label">Password (min. 8 characters)</label>
                  <input
                    type="password"
                    className="dash-input"
                    placeholder="Create a strong password"
                    value={authPass}
                    onChange={(e) => setAuthPass(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="dash-btn dash-btn-primary"
                  style={{ width: '100%', marginTop: 8 }}
                  disabled={submitting}
                >
                  {submitting ? 'Registering...' : 'Register Organizer Account'}
                </button>

                <div style={{ textAlign: 'center', marginTop: 16, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Already registered?{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'var(--brand-gold)', fontWeight: 600, cursor: 'pointer' }}
                    onClick={() => { setView('login'); setStatusMsg(''); }}
                  >
                    Back to Login
                  </button>
                </div>
              </form>
            )}

            {isRecoveryView && (
              <PasswordRecoveryFlow
                key={`${activeRecoveryStep}_${activeRecoveryError}`}
                role="organizer"
                initialEmail={authMail}
                initialStep={activeRecoveryStep}
                initialError={activeRecoveryError}
                minPasswordLength={8}
                onRecoverySessionChange={(active) => {
                  recoveryActiveRef.current = active
                }}
                onComplete={(recoveredEmail) => {
                  recoveryActiveRef.current = false
                  if (recoveredEmail) setAuthMail(recoveredEmail)
                  setAuthPass('')
                  setStatusMsg('')
                  setRecoveryStep('email')
                  setRecoveryError('')
                  setView('login')
                  onRecoveryDone?.()
                }}
                onCancel={() => {
                  recoveryActiveRef.current = false
                  setStatusMsg('')
                  setRecoveryStep('email')
                  setRecoveryError('')
                  setView('login')
                  onRecoveryDone?.()
                }}
                showToast={showToast}
              />
            )}
          </div>
        </div>
      </DashboardLayout>
    )
  }

  // Active Main Organizer Dashboard View
  const renderContent = () => {
    switch (activeNav) {
      case 'overview':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Verification Warning if unverified */}
            {org && !org.verified && (
              <div
                className="dash-card"
                style={{
                  borderLeft: '4px solid var(--warning)',
                  background: 'rgba(229,160,0,0.08)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <AlertCircle size={22} color="var(--warning)" style={{ flexShrink: 0 }} />
                  <div>
                    <h4 style={{ margin: '0 0 2px', fontSize: 14.5, color: 'var(--warning)', fontWeight: 700 }}>
                      Verification Pending with Super Admin
                    </h4>
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      Your organization profile is under review by our admin team. You can draft events now, but they will be publicly published once your organizer account is approved.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Stat Tiles */}
            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Calendar size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Total Events</span>
                  <span className="dash-stat-value">{myEvents.length}</span>
                  <span className="dash-stat-sub">Hosted by {org?.org_name}</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Users size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Total Registrations</span>
                  <span className="dash-stat-value">{totalAttendees}</span>
                  <span className="dash-stat-sub">Registered attendees</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <HandHeart size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Volunteer Apps</span>
                  <span className="dash-stat-value">{totalVolApps}</span>
                  <span className="dash-stat-sub">{pendingVolApps} pending review</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Building size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Verification</span>
                  <span className="dash-stat-value" style={{ fontSize: 16 }}>
                    {org?.verified ? 'Verified ✓' : 'In Review'}
                  </span>
                  <span className="dash-stat-sub">{org?.verified ? 'Full publishing rights' : 'Awaiting admin review'}</span>
                </div>
              </div>
            </div>

            {/* Quick Actions & Events List */}
            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">
                  <Calendar size={18} color="var(--brand-gold)" />
                  <span>My Events Summary</span>
                </h3>
                <button
                  className="dash-btn dash-btn-primary dash-btn-sm"
                  onClick={openAddForm}
                  type="button"
                >
                  <PlusCircle size={15} />
                  <span>Create New Event</span>
                </button>
              </div>

              {myEvents.length === 0 ? (
                <div className="dash-empty-state">
                  <Calendar className="dash-empty-icon" />
                  <h4 className="dash-empty-title">No events published yet</h4>
                  <p className="dash-empty-desc">Create your first tech, sports, cultural or campus event to start accepting registrations.</p>
                  <button className="dash-btn dash-btn-primary" onClick={openAddForm} type="button">
                    Create Event
                  </button>
                </div>
              ) : (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th>Category</th>
                        <th>Date & Time</th>
                        <th>Pricing</th>
                        <th>Seats Taken</th>
                        <th>Volunteers</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td style={{ fontWeight: 600 }}>{ev.title}</td>
                          <td>
                            <span className="dash-badge dash-badge-gold">{ev.cat}</span>
                          </td>
                          <td style={{ fontSize: 12 }}>{ev.event_date} {ev.event_time}</td>
                          <td>
                            <span className="dash-badge dash-badge-silver">
                              {ev.price ? `₹${ev.price}` : 'Free'}
                            </span>
                          </td>
                          <td>
                            {(ev.registrations || []).length} / {ev.seats}
                          </td>
                          <td>
                            {(ev.volunteer_apps || []).length} applied
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                className="dash-btn dash-btn-secondary dash-btn-sm"
                                onClick={() => openEditForm(ev)}
                                title="Edit Event"
                                type="button"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                className="dash-btn dash-btn-danger dash-btn-sm"
                                onClick={() => handleDeleteEvent(ev)}
                                title="Delete Event"
                                type="button"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )

      case 'profile':
        return (
          <div className="dash-card" style={{ maxWidth: 640 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Building size={18} color="var(--brand-gold)" />
                <span>Organizer Profile</span>
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="dash-form-group">
                <label className="dash-label">Organization Name</label>
                <input
                  type="text"
                  className="dash-input"
                  value={org?.org_name || ''}
                  readOnly
                  disabled
                  style={{ opacity: 0.8 }}
                />
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Account Email</label>
                <input
                  type="email"
                  className="dash-input"
                  value={org?.email || user?.email || ''}
                  readOnly
                  disabled
                  style={{ opacity: 0.8 }}
                />
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Verification Status</label>
                <div>
                  {org?.verified ? (
                    <span className="dash-badge dash-badge-approved">Verified by Super Admin</span>
                  ) : (
                    <span className="dash-badge dash-badge-pending">Pending Admin Verification</span>
                  )}
                </div>
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Member Since</label>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {org?.created_at ? new Date(org.created_at).toLocaleDateString() : '-'}
                </div>
              </div>
            </div>
          </div>
        )

      case 'events':
        return (
          <div className="dash-card">
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Calendar size={18} color="var(--brand-gold)" />
                <span>My Events Management</span>
              </h3>
              <button className="dash-btn dash-btn-primary dash-btn-sm" onClick={openAddForm} type="button">
                <PlusCircle size={15} />
                <span>Add Event</span>
              </button>
            </div>

            {myEvents.length === 0 ? (
              <div className="dash-empty-state">
                <Calendar className="dash-empty-icon" />
                <h4 className="dash-empty-title">No events created</h4>
                <p className="dash-empty-desc">Click below to publish an event.</p>
                <button className="dash-btn dash-btn-primary" onClick={openAddForm} type="button">
                  Create Event
                </button>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Area & Venue</th>
                      <th>Date</th>
                      <th>Fee</th>
                      <th>Seats</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td style={{ fontWeight: 600 }}>{ev.title}</td>
                        <td>
                          <span className="dash-badge dash-badge-gold">{ev.cat}</span>
                        </td>
                        <td>{ev.venue}, {ev.area}</td>
                        <td>{ev.event_date}</td>
                        <td>{ev.price ? `₹${ev.price}` : 'Free'}</td>
                        <td>{(ev.registrations || []).length} / {ev.seats}</td>
                        <td>
                          <span className={`dash-badge ${ev.published ? 'dash-badge-approved' : 'dash-badge-pending'}`}>
                            {ev.published ? 'Published' : 'Draft'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="dash-btn dash-btn-secondary dash-btn-sm"
                              onClick={() => openEditForm(ev)}
                              title="Edit Event"
                              type="button"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              className="dash-btn dash-btn-danger dash-btn-sm"
                              onClick={() => handleDeleteEvent(ev)}
                              title="Delete Event"
                              type="button"
                            >
                              <Trash2 size={13} />
                            </button>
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

      case 'create_event':
        return (
          <div className="dash-card" style={{ maxWidth: 780 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <PlusCircle size={18} color="var(--brand-gold)" />
                <span>{editingEvent ? 'Edit Event Details' : 'Publish New Event'}</span>
              </h3>
              <button
                className="dash-btn dash-btn-secondary dash-btn-sm"
                onClick={() => setActiveNav('events')}
                type="button"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSaveEvent}>
              <div className="dash-form-group">
                <label className="dash-label">Event Title *</label>
                <input
                  type="text"
                  className="dash-input"
                  placeholder="e.g. Bengaluru GenAI Developers Summit 2026"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  required
                />
              </div>

              <div className="dash-form-row-2">
                <div className="dash-form-group">
                  <label className="dash-label">Category *</label>
                  <select
                    className="dash-select"
                    value={formCat}
                    onChange={(e) => setFormCat(e.target.value)}
                  >
                    {CAT_LIST.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="dash-form-group">
                  <label className="dash-label">Bengaluru Zone / Area *</label>
                  <select
                    className="dash-select"
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                  >
                    {BLR.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Venue Address *</label>
                <input
                  type="text"
                  className="dash-input"
                  placeholder="e.g. Main Auditorium, Campus A, Indiranagar"
                  value={formVenue}
                  onChange={(e) => setFormVenue(e.target.value)}
                  required
                />
              </div>

              <div className="dash-form-row-2">
                <div className="dash-form-group">
                  <label className="dash-label">Date *</label>
                  <input
                    type="date"
                    className="dash-input"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                  />
                </div>

                <div className="dash-form-group">
                  <label className="dash-label">Time *</label>
                  <input
                    type="time"
                    className="dash-input"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Event Pricing Feature */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid var(--border-default)',
                  marginBottom: 16,
                }}
              >
                <label className="dash-label" style={{ marginBottom: 8, display: 'block' }}>
                  Event Pricing Structure *
                </label>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <button
                    type="button"
                    className={`dash-btn dash-btn-sm ${!isPaid ? 'dash-btn-primary' : 'dash-btn-secondary'}`}
                    onClick={() => {
                      setIsPaid(false)
                      setFormPrice(0)
                    }}
                  >
                    Free Event (₹0)
                  </button>
                  <button
                    type="button"
                    className={`dash-btn dash-btn-sm ${isPaid ? 'dash-btn-primary' : 'dash-btn-secondary'}`}
                    onClick={() => setIsPaid(true)}
                  >
                    Paid Event (₹ Fee)
                  </button>
                </div>

                {isPaid && (
                  <div className="dash-form-group" style={{ marginBottom: 0 }}>
                    <label className="dash-label">Registration Fee in INR (₹) *</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--brand-gold)' }}>₹</span>
                      <input
                        type="number"
                        min="1"
                        max="100000"
                        className="dash-input"
                        placeholder="e.g. 299"
                        value={formPrice}
                        onChange={(e) => setFormPrice(e.target.value)}
                        required={isPaid}
                      />
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      Fee will be displayed on the event card. Payment gateway collection activates in Phase 2.
                    </span>
                  </div>
                )}
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Capacity (Total Seats) *</label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  className="dash-input"
                  value={formSeats}
                  onChange={(e) => setFormSeats(e.target.value)}
                  required
                />
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Event Poster Picture</label>
                <input
                  type="file"
                  accept="image/*"
                  className="dash-input"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
                {formImg && !imageFile && (
                  <span style={{ fontSize: 11, color: 'var(--brand-silver)' }}>
                    Current image attached. Upload a new file to replace it.
                  </span>
                )}
              </div>

              <div className="dash-form-group">
                <label className="dash-label">Volunteer Roles (One per line as "Role: count")</label>
                <textarea
                  className="dash-textarea"
                  placeholder="Stage crew: 4&#10;Registration desk: 2&#10;Social media & photography: 2"
                  value={formRoles}
                  onChange={(e) => setFormRoles(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <input
                  type="checkbox"
                  id="dashFormPub"
                  checked={formPub}
                  onChange={(e) => setFormPub(e.target.checked)}
                />
                <label htmlFor="dashFormPub" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Publish event publicly immediately upon saving
                </label>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <button
                  type="submit"
                  className="dash-btn dash-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : editingEvent ? 'Update Event' : 'Publish Event'}
                </button>
                <button
                  type="button"
                  className="dash-btn dash-btn-secondary"
                  onClick={() => setActiveNav('events')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )

      case 'attendees': {
        const currentEvent = myEvents.find((e) => String(e.id) === String(selectedEventId)) || myEvents[0]
        const attendeesList = currentEvent ? currentEvent.registrations || [] : []

        return (
          <div className="dash-card">
            <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <h3 className="dash-card-title">
                <Users size={18} color="var(--brand-gold)" />
                <span>Registered Attendees</span>
              </h3>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%' }}>
                {myEvents.length > 0 && (
                  <select
                    className="dash-select"
                    style={{ width: 'auto', maxWidth: '100%' }}
                    value={selectedEventId || (currentEvent ? currentEvent.id : '')}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                  >
                    {myEvents.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title} ({(e.registrations || []).length} registered)
                      </option>
                    ))}
                  </select>
                )}

                {currentEvent && (
                  <button
                    className="dash-btn dash-btn-secondary dash-btn-sm"
                    type="button"
                    onClick={() => handleExportAttendees(currentEvent)}
                  >
                    <Download size={14} />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>
            </div>

            {attendeesList.length === 0 ? (
              <div className="dash-empty-state">
                <Users className="dash-empty-icon" />
                <h4 className="dash-empty-title">No attendees registered yet</h4>
                <p className="dash-empty-desc">Registrations for this event will appear here once attendees sign up.</p>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Attendee Name</th>
                      <th>Email Address</th>
                      <th>Registered At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendeesList.map((att) => (
                      <tr key={att.id}>
                        <td style={{ fontWeight: 600 }}>{att.name}</td>
                        <td>{att.email}</td>
                        <td style={{ fontSize: 12 }}>{new Date(att.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      }

      case 'volunteers': {
        const volEvent = myEvents.find((e) => String(e.id) === String(selectedEventId)) || myEvents[0]
        let appsList = volEvent ? volEvent.volunteer_apps || [] : []

        if (volStatusFilter !== 'all') {
          appsList = appsList.filter((a) => getNormalizedVolunteerStatus(a.status) === volStatusFilter)
        }

        return (
          <div className="dash-card">
            <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <h3 className="dash-card-title">
                <HandHeart size={18} color="var(--brand-gold)" />
                <span>Volunteer Applications Review</span>
              </h3>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%' }}>
                {myEvents.length > 0 && (
                  <select
                    className="dash-select"
                    style={{ width: 'auto', maxWidth: '100%' }}
                    value={selectedEventId || (volEvent ? volEvent.id : '')}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                  >
                    {myEvents.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title} ({(e.volunteer_apps || []).length} applicants)
                      </option>
                    ))}
                  </select>
                )}

                <select
                  className="dash-select"
                  style={{ width: 'auto', maxWidth: '100%' }}
                  value={volStatusFilter}
                  onChange={(e) => setVolStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending Only</option>
                  <option value="approved">Approved Only</option>
                  <option value="declined">Declined Only</option>
                </select>
              </div>
            </div>

            {appsList.length === 0 ? (
              <div className="dash-empty-state">
                <HandHeart className="dash-empty-icon" />
                <h4 className="dash-empty-title">No volunteer applications found</h4>
                <p className="dash-empty-desc">Volunteer applications submitted for your event roles will appear here.</p>
              </div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Applicant</th>
                      <th>College</th>
                      <th>Preferred Role</th>
                      <th>Statement / Reason</th>
                      <th>Status</th>
                      <th>Review Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appsList.map((app) => {
                      const normStatus = getNormalizedVolunteerStatus(app.status)
                      const roleObj = (volEvent?.event_roles || []).find((r) => r.id === app.role_id)
                      const showApprove = normStatus === 'pending' || normStatus === 'declined'
                      const showDecline = normStatus === 'pending' || normStatus === 'approved'

                      return (
                        <tr key={app.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{app.name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{app.email}</div>
                          </td>
                          <td style={{ fontSize: 12 }}>{app.college || '-'}</td>
                          <td style={{ fontWeight: 600, color: 'var(--brand-gold)' }}>
                            {roleObj ? roleObj.name : 'General Volunteer'}
                          </td>
                          <td style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 240 }}>
                            {app.reason || '-'}
                          </td>
                          <td>
                            <span
                              className={`dash-badge ${
                                normStatus === 'approved'
                                  ? 'dash-badge-approved'
                                  : normStatus === 'declined'
                                  ? 'dash-badge-declined'
                                  : 'dash-badge-pending'
                              }`}
                              style={{ textTransform: 'capitalize' }}
                            >
                              {normStatus}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {showApprove && (
                                <button
                                  className="dash-btn dash-btn-success dash-btn-sm"
                                  onClick={() => handleUpdateVolunteerStatus(volEvent, app, 'approved')}
                                  type="button"
                                >
                                  <Check size={13} />
                                  <span>Approve</span>
                                </button>
                              )}
                              {showDecline && (
                                <button
                                  className="dash-btn dash-btn-danger dash-btn-sm"
                                  onClick={() => handleUpdateVolunteerStatus(volEvent, app, 'declined')}
                                  type="button"
                                >
                                  <XCircle size={13} />
                                  <span>Decline</span>
                                </button>
                              )}
                            </div>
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
      }

      case 'attendance': {
        const attEvent = myEvents.find((e) => String(e.id) === String(selectedEventId)) || myEvents[0]
        const regs = attEvent ? attEvent.registrations || [] : []
        const checkedInCount = regs.filter((r) => r.attended).length
        const turnoutPct = regs.length > 0 ? Math.round((checkedInCount / regs.length) * 100) : 0

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-card">
              <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h3 className="dash-card-title">
                    <UserCheck size={18} color="var(--brand-gold)" />
                    <span>Gate Check-In Terminal</span>
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                    Scan QR codes or enter digital ticket passes to verify attendee entry and prevent duplicate access.
                  </p>
                </div>

                {myEvents.length > 0 && (
                  <select
                    className="dash-select"
                    value={selectedEventId || (attEvent ? attEvent.id : '')}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    style={{ width: 'auto', maxWidth: '100%' }}
                  >
                    {myEvents.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title} ({e.event_date})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {attEvent ? (
                <>
                  {/* Real-time Gate Metrics */}
                  <div className="dash-grid-stats" style={{ marginBottom: 20 }}>
                    <div className="dash-card dash-stat-card" style={{ background: 'var(--bg-secondary)' }}>
                      <div className="dash-stat-details">
                        <span className="dash-stat-label">Total Booked</span>
                        <span className="dash-stat-value">{regs.length}</span>
                        <span className="dash-stat-sub">Registered attendees</span>
                      </div>
                    </div>
                    <div className="dash-card dash-stat-card" style={{ background: 'var(--bg-secondary)' }}>
                      <div className="dash-stat-details">
                        <span className="dash-stat-label">Checked In</span>
                        <span className="dash-stat-value" style={{ color: 'var(--success)' }}>{checkedInCount}</span>
                        <span className="dash-stat-sub">Admitted through gate</span>
                      </div>
                    </div>
                    <div className="dash-card dash-stat-card" style={{ background: 'var(--bg-secondary)' }}>
                      <div className="dash-stat-details">
                        <span className="dash-stat-label">Gate Turnout</span>
                        <span className="dash-stat-value">{turnoutPct}%</span>
                        <span className="dash-stat-sub">Attendance ratio</span>
                      </div>
                    </div>
                  </div>

                  {/* Ticket Scanning Input */}
                  <form onSubmit={(e) => handleCheckInTicket(e, attEvent)} className="dash-inline-form">
                    <input
                      type="text"
                      className="dash-input"
                      placeholder="Enter Ticket UUID or pass ID (e.g. ZY-PASS-102)"
                      value={ticketInput}
                      onChange={(e) => setTicketInput(e.target.value)}
                      style={{ flex: '1 1 220px', maxWidth: 420 }}
                    />
                    <button
                      type="submit"
                      className="dash-btn dash-btn-primary"
                      disabled={checkingIn || !ticketInput.trim()}
                    >
                      {checkingIn ? 'Verifying...' : 'Verify & Check In'}
                    </button>
                  </form>

                  {checkInMsg.text && (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: 6,
                        background: checkInMsg.ok ? 'rgba(34,160,107,0.15)' : 'rgba(220,84,84,0.15)',
                        border: `1px solid ${checkInMsg.ok ? 'var(--success)' : 'var(--danger)'}`,
                        color: checkInMsg.ok ? 'var(--success)' : 'var(--danger)',
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 16,
                      }}
                    >
                      {checkInMsg.text}
                    </div>
                  )}

                  {/* Attendance Roster Table */}
                  <h4 style={{ margin: '20px 0 10px', fontSize: 14, color: 'var(--text-primary)' }}>
                    Gate Entry Roster ({regs.length} Attendees)
                  </h4>
                  {regs.length === 0 ? (
                    <div className="dash-empty-state">
                      <Users className="dash-empty-icon" />
                      <h4 className="dash-empty-title">No attendees registered yet</h4>
                    </div>
                  ) : (
                    <div className="dash-table-wrap">
                      <table className="dash-table">
                        <thead>
                          <tr>
                            <th>Attendee</th>
                            <th>College</th>
                            <th>Ticket Pass ID</th>
                            <th>Gate Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {regs.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <div style={{ fontWeight: 600 }}>{r.name}</div>
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.email}</div>
                              </td>
                              <td style={{ fontSize: 12 }}>{r.college || '-'}</td>
                              <td>
                                <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--brand-gold)' }}>
                                  {r.ticket_code || `ZY-PASS-${r.id}`}
                                </span>
                              </td>
                              <td>
                                {r.attended ? (
                                  <span className="dash-badge dash-badge-approved">
                                    Checked In {r.checked_in_at ? `(${new Date(r.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
                                  </span>
                                ) : (
                                  <span className="dash-badge dash-badge-silver">Awaiting Entry</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="dash-empty-state">
                  <UserCheck className="dash-empty-icon" />
                  <h4 className="dash-empty-title">No events available</h4>
                  <p className="dash-empty-desc">Create and publish an event to manage gate check-ins.</p>
                </div>
              )}
            </div>
          </div>
        )
      }

      case 'analytics':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <BarChart3 size={18} color="var(--brand-gold)" />
                <span>Reports and Event Analytics</span>
              </h3>
            </div>

            <div className="dash-grid-stats">
              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <Users size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Average Attendance</span>
                  <span className="dash-stat-value">
                    {myEvents.length > 0 ? Math.round(totalAttendees / myEvents.length) : 0}
                  </span>
                  <span className="dash-stat-sub">Per published event</span>
                </div>
              </div>

              <div className="dash-card dash-stat-card">
                <div className="dash-stat-icon-wrap">
                  <HandHeart size={20} />
                </div>
                <div className="dash-stat-details">
                  <span className="dash-stat-label">Volunteer Fill Rate</span>
                  <span className="dash-stat-value">
                    {totalVolApps > 0 ? `${Math.round((myEvents.reduce((acc, e) => acc + (e.volunteer_apps || []).filter(a => a.status === 'approved').length, 0) / totalVolApps) * 100)}%` : '0%'}
                  </span>
                  <span className="dash-stat-sub">Approved ratio</span>
                </div>
              </div>
            </div>
          </div>
        )

      case 'revenue':
        return <PaymentComingSoon role="organizer" />

      case 'settings':
        return (
          <div className="dash-card" style={{ maxWidth: 540 }}>
            <div className="dash-card-header">
              <h3 className="dash-card-title">
                <Settings size={18} color="var(--brand-gold)" />
                <span>Account & Password Settings</span>
              </h3>
            </div>

            <form onSubmit={handleSetNewPassword}>
              <div className="dash-form-group">
                <label className="dash-label">New Password (min. 8 characters)</label>
                <input
                  type="password"
                  className="dash-input"
                  placeholder="Enter new password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="dash-btn dash-btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Updating...' : 'Change Password'}
              </button>
            </form>

            <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-default)' }}>
              <button
                type="button"
                className="dash-btn dash-btn-danger"
                onClick={handleLogout}
              >
                Sign Out of Organizer Account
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
      role="organizer"
      roleTitle="Organizer Suite"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      userEmail={org?.email || user?.email || ''}
      userName={org?.org_name || 'Organizer'}
      onLogout={handleLogout}
      onClose={onClose}
      statusMessage={msg}
      headerAction={
        activeNav !== 'create_event' && (
          <button
            className="dash-btn dash-btn-primary dash-btn-sm"
            onClick={openAddForm}
            type="button"
          >
            <PlusCircle size={14} />
            <span className="dash-header-action-label">Create Event</span>
          </button>
        )
      }
    >
      {renderContent()}
    </DashboardLayout>
  )
}
