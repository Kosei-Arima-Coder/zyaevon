import { useState } from 'react'
import logoImg from '../assets/logo.png.jpeg'

export default function Navbar({ onOpenOrgModal, onOpenUserModal }) {
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLinkClick = () => {
    setMenuOpen(false)
  }

  return (
    <header>
      <div className="wrap nav">
        <a className="logo" href="#top" aria-label="Zyaevon home">
          <img className="logo-img" src={logoImg} alt="Zyaevon" />
          <span className="chrome">Zyaevon</span>
        </a>

        <button
          className="menu"
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav className={'links' + (menuOpen ? ' open' : '')} aria-label="Main" onClick={handleLinkClick}>
          <a href="#discover">Discover events</a>
          <a href="#volunteer">Volunteer</a>
          <a href="#user" onClick={(e) => { e.preventDefault(); onOpenUserModal && onOpenUserModal(); }}>
            Student Portal
          </a>
          <a href="#organizers">For organizers</a>
          <a href="#verified-organizers">Verified organizers</a>
        </nav>

        <button
          className="btn"
          type="button"
          onClick={onOpenUserModal}
        >
          Student Portal
        </button>

        <button
          className="btn solid"
          type="button"
          onClick={onOpenOrgModal}
        >
          Manage events
        </button>
      </div>
    </header>
  )
}
