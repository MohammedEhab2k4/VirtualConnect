import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { meetingAPI } from '../services/api';
import Navbar from '../components/Navbar';
import './Dashboard.css';

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setError('Please enter a meeting title'); return; }
    setLoading('create'); setError('');
    try {
      const data = await meetingAPI.create(title);
      navigate(`/room/${data.meeting.roomId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading('');
    }
  };

  const handleJoin = (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) { setError('Please enter a room code'); return; }
    navigate(`/room/${code}`);
  };

  const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="dashboard-page">
      <Navbar />
      <div className="page">
        <div className="dashboard-welcome">
          <div className="welcome-avatar">{initials}</div>
          <div>
            <h1 className="welcome-title">Welcome back, {user?.name?.split(' ')[0]}!</h1>
            <p className="welcome-sub">Ready to connect? Start or join a meeting below.</p>
          </div>
        </div>

        {error && <div className="dashboard-error">⚠️ {error}</div>}

        <div className="dashboard-grid">
          {/* Create Meeting */}
          <div className="card dashboard-card">
            <div className="card-header">
              <span className="card-icon">🎥</span>
              <h2>New Meeting</h2>
            </div>
            <p className="card-desc">Start an instant video meeting. Share the room code with participants.</p>
            <form onSubmit={handleCreate} className="card-form">
              <input
                className="input"
                placeholder="Meeting title e.g. Team Standup"
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
              <button className="btn btn-primary btn-lg" disabled={loading === 'create'}>
                {loading === 'create' ? '⏳ Creating...' : '🚀 Start Meeting'}
              </button>
            </form>
          </div>

          {/* Join Meeting */}
          <div className="card dashboard-card">
            <div className="card-header">
              <span className="card-icon">🔗</span>
              <h2>Join Meeting</h2>
            </div>
            <p className="card-desc">Have a room code? Enter it below to join an active meeting.</p>
            <form onSubmit={handleJoin} className="card-form">
              <input
                className="input"
                placeholder="Enter room code e.g. A3F2BC1D"
                value={joinCode}
                onChange={e => setJoinCode(e.target.value)}
                style={{ textTransform: 'uppercase', letterSpacing: '2px' }}
              />
              <button className="btn btn-ghost btn-lg" style={{ border: '1px solid var(--accent)', color: 'var(--accent)' }}>
                🔑 Join Meeting
              </button>
            </form>
          </div>
        </div>

        {/* Quick actions */}
        <div className="quick-actions">
          <h3 className="quick-title">Quick Actions</h3>
          <div className="quick-grid">
            <button className="quick-card" onClick={() => navigate('/history')}>
              <span className="quick-icon">📋</span>
              <span>Meeting History</span>
            </button>
            <button className="quick-card" onClick={() => {
              setTitle('Quick Meeting');
              setTimeout(() => document.querySelector('.card-form button')?.click(), 100);
            }}>
              <span className="quick-icon">⚡</span>
              <span>Instant Meeting</span>
            </button>
            <div className="quick-card" style={{ cursor: 'default', opacity: 0.5 }}>
              <span className="quick-icon">🗓️</span>
              <span>Schedule (coming soon)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
