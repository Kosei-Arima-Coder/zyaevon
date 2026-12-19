import { useState } from 'react'
import logoImg from '../../assets/logo.png.jpeg'
import {
  Menu,
  X,
  LogOut,
  Bell,
} from 'lucide-react'
import './Dashboard.css'

export default function DashboardLayout({
  role = 'user', // 'user' | 'organizer' | 'admin'
  roleTitle = 'Dashboard',
  navItems = [],
  activeNav,
  onNavChange,
  userEmail = '',
  userName = '',
  userAvatar = null,
  onLogout,
  onClose,
  headerAction = null,
  statusMessage = null, // { text: '', ok: false }
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)

  const handleNavClick = (id) => {
    onNavChange(id)
    setMobileMenuOpen(false)
  }

  const activeItem = navItems.find((item) => item.id === activeNav) || navItems[0]

  const getRoleBadge = () => {
    switch (role) {
      case 'admin':
        return (
          <span className="dash-role-pill" style={{ color: '#E5A000', borderColor: 'rgba(229,160,0,0.4)' }}>
            Super Admin
          </span>
        )
      case 'organizer':
        return (
          <span className="dash-role-pill">
            Organizer Suite
          </span>
        )
      default:
        return (
          <span className="dash-role-pill" style={{ color: '#AEB4BA', borderColor: 'rgba(174,180,186,0.4)' }}>
            User Dashboard
          </span>
        )
    }
  }

  const initials = (userName || userEmail || 'Z')
    .substring(0, 2)
    .toUpperCase()

  return (
    <div className="dashboard-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className="dashboard-layout">
        {/* Mobile Sidebar Overlay Backdrop */}
        {mobileMenuOpen && (
          <div
            className="dash-sidebar-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Sidebar */}
        <aside className={`dash-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
          <div className="dash-sidebar-header">
            <div className="dash-brand-wrap">
              <img src={logoImg} alt="Zyaevon" className="dash-brand-logo" />
              <div>
                <span className="dash-brand-text">Zyaevon</span>
                <div>{getRoleBadge()}</div>
              </div>
            </div>
            {mobileMenuOpen && (
              <button
                className="dash-menu-toggle"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                type="button"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <nav className="dash-sidebar-nav" aria-label="Dashboard Navigation">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeNav === item.id
              return (
                <button
                  key={item.id}
                  className={`dash-nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item.id)}
                  type="button"
                >
                  {Icon && <Icon className="dash-nav-icon" />}
                  <span className="dash-nav-label">{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                    <span className="dash-nav-badge">{item.badge}</span>
                  )}
                  {item.comingSoon && (
                    <span className="dash-nav-coming-soon">Soon</span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="dash-sidebar-footer">
            <div className="dash-user-snippet">
              <div className="dash-user-avatar">
                {userAvatar ? <img src={userAvatar} alt={userName} /> : initials}
              </div>
              <div className="dash-user-info">
                <span className="dash-user-name">{userName || 'Account'}</span>
                <span className="dash-user-role">{userEmail || roleTitle}</span>
              </div>
            </div>
            {onLogout && (
              <button
                className="dash-logout-btn"
                onClick={onLogout}
                title="Log out"
                aria-label="Log out"
                type="button"
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="dash-main">
          {/* Topbar */}
          <header className="dash-topbar">
            <div className="dash-topbar-left">
              <button
                className="dash-menu-toggle"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label="Open navigation"
                type="button"
              >
                <Menu size={18} />
              </button>
              <h1 className="dash-page-title">
                {activeItem?.icon && <activeItem.icon size={20} color="var(--brand-gold)" />}
                <span>{activeItem?.label || roleTitle}</span>
              </h1>
            </div>

            <div className="dash-topbar-right">
              {headerAction}

              <div style={{ position: 'relative' }}>
                <button
                  className="dash-btn dash-btn-secondary dash-btn-sm"
                  type="button"
                  onClick={() => setShowNotifications(!showNotifications)}
                  title="Notifications"
                  aria-label="Notifications"
                >
                  <Bell size={15} />
                </button>
                {showNotifications && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '120%',
                      width: 'min(260px, calc(100vw - 24px))',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 8,
                      padding: 12,
                      zIndex: 100,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                      fontSize: 12,
                    }}
                  >
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
                      Notifications
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      No new notifications at this time.
                    </div>
                  </div>
                )}
              </div>

              {onClose && (
                <button
                  className="dash-close-btn"
                  onClick={onClose}
                  type="button"
                  title="Return to Public Website"
                  aria-label="Return to Public Website"
                >
                  <X size={15} />
                  <span className="dash-close-label">Exit</span>
                </button>
              )}
            </div>
          </header>

          {/* Status Message Banner */}
          {statusMessage && statusMessage.text && (
            <div
              style={{
                padding: '10px 24px',
                background: statusMessage.ok ? 'rgba(34,160,107,0.15)' : 'rgba(220,84,84,0.15)',
                borderBottom: `1px solid ${statusMessage.ok ? 'var(--success)' : 'var(--danger)'}`,
                color: statusMessage.ok ? 'var(--success)' : 'var(--danger)',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Body Content */}
          <main className="dash-content-body">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
