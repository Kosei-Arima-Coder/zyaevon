import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import './App.css'
import { supabase } from './lib/supabase'
import { DEFAULT_EVENTS } from './lib/constants'
import { need } from './lib/utils'

import Navbar from './components/Navbar'
import Hero from './components/Hero'
import IntroSection from './components/IntroSection'
import EventGrid from './components/EventGrid'
import RolesSection from './components/RolesSection'
import Footer from './components/Footer'
import RegistrationModal from './components/RegistrationModal'
import OrganizerModal from './components/OrganizerModal'
import AdminModal from './components/AdminModal'
import UserDashboard from './components/dashboard/UserDashboard'
import Toast from './components/Toast'

function readInitialRecoveryState() {
  try {
    const search = new URLSearchParams(window.location.search)
    const hashRaw = window.location.hash ? window.location.hash.replace(/^#/, '') : ''
    const hash = new URLSearchParams(hashRaw)

    const paramRole = search.get('recovery')
    const validParamRole = ['user', 'organizer', 'admin'].includes(paramRole) ? paramRole : null

    const isRecoveryHash = hash.get('type') === 'recovery'
    const urlError =
      hash.get('error_description') ||
      search.get('error_description') ||
      hash.get('error') ||
      search.get('error')
    const errorCode = hash.get('error_code') || search.get('error_code')
    const isRecoveryError = Boolean(
      urlError && (validParamRole || errorCode === 'otp_expired' || /expired|invalid|recovery/i.test(urlError))
    )

    let storedRole = null
    try {
      const s = sessionStorage.getItem('zy_recovery_role')
      if (['user', 'organizer', 'admin'].includes(s)) storedRole = s
    } catch {
      // Ignore storage errors
    }

    const basePath = (import.meta.env.BASE_URL || '/zyaevon/').replace(/\/$/, '')
    const isOnAdminRoute =
      window.location.pathname === `${basePath}/admin` ||
      window.location.pathname.endsWith('/admin')

    const resolvedRole = validParamRole || storedRole || (isOnAdminRoute ? 'admin' : 'user')

    return {
      hasRecoveryHash: isRecoveryHash,
      hasRecoveryError: isRecoveryError,
      resolvedRole,
      hasUrlParams: Boolean(validParamRole || isRecoveryHash || isRecoveryError),
      errorMessage: isRecoveryError
        ? 'Your recovery link is invalid or has expired. Please request a new recovery link.'
        : '',
    }
  } catch {
    return {
      hasRecoveryHash: false,
      hasRecoveryError: false,
      resolvedRole: 'user',
      hasUrlParams: false,
      errorMessage: '',
    }
  }
}

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const [initialRecovery] = useState(() => readInitialRecoveryState())
  const [events, setEvents] = useState(() => {
    try {
      const cached = localStorage.getItem('zx_cache')
      if (cached) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Only preserve genuine remote events from Supabase; filter out any fabricated events
          const genuine = parsed.filter((e) => e && e.remote === true)
          if (genuine.length > 0) return genuine
        }
      }
    } catch {
      // Ignore localStorage read errors
    }
    return DEFAULT_EVENTS
  })

  const [selectedCat, setSelectedCat] = useState('All')
  const [volOnly, setVolOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedArea, setSelectedArea] = useState('')

  // Modals state
  const [regModal, setRegModal] = useState({ isOpen: false, event: null, mode: 'attend' })
  const [userModalOpen, setUserModalOpen] = useState(() => (
    (initialRecovery.hasRecoveryHash || initialRecovery.hasRecoveryError) &&
    initialRecovery.resolvedRole === 'user'
  ))
  const [orgModalOpen, setOrgModalOpen] = useState(() => (
    (initialRecovery.hasRecoveryHash || initialRecovery.hasRecoveryError) &&
    initialRecovery.resolvedRole === 'organizer'
  ))
  const [recoveryTarget, setRecoveryTarget] = useState(() => {
    if (initialRecovery.hasRecoveryHash) {
      return { role: initialRecovery.resolvedRole, step: 'reset', error: '' }
    }
    if (initialRecovery.hasRecoveryError) {
      return { role: initialRecovery.resolvedRole, step: 'email', error: initialRecovery.errorMessage }
    }
    return null
  })

  // Toast state
  const [toast, setToast] = useState({ message: '', isVisible: false })
  const toastTimer = useRef(null)

  const showToast = useCallback((message) => {
    setToast({ message, isVisible: true })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, isVisible: false }))
    }, 2800)
  }, [])

  // Load live events from Supabase events_public view
  const loadRemoteEvents = useCallback(async () => {
    if (!supabase) {
      setEvents([])
      return
    }

    try {
      const { data, error } = await supabase
        .from('events_public')
        .select('*')
        .order('event_date')

      if (error) {
        setEvents([])
        return
      }

      if (!data || data.length === 0) {
        setEvents([])
        try {
          localStorage.setItem('zx_cache', JSON.stringify([]))
        } catch {
          // Ignore localStorage quota errors
        }
        return
      }

      const remoteEvents = data.map((x) => ({
        id: x.id,
        remote: true,
        title: x.title,
        cat: x.cat,
        area: x.area,
        venue: x.venue,
        date: x.event_date,
        time: x.event_time,
        price: x.price || 0,
        seats: x.seats || 0,
        taken: x.taken || 0,
        org: x.org,
        hue: x.hue || 215,
        img: x.img || '',
        roles: (x.roles || []).map((q) => [q.name, q.open]),
        roleIds: (x.roles || []).map((q) => q.id),
      }))

      setEvents(remoteEvents)
      try {
        localStorage.setItem('zx_cache', JSON.stringify(remoteEvents))
      } catch {
        // Ignore localStorage quota errors
      }
    } catch {
      setEvents([])
    }
  }, [])

  useEffect(() => {
    let active = true

    async function fetchOnMount() {
      if (!supabase) {
        if (active) setEvents([])
        return
      }
      try {
        const { data, error } = await supabase
          .from('events_public')
          .select('*')
          .order('event_date')

        if (!active) return

        if (error || !data || data.length === 0) {
          setEvents([])
          try {
            localStorage.setItem('zx_cache', JSON.stringify([]))
          } catch {
            // Ignore storage errors
          }
          return
        }

        const remoteEvents = data.map((x) => ({
          id: x.id,
          remote: true,
          title: x.title,
          cat: x.cat,
          area: x.area,
          venue: x.venue,
          date: x.event_date,
          time: x.event_time,
          price: x.price || 0,
          seats: x.seats || 0,
          taken: x.taken || 0,
          org: x.org,
          hue: x.hue || 215,
          img: x.img || '',
          roles: (x.roles || []).map((q) => [q.name, q.open]),
          roleIds: (x.roles || []).map((q) => q.id),
        }))

        setEvents(remoteEvents)
        try {
          localStorage.setItem('zx_cache', JSON.stringify(remoteEvents))
        } catch {
          // Ignore storage errors
        }
      } catch {
        if (active) setEvents([])
      }
    }

    fetchOnMount()

    const cleanRecoveryUrl = () => {
      if (!initialRecovery.hasUrlParams) return
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('recovery')
        url.searchParams.delete('error')
        url.searchParams.delete('error_code')
        url.searchParams.delete('error_description')
        window.history.replaceState(null, '', url.pathname + url.search)
      } catch {
        // Ignore history errors
      }
    }

    if (supabase) {
      if (initialRecovery.hasUrlParams) {
        supabase.auth.getSession().finally(() => {
          if (active) cleanRecoveryUrl()
        })
      }

      const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
        if (!active || event !== 'PASSWORD_RECOVERY') return

        let targetRole = initialRecovery.resolvedRole
        if (!['user', 'organizer', 'admin'].includes(targetRole)) {
          targetRole = location.pathname === '/admin' ? 'admin' : 'user'
        }

        setRecoveryTarget({ role: targetRole, step: 'reset', error: '' })
        if (targetRole === 'admin') {
          if (location.pathname !== '/admin') {
            navigate('/admin', { replace: true })
          }
        } else if (targetRole === 'organizer') {
          setOrgModalOpen(true)
        } else {
          setUserModalOpen(true)
        }
        cleanRecoveryUrl()
      })

      return () => {
        active = false
        authListener?.subscription?.unsubscribe()
      }
    }

    return () => {
      active = false
    }
  }, [initialRecovery, location.pathname, navigate])

  // Filtered events
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return events.filter((e) => {
      const matchesCat = selectedCat === 'All' || e.cat === selectedCat
      const matchesArea = !selectedArea || e.area === selectedArea
      const matchesVol = !volOnly || need(e) > 0
      const matchesSearch =
        !q ||
        (e.title + ' ' + e.venue + ' ' + e.org + ' ' + e.area)
          .toLowerCase()
          .includes(q)

      return matchesCat && matchesArea && matchesVol && matchesSearch
    })
  }, [events, selectedCat, selectedArea, volOnly, searchQuery])

  // Dynamic statistics
  const totalVolunteerSpots = useMemo(() => {
    return events.reduce((acc, e) => acc + need(e), 0)
  }, [events])

  const uniqueOrganizersCount = useMemo(() => {
    return new Set(events.map((e) => e.org).filter(Boolean)).size
  }, [events])

  const availableAreas = useMemo(() => {
    return Array.from(new Set(events.map((e) => e.area).filter(Boolean)))
  }, [events])

  // Handlers
  const handleOpenRegister = (ev) => {
    setRegModal({ isOpen: true, event: ev, mode: 'attend' })
  }

  const handleOpenVolunteer = (ev) => {
    setRegModal({ isOpen: true, event: ev, mode: 'vol' })
  }

  const handleRegistrationSuccess = () => {
    loadRemoteEvents()
  }

  const handleShowVolunteers = () => {
    setVolOnly(true)
    const element = document.getElementById('discover')
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const publicPage = (
    <>
      <Navbar
        onOpenOrgModal={() => setOrgModalOpen(true)}
        onOpenUserModal={() => setUserModalOpen(true)}
      />

      <main id="top">
        <Hero />

        <IntroSection
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedArea={selectedArea}
          onAreaChange={setSelectedArea}
          eventCount={events.length}
          volunteerSpots={totalVolunteerSpots}
          organizerCount={uniqueOrganizersCount}
          availableAreas={availableAreas}
        />

        <EventGrid
          events={filteredEvents}
          totalCount={events.length}
          selectedCat={selectedCat}
          onSelectCat={setSelectedCat}
          volOnly={volOnly}
          onToggleVolOnly={setVolOnly}
          onOpenRegister={handleOpenRegister}
          onOpenVolunteer={handleOpenVolunteer}
        />

        <RolesSection
          onShowVolunteers={handleShowVolunteers}
          onOpenOrgModal={() => setOrgModalOpen(true)}
          onOpenUserModal={() => setUserModalOpen(true)}
        />
      </main>

      <Footer />

      {regModal.isOpen && regModal.event && (
        <RegistrationModal
          key={`${regModal.event.id}_${regModal.mode}`}
          isOpen={regModal.isOpen}
          onClose={() => setRegModal((prev) => ({ ...prev, isOpen: false }))}
          event={regModal.event}
          initialMode={regModal.mode}
          onSuccess={handleRegistrationSuccess}
          showToast={showToast}
        />
      )}

      {userModalOpen && (
        <UserDashboard
          isOpen={userModalOpen}
          onClose={() => {
            setUserModalOpen(false)
            if (recoveryTarget?.role === 'user') setRecoveryTarget(null)
          }}
          events={events}
          onOpenRegister={handleOpenRegister}
          onOpenVolunteer={handleOpenVolunteer}
          showToast={showToast}
          initialRecovery={recoveryTarget?.role === 'user' ? recoveryTarget : null}
          onRecoveryDone={() => setRecoveryTarget(null)}
        />
      )}

      {orgModalOpen && (
        <OrganizerModal
          isOpen={orgModalOpen}
          onClose={() => {
            setOrgModalOpen(false)
            if (recoveryTarget?.role === 'organizer') setRecoveryTarget(null)
          }}
          showToast={showToast}
          onEventsChanged={loadRemoteEvents}
          initialRecovery={recoveryTarget?.role === 'organizer' ? recoveryTarget : null}
          onRecoveryDone={() => setRecoveryTarget(null)}
        />
      )}

      <Toast message={toast.message} isVisible={toast.isVisible} />
    </>
  )

  return (
    <Routes>
      <Route
        path="/admin"
        element={
          <>
            <AdminModal
              isOpen={true}
              onClose={() => {
                if (recoveryTarget?.role === 'admin') setRecoveryTarget(null)
                navigate('/', { replace: true })
              }}
              showToast={showToast}
              initialRecovery={recoveryTarget?.role === 'admin' ? recoveryTarget : null}
              onRecoveryDone={() => setRecoveryTarget(null)}
            />
            <Toast message={toast.message} isVisible={toast.isVisible} />
          </>
        }
      />
      <Route path="*" element={publicPage} />
    </Routes>
  )
}
