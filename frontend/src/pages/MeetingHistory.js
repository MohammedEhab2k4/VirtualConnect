import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { meetingAPI } from '../services/api';
import Navbar from '../components/Navbar';
import './MeetingHistory.css';

export default function MeetingHistory() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    meetingAPI.history()
      .then(d => setMeetings(d.meetings || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const fmtDate = d => d ? new Date(d).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const fmtDuration = m => !m ? '< 1m' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-dark)' }}>
      <Navbar />
      <div className="page">
        <div className="page-header">
          <h1 className="page-title">📋 Meeting History</h1>
          <p className="page-subtitle">All your past and active meetings</p>
        </div>

        {loading && <div style={{ color: 'var(--text-secondary)', padding: '48px 0', display: 'flex', gap: 12, alignItems: 'center' }}><div className="spinner" />Loading...</div>}

        {!loading && meetings.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">📭</div>
            <h3>No meetings yet</h3>
            <p>Your meetings will appear here once you host or join one.</p>
            <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => navigate('/dashboard')}>Start a Meeting</button>
          </div>
        )}

        {!loading && meetings.length > 0 && (
          <div className="history-list">
            {meetings.map(m => (
              <div key={m.id} className="history-card">
                <div className="history-card-left">
                  <div className="history-icon">{m.status === 'active' ? '🔴' : '✅'}</div>
                  <div className="history-info">
                    <div className="history-title">{m.title}</div>
                    <div className="history-meta">
                      <span>🏠 <code>{m.room_id}</code></span>
                      <span>👤 {m.host_name || 'Unknown'}</span>
                      {m.is_host && <span className="host-tag">You hosted</span>}
                    </div>
                    <div className="history-dates">
                      <span>📅 {fmtDate(m.started_at)}</span>
                      {m.ended_at && <span style={{ color: 'var(--text-secondary)' }}>→ {fmtDate(m.ended_at)}</span>}
                    </div>
                  </div>
                </div>
                <div className="history-card-right">
                  <div className="history-stats">
                    <div className="hstat"><span>{fmtDuration(m.duration_minutes)}</span><label>Duration</label></div>
                    <div className="hstat"><span>{m.participant_count || '—'}</span><label>Participants</label></div>
                  </div>
                  <div className={`badge ${m.status === 'active' ? 'badge-active' : 'badge-ended'}`}>
                    {m.status === 'active' ? '● Active' : '✓ Ended'}
                  </div>
                  {m.status === 'active' && (
                    <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={() => navigate(`/room/${m.room_id}`)}>
                      Rejoin
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
