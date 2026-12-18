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
        <span className="contact">
          <a href="mailto:zyaevon7@gmail.com">zyaevon7@gmail.com</a>
          {' · '}
          <a href="https://www.linkedin.com/company/zyaevon/" target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
        </span>
      </div>
    </footer>
  )
}
