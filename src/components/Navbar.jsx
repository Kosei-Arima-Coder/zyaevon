import { useState, useEffect } from 'react'
import logoImg from '../assets/logo.png.jpeg'

export default function Navbar({ onOpenOrgModal, onOpenUserModal }) {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  const handleLinkClick = () => {
    setMenuOpen(false)
  }

  return (
    <header>
      <div className="wrap nav">
        <a className="logo" href="#top" aria-label="Zyaevon home" onClick={handleLinkClick}>
          <img className="logo-img" src={logoImg} alt="Zyaevon" />
          <span className="chrome">Zyaevon</span>
        </a>

        <button
          className={'menu' + (menuOpen ? ' open' : '')}
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Toggle menu'}
          aria-expanded={menuOpen}
          aria-controls="main-nav"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav
          id="main-nav"
          className={'links' + (menuOpen ? ' open' : '')}
          aria-label="Main"
          onClick={handleLinkClick}
        >
          <a href="#discover">Discover events</a>
          <a href="#volunteer">Volunteer</a>
          <a href="#organizers">For organizers</a>
          <a href="#verified-organizers">Verified organizers</a>
          <div className="nav-drawer-actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                setMenuOpen(false)
                onOpenUserModal && onOpenUserModal()
              }}
            >
              User Dashboard
            </button>
            <button
              className="btn solid"
              type="button"
              onClick={() => {
                setMenuOpen(false)
                onOpenOrgModal && onOpenOrgModal()
              }}
            >
              Manage events
            </button>
          </div>
        </nav>

        <div className="nav-actions">
          <button
            className="btn"
            type="button"
            onClick={onOpenUserModal}
          >
            User Dashboard
          </button>

          <button
            className="btn solid"
            type="button"
            onClick={onOpenOrgModal}
          >
            Manage events
          </button>
        </div>
      </div>
    </header>
  )
}
