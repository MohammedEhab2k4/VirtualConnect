import React from 'react';
import { Link } from 'react-router-dom';
import './LandingPage.css';

export default function LandingPage() {
  const features = [
    { icon: '🎥', title: 'HD Video Calls', desc: 'Crystal clear peer-to-peer video using WebRTC technology' },
    { icon: '💬', title: 'Live Chat', desc: 'Chat with participants in real time during meetings' },
    { icon: '🖥️', title: 'Screen Sharing', desc: 'Share your screen with one click — presentations made easy' },
    { icon: '📋', title: 'Meeting History', desc: 'Review past meetings, duration, and participants' },
    { icon: '🔒', title: 'Secure Rooms', desc: 'Private rooms with unique IDs and JWT authentication' },
    { icon: '⚡', title: 'Instant Join', desc: 'Share a room code and teammates join in seconds' },
  ];

  return (
    <div className="landing">
      <nav className="landing-nav">
        <div className="landing-brand">📹 Virtual<span>Connect</span></div>
        <div className="landing-nav-actions">
          <Link to="/login" className="btn btn-ghost">Sign in</Link>
          <Link to="/login?tab=register" className="btn btn-primary">Get Started Free</Link>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-badge">✨ Built with React + WebRTC + Socket.io</div>
        <h1 className="hero-title">
          Connect Face to Face,<br />
          <span className="gradient-text">Anywhere in the World</span>
        </h1>
        <p className="hero-subtitle">
          Professional video conferencing with real-time video, live chat, screen sharing,
          and full meeting history. No downloads needed.
        </p>
        <div className="hero-actions">
          <Link to="/login?tab=register" className="btn btn-primary btn-lg">
            🚀 Start a Meeting Free
          </Link>
          <Link to="/login" className="btn btn-ghost btn-lg">Sign In</Link>
        </div>
        <div className="hero-stats">
          <div className="stat"><span>WebRTC</span><label>P2P Video</label></div>
          <div className="stat-divider" />
          <div className="stat"><span>Socket.io</span><label>Real-time</label></div>
          <div className="stat-divider" />
          <div className="stat"><span>PostgreSQL</span><label>History</label></div>
        </div>
      </section>

      <section className="features">
        <h2 className="section-title">Everything you need for great meetings</h2>
        <div className="features-grid">
          {features.map(f => (
            <div key={f.title} className="feature-card">
              <div className="feature-icon">{f.icon}</div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta">
        <h2>Ready to connect?</h2>
        <p>Create your free account and start your first meeting in seconds.</p>
        <Link to="/login?tab=register" className="btn btn-primary btn-lg">
          Get Started — It's Free
        </Link>
      </section>

      <footer className="landing-footer">
        <p>© 2024 VirtualConnect · Built by Mohammed Ehab</p>
      </footer>
    </div>
  );
}
