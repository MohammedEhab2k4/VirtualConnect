import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { meetingAPI } from '../services/api';
import './ConferenceRoom.css';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const REACTIONS = ['👍', '👏', '❤️', '😂', '😮', '🎉'];

/* ── Video Tile ─────────────────────────────────────────────────── */
function VideoTile({ stream, label, isLocal, isMuted, isVideoOn, isHost, handRaised, isScreenSharing }) {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);
  const initials = label?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';
  return (
    <div className={`video-tile ${isScreenSharing ? 'screensharing' : ''}`}>
      {stream && isVideoOn !== false
        ? <video ref={videoRef} autoPlay playsInline muted={isLocal} className="video-el" />
        : <div className="video-avatar"><div className="video-avatar-circle">{initials}</div></div>
      }
      {handRaised && <div className="hand-raised-badge">✋</div>}
      <div className="video-label">
        {isHost && <span className="host-crown">👑</span>}
        {isMuted && <span>🔇</span>}
        <span>{label}{isLocal ? ' (You)' : ''}</span>
      </div>
    </div>
  );
}

/* ── Floating Reaction ──────────────────────────────────────────── */
function FloatingReaction({ reaction }) {
  return (
    <div className="floating-reaction" style={{ left: `${reaction.x}%` }}>
      <span>{reaction.emoji}</span>
      <small>{reaction.userName}</small>
    </div>
  );
}

