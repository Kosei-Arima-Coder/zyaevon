export default function Footer() {
  return (
    <footer id="verified-organizers">
      <div className="wrap">
        <span className="chrome" style={{ font: '400 15px var(--display)', letterSpacing: '0.25em' }}>
          Zyaevon
        </span>
        <span>
          Every organizer is verified and every event is approved by our team before it goes live.
        </span>
        <span>Bengaluru, India</span>
        <div className="contact">
          <a className="contact-mail" href="mailto:zyaevon7@gmail.com">
            zyaevon7@gmail.com
          </a>
          <span className="contact-sep" aria-hidden="true">·</span>
          <div className="social-links" aria-label="Social media links">
            <a
              className="social-link"
              href="https://www.instagram.com/_zyaevon?hvrq=OXdkdG41MDB6Znhy"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow ZYAEVON on Instagram"
            >
              <svg
                className="social-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
              <span>Instagram</span>
            </a>
            <span className="contact-sep" aria-hidden="true">·</span>
            <a
              className="social-link"
              href="https://www.linkedin.com/company/zyaevon/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow ZYAEVON on LinkedIn"
            >
              <svg
                className="social-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                <rect x="2" y="9" width="4" height="12" />
                <circle cx="4" cy="4" r="2" />
              </svg>
              <span>LinkedIn</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
