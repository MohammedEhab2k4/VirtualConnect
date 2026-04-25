import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <nav className="navbar">
      <Link to="/dashboard" className="navbar-brand">
        <span className="navbar-icon">📹</span>
        Virtual<span>Connect</span>
      </Link>

      <div className="navbar-actions">
        {user ? (
          <>
            <Link to="/history" className="btn btn-ghost" style={{ padding: '8px 14px', fontSize: 13 }}>
              📋 History
            </Link>
            <div className="navbar-user">
              <div className="avatar">{initials}</div>
              <span style={{ color: 'var(--text-primary)' }}>{user.name}</span>
            </div>
            <button className="btn btn-ghost" style={{ padding: '8px 14px', fontSize: 13 }} onClick={handleLogout}>
              Sign out
            </button>
          </>
        ) : (
          <Link to="/login" className="btn btn-primary">Sign in</Link>
        )}
      </div>
    </nav>
  );
}