/* ── Main ConferenceRoom ────────────────────────────────────────── */
export default function ConferenceRoom() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Media
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState(new Map());
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [canScreenShare, setCanScreenShare] = useState(false);
  const [mediaError, setMediaError] = useState(null);

  // Room state
  const [isHost, setIsHost] = useState(false);
  const [hostSocketId, setHostSocketId] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [waitingList, setWaitingList] = useState([]);
  const [isRoomLocked, setIsRoomLocked] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('Meeting Room');
  const [duration, setDuration] = useState(0);

  // Waiting room state (for non-hosts)
  const [waitingStatus, setWaitingStatus] = useState(null); // null | 'waiting' | 'denied'

  // UI panels
  const [activePanel, setActivePanel] = useState(null); // 'chat' | 'participants' | 'reactions'
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [unread, setUnread] = useState(0);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [notification, setNotification] = useState(null);

  // Refs
  const socketRef = useRef(null);
  const peerConnections = useRef(new Map());
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const chatEndRef = useRef(null);
  const startTimeRef = useRef(Date.now());

  const showNotification = useCallback((msg, type = 'info') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  /* ── Timer ──────────────────────────────────────────────────── */
  useEffect(() => {
    const t = setInterval(() => setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  /* ── Meeting info ───────────────────────────────────────────── */
  useEffect(() => {
    meetingAPI.get(roomId).then(d => setMeetingTitle(d.meeting?.title || 'Meeting Room')).catch(() => {});
  }, [roomId]);

  /* ── Get local media ────────────────────────────────────────── */
  useEffect(() => {
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then(stream => { localStreamRef.current = stream; setLocalStream(stream); })
      .catch(() => setMediaError('Camera/mic access denied. Joining without video.'));
    return () => {
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      screenStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  /* ── WebRTC peer connection ──────────────────────────────────── */
  const createPC = useCallback((targetSocketId) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    localStreamRef.current?.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current));
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socketRef.current?.emit('ice-candidate', { targetSocketId, candidate });
    };
    pc.ontrack = ({ streams }) => {
      if (streams[0]) {
        setRemoteStreams(prev => {
          const next = new Map(prev);
          next.set(targetSocketId, { ...(next.get(targetSocketId) || {}), stream: streams[0] });
          return next;
        });
      }
    };
    peerConnections.current.set(targetSocketId, pc);
    return pc;
  }, []);

  /* ── Socket setup ───────────────────────────────────────────── */
  useEffect(() => {
    const socket = io('http://localhost:5000', { transports: ['websocket'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join-room', { roomId, userId: user?.id, userName: user?.name || 'Guest' });
    });

    // ── Waiting room ──
    socket.on('waiting-room', ({ message }) => setWaitingStatus('waiting'));
    socket.on('admission-accepted', () => setWaitingStatus(null));
    socket.on('admission-denied', () => setWaitingStatus('denied'));
    socket.on('room-locked', () => { showNotification('This room is locked by the host.', 'error'); navigate('/dashboard'); });

    socket.on('waiting-room-update', ({ waiting }) => setWaitingList(waiting));

    // ── Room participants ──
    socket.on('room-participants', ({ participants: others, hostSocketId: hid, isHost: iAm, canScreenShare: css }) => {
      setHostSocketId(hid);
      setIsHost(iAm);
      setCanScreenShare(css || iAm);
      setParticipants(others);
      others.forEach(async ({ socketId }) => {
        const pc = createPC(socketId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc-offer', { targetSocketId: socketId, offer });
      });
    });

    socket.on('user-joined', ({ socketId, userName, isHost: uIsHost }) => {
      setParticipants(prev => [...prev.filter(p => p.socketId !== socketId), { socketId, userName, isHost: uIsHost, isMuted: false, isVideoOn: true, handRaised: false }]);
      setRemoteStreams(prev => { const n = new Map(prev); if (!n.has(socketId)) n.set(socketId, { userName }); return n; });
      showNotification(`${userName} joined the meeting`, 'info');
    });

    socket.on('webrtc-offer', async ({ fromSocketId, fromUserName, offer }) => {
      const pc = createPC(fromSocketId);
      setRemoteStreams(prev => { const n = new Map(prev); if (!n.has(fromSocketId)) n.set(fromSocketId, { userName: fromUserName }); return n; });
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc-answer', { targetSocketId: fromSocketId, answer });
    });

    socket.on('webrtc-answer', async ({ fromSocketId, answer }) => {
      const pc = peerConnections.current.get(fromSocketId);
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
    });

    socket.on('ice-candidate', async ({ fromSocketId, candidate }) => {
      const pc = peerConnections.current.get(fromSocketId);
      if (pc) try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
    });

    socket.on('user-left', ({ socketId, userName }) => {
      peerConnections.current.get(socketId)?.close();
      peerConnections.current.delete(socketId);
      setRemoteStreams(prev => { const n = new Map(prev); n.delete(socketId); return n; });
      setParticipants(prev => prev.filter(p => p.socketId !== socketId));
      setMessages(prev => [...prev, { id: Date.now(), type: 'system', text: `${userName} left the meeting` }]);
    });

    // ── Media state ──
    socket.on('user-mute-changed', ({ socketId, isMuted }) => {
      setParticipants(prev => prev.map(p => p.socketId === socketId ? { ...p, isMuted } : p));
      setRemoteStreams(prev => { const n = new Map(prev); if (n.has(socketId)) n.set(socketId, { ...n.get(socketId), isMuted }); return n; });
    });
    socket.on('user-video-changed', ({ socketId, isVideoOn }) => {
      setRemoteStreams(prev => { const n = new Map(prev); if (n.has(socketId)) n.set(socketId, { ...n.get(socketId), isVideoOn }); return n; });
    });
    socket.on('user-screen-share-changed', ({ userName, isScreenSharing }) => {
      setMessages(prev => [...prev, { id: Date.now(), type: 'system', text: `${userName} ${isScreenSharing ? 'started' : 'stopped'} screen sharing` }]);
    });

    // ── Host events received by participants ──
    socket.on('force-muted', ({ by }) => {
      localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = false; });
      setIsMuted(true);
      showNotification(`${by} muted you`, 'warning');
    });
    socket.on('you-were-kicked', ({ by }) => {
      showNotification(`You were removed by ${by}`, 'error');
      setTimeout(() => navigate('/dashboard'), 2000);
    });
    socket.on('screenshare-permission-granted', ({ by }) => {
      setCanScreenShare(true);
      showNotification(`${by} allowed you to share your screen`, 'success');
    });
    socket.on('screenshare-permission-revoked', () => {
      setCanScreenShare(false);
      showNotification('Screen share permission revoked', 'warning');
    });
    socket.on('room-lock-changed', ({ locked, by }) => {
      setIsRoomLocked(locked);
      showNotification(`Room ${locked ? 'locked' : 'unlocked'} by ${by}`, 'info');
    });
    socket.on('meeting-ended-by-host', ({ hostName }) => {
      showNotification(`Meeting ended by ${hostName}`, 'info');
      setTimeout(() => navigate('/dashboard'), 2500);
    });
    socket.on('host-changed', ({ newHostSocketId, newHostName }) => {
      setHostSocketId(newHostSocketId);
      setParticipants(prev => prev.map(p => ({ ...p, isHost: p.socketId === newHostSocketId })));
      if (newHostSocketId === socket.id) {
        setIsHost(true);
        setCanScreenShare(true);
        showNotification('You are now the host! 👑', 'success');
      } else {
        showNotification(`${newHostName} is now the host`, 'info');
      }
    });

    // ── Raise hand ──
    socket.on('hand-raised', ({ socketId, userName, raised }) => {
      setParticipants(prev => prev.map(p => p.socketId === socketId ? { ...p, handRaised: raised } : p));
      if (raised && socketId !== socket.id) showNotification(`${userName} raised their hand ✋`, 'info');
    });

    // ── Reactions ──
    socket.on('reaction', ({ userName, emoji }) => {
      const newReaction = { id: Date.now(), emoji, userName, x: 20 + Math.random() * 60 };
      setFloatingReactions(prev => [...prev, newReaction]);
      setTimeout(() => setFloatingReactions(prev => prev.filter(r => r.id !== newReaction.id)), 3000);
    });

    // ── Chat ──
    socket.on('new-message', (msg) => {
      setMessages(prev => [...prev, { ...msg, type: 'chat' }]);
      if (activePanel !== 'chat') setUnread(u => u + 1);
    });

    return () => {
      socket.emit('leave-room');
      socket.disconnect();
      peerConnections.current.forEach(pc => pc.close());
      peerConnections.current.clear();
    };
  }, [roomId, user, createPC, navigate, showNotification]); // eslint-disable-line

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (activePanel === 'chat') setUnread(0); }, [activePanel]);

  /* ── Controls ───────────────────────────────────────────────── */
  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = !t.enabled; });
    const next = !isMuted; setIsMuted(next);
    socketRef.current?.emit('toggle-mute', { isMuted: next });
  };

  const toggleVideo = () => {
    localStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = !t.enabled; });
    const next = !isVideoOn; setIsVideoOn(next);
    socketRef.current?.emit('toggle-video', { isVideoOn: next });
  };

  const toggleScreenShare = async () => {
    if (!canScreenShare && !isHost) { showNotification('Ask the host for screen share permission', 'warning'); return; }
    if (isScreenSharing) {
      screenStreamRef.current?.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      peerConnections.current.forEach(pc => {
        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
        if (sender && camTrack) sender.replaceTrack(camTrack);
      });
      setIsScreenSharing(false);
      socketRef.current?.emit('toggle-screen-share', { isScreenSharing: false });
    } else {
      try {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
        screenStreamRef.current = screen;
        const track = screen.getVideoTracks()[0];
        peerConnections.current.forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(track);
        });
        track.onended = () => toggleScreenShare();
        setIsScreenSharing(true);
        socketRef.current?.emit('toggle-screen-share', { isScreenSharing: true });
      } catch {}
    }
  };

  const toggleHand = () => {
    const next = !handRaised; setHandRaised(next);
    socketRef.current?.emit('raise-hand', { raised: next });
  };

  const sendReaction = (emoji) => {
    socketRef.current?.emit('send-reaction', { emoji });
    setActivePanel(null);
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socketRef.current?.emit('send-message', { roomId, message: chatInput.trim() });
    setChatInput('');
  };

  const leaveMeeting = () => {
    socketRef.current?.emit('leave-room');
    peerConnections.current.forEach(pc => pc.close());
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    navigate('/dashboard');
  };

  const endMeetingForAll = () => {
    if (!window.confirm('End meeting for everyone?')) return;
    socketRef.current?.emit('host-end-meeting');
    peerConnections.current.forEach(pc => pc.close());
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    navigate('/dashboard');
  };

  /* ── Tiles ──────────────────────────────────────────────────── */
  const tiles = [
    { id: 'local', stream: localStream, label: user?.name || 'You', isLocal: true, isMuted, isVideoOn, isHost, handRaised, isScreenSharing },
    ...[...remoteStreams.entries()].map(([sid, info]) => {
      const p = participants.find(p => p.socketId === sid) || {};
      return { id: sid, stream: info.stream, label: info.userName || p.userName, isLocal: false, isMuted: info.isMuted || p.isMuted, isVideoOn: info.isVideoOn !== false, isHost: p.isHost, handRaised: p.handRaised, isScreenSharing: p.isScreenSharing };
    })
  ];
  const gridClass = tiles.length === 1 ? 'grid-1' : tiles.length === 2 ? 'grid-2' : tiles.length <= 4 ? 'grid-4' : 'grid-6';

  /* ── WAITING ROOM SCREEN ────────────────────────────────────── */
  if (waitingStatus === 'waiting') {
    return (
      <div className="waiting-screen">
        <div className="waiting-card">
          <div className="waiting-spinner"></div>
          <h2>Waiting to Join</h2>
          <p>The host will admit you shortly...</p>
          <div className="waiting-room-name">📋 {meetingTitle}</div>
          <button className="btn btn-ghost" onClick={() => navigate('/dashboard')}>Cancel</button>
        </div>
      </div>
    );
  }

  if (waitingStatus === 'denied') {
    return (
      <div className="waiting-screen">
        <div className="waiting-card">
          <div style={{ fontSize: 48, marginBottom: 16 }}>🚫</div>
          <h2>Entry Denied</h2>
          <p>The host did not admit you to this meeting.</p>
          <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>Go to Dashboard</button>
        </div>
      </div>
    );
  }

  return (
    <div className="room-page">
      {/* ── Notification toast ── */}
      {notification && (
        <div className={`toast toast-${notification.type}`}>{notification.msg}</div>
      )}

      {/* ── Floating reactions ── */}
      {floatingReactions.map(r => <FloatingReaction key={r.id} reaction={r} />)}

      {/* ── Header ── */}
      <div className="room-header">
        <div className="room-meta">
          <span className="room-live">🔴 LIVE</span>
          <span className="room-title">{meetingTitle}</span>
          <span className="room-code">Room: {roomId}</span>
          {isRoomLocked && <span className="room-locked-badge">🔒 Locked</span>}
          {isHost && <span className="host-badge">👑 Host</span>}
        </div>
        <div className="room-info">
          <span className="room-timer">⏱ {fmtTime(duration)}</span>
          <span className="room-count">👥 {tiles.length}</span>
        </div>
      </div>

      {/* ── Waiting room panel (for host) ── */}
      {isHost && waitingList.length > 0 && (
        <div className="waiting-banner">
          <span>⏳ {waitingList.length} waiting to join</span>
          <button className="btn btn-primary" style={{ padding: '4px 12px', fontSize: 13 }} onClick={() => setActivePanel('participants')}>
            Review
          </button>
        </div>
      )}

      {/* ── Media error ── */}
      {mediaError && <div className="media-error-bar">⚠️ {mediaError}</div>}

      {/* ── Main ── */}
      <div className={`room-main ${activePanel ? 'with-panel' : ''}`}>
        {/* Video grid */}
        <div className={`video-grid ${gridClass}`}>
          {tiles.map(tile => <VideoTile key={tile.id} {...tile} />)}
        </div>

        {/* ── Chat panel ── */}
        {activePanel === 'chat' && (
          <div className="side-panel">
            <div className="panel-header">
              <span>💬 Meeting Chat</span>
              <button className="panel-close" onClick={() => setActivePanel(null)}>✕</button>
            </div>
            <div className="chat-messages">
              {messages.length === 0 && <div className="chat-empty">No messages yet. Say hello! 👋</div>}
              {messages.map(msg => (
                msg.type === 'system'
                  ? <div key={msg.id} className="chat-system">{msg.text}</div>
                  : (
                    <div key={msg.id} className={`chat-msg ${msg.socketId === socketRef.current?.id ? 'mine' : ''}`}>
                      <div className="chat-sender">{msg.senderName}</div>
                      <div className="chat-bubble">{msg.message}</div>
                      <div className="chat-time">{new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  )
              ))}
              <div ref={chatEndRef} />
            </div>
            <form className="chat-input-row" onSubmit={sendMessage}>
              <input className="input chat-input" placeholder="Type a message..." value={chatInput} onChange={e => setChatInput(e.target.value)} />
              <button className="btn btn-primary chat-send">Send</button>
            </form>
          </div>
        )}

        {/* ── Participants panel ── */}
        {activePanel === 'participants' && (
          <div className="side-panel">
            <div className="panel-header">
              <span>👥 Participants ({tiles.length})</span>
              <button className="panel-close" onClick={() => setActivePanel(null)}>✕</button>
            </div>

            {/* Waiting room (host only) */}
            {isHost && waitingList.length > 0 && (
              <div className="waiting-section">
                <div className="section-label">⏳ Waiting Room ({waitingList.length})</div>
                {waitingList.map(w => (
                  <div key={w.socketId} className="participant-row waiting">
                    <div className="p-avatar">{w.userName?.[0]?.toUpperCase()}</div>
                    <span className="p-name">{w.userName}</span>
                    <div className="p-actions">
                      <button className="p-btn admit" onClick={() => socketRef.current?.emit('admit-participant', { targetSocketId: w.socketId })}>Admit</button>
                      <button className="p-btn deny" onClick={() => socketRef.current?.emit('deny-participant', { targetSocketId: w.socketId })}>Deny</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="section-label">In Meeting</div>
            {/* Local user */}
            <div className="participant-row">
              <div className="p-avatar">{user?.name?.[0]?.toUpperCase()}</div>
              <div className="p-info">
                <span className="p-name">{user?.name} (You)</span>
                <span className="p-status">{isHost ? '👑 Host' : 'Participant'}</span>
              </div>
              <div className="p-icons">
                {isMuted && <span title="Muted">🔇</span>}
                {handRaised && <span>✋</span>}
              </div>
            </div>

            {/* Remote participants */}
            {participants.map(p => (
              <div key={p.socketId} className="participant-row">
                <div className="p-avatar">{p.userName?.[0]?.toUpperCase()}</div>
                <div className="p-info">
                  <span className="p-name">{p.userName}</span>
                  <span className="p-status">{p.isHost ? '👑 Host' : 'Participant'}</span>
                </div>
                <div className="p-icons">
                  {p.isMuted && <span title="Muted">🔇</span>}
                  {p.handRaised && <span title="Hand raised">✋</span>}
                  {p.isScreenSharing && <span title="Sharing screen">🖥️</span>}
                </div>
                {/* Host controls */}
                {isHost && !p.isHost && (
                  <div className="host-controls-row">
                    <button className="p-btn" title="Mute" onClick={() => socketRef.current?.emit('host-mute-participant', { targetSocketId: p.socketId })}>🔇</button>
                    <button className="p-btn" title="Allow screen share" onClick={() => socketRef.current?.emit('host-grant-screenshare', { targetSocketId: p.socketId })}>🖥️</button>
                    <button className="p-btn" title="Make host" onClick={() => socketRef.current?.emit('host-transfer', { targetSocketId: p.socketId })}>👑</button>
                    <button className="p-btn danger" title="Remove" onClick={() => { if(window.confirm(`Remove ${p.userName}?`)) socketRef.current?.emit('host-kick-participant', { targetSocketId: p.socketId }); }}>✕</button>
                  </div>
                )}
              </div>
            ))}

            {/* Host room controls */}
            {isHost && (
              <div className="host-room-controls">
                <div className="section-label">Room Controls</div>
                <button
                  className={`p-btn full-width ${isRoomLocked ? 'active' : ''}`}
                  onClick={() => socketRef.current?.emit('host-lock-room', { locked: !isRoomLocked })}
                >
                  {isRoomLocked ? '🔒 Unlock Room' : '🔓 Lock Room'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Reactions picker ── */}
        {activePanel === 'reactions' && (
          <div className="reactions-picker">
            {REACTIONS.map(e => (
              <button key={e} className="reaction-btn" onClick={() => sendReaction(e)}>{e}</button>
            ))}
          </div>
        )}
      </div>

      {/* ── Controls bar ── */}
      <div className="room-controls">
        <button className={`ctrl-btn ${isMuted ? 'ctrl-off' : ''}`} onClick={toggleMute}>
          <span>{isMuted ? '🔇' : '🎤'}</span><label>{isMuted ? 'Unmute' : 'Mute'}</label>
        </button>

        <button className={`ctrl-btn ${!isVideoOn ? 'ctrl-off' : ''}`} onClick={toggleVideo}>
          <span>{isVideoOn ? '📹' : '📷'}</span><label>{isVideoOn ? 'Camera' : 'No Cam'}</label>
        </button>

        <button className={`ctrl-btn ${isScreenSharing ? 'ctrl-active' : ''} ${!canScreenShare && !isHost ? 'ctrl-disabled' : ''}`} onClick={toggleScreenShare} title={!canScreenShare && !isHost ? 'Ask host for permission' : 'Share screen'}>
          <span>🖥️</span><label>{isScreenSharing ? 'Stop' : 'Share'}</label>
        </button>

        <button className={`ctrl-btn ${handRaised ? 'ctrl-active' : ''}`} onClick={toggleHand}>
          <span>✋</span><label>{handRaised ? 'Lower' : 'Hand'}</label>
        </button>

        <button className={`ctrl-btn ${activePanel === 'reactions' ? 'ctrl-active' : ''}`} onClick={() => setActivePanel(p => p === 'reactions' ? null : 'reactions')}>
          <span>😊</span><label>React</label>
        </button>

        <button className={`ctrl-btn ${activePanel === 'chat' ? 'ctrl-active' : ''}`} onClick={() => setActivePanel(p => p === 'chat' ? null : 'chat')} style={{ position: 'relative' }}>
          <span>💬</span><label>Chat</label>
          {unread > 0 && <div className="unread-badge">{unread}</div>}
        </button>

        <button className={`ctrl-btn ${activePanel === 'participants' ? 'ctrl-active' : ''}`} onClick={() => setActivePanel(p => p === 'participants' ? null : 'participants')} style={{ position: 'relative' }}>
          <span>👥</span><label>People</label>
          {isHost && waitingList.length > 0 && <div className="unread-badge">{waitingList.length}</div>}
        </button>

        <button className="ctrl-btn" onClick={() => { navigator.clipboard.writeText(roomId); showNotification('Room code copied!', 'success'); }}>
          <span>📋</span><label>Copy ID</label>
        </button>

        <div className="ctrl-divider" />

        {isHost ? (
          <button className="ctrl-btn ctrl-end" onClick={endMeetingForAll}>
            <span>⏹️</span><label>End All</label>
          </button>
        ) : (
          <button className="ctrl-btn ctrl-end" onClick={leaveMeeting}>
            <span>📵</span><label>Leave</label>
          </button>
        )}
      </div>
    </div>
  );
}
