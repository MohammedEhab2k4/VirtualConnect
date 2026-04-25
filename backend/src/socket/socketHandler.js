const pool = require('../config/database');

// activeRooms: roomId → { hostSocketId, hostUserId, participants: Map, locked, waitingRoom: Map, screenSharePermissions: Set }
const activeRooms = new Map();

const setupSocket = (io) => {
  io.on('connection', (socket) => {

    // ─── JOIN ROOM ────────────────────────────────────────────────
    socket.on('join-room', async ({ roomId, userId, userName }) => {
      if (!roomId || !userName) return;

      socket.roomId = roomId;
      socket.userId = userId;
      socket.userName = userName;

      if (!activeRooms.has(roomId)) {
        activeRooms.set(roomId, {
          hostSocketId: socket.id,
          hostUserId: userId,
          participants: new Map(),
          waitingRoom: new Map(),
          locked: false,
          screenSharePermissions: new Set()
        });
      }

      const room = activeRooms.get(roomId);

      if (room.locked && room.hostUserId !== userId) {
        socket.emit('room-locked');
        return;
      }

      const isHost = room.hostUserId === userId || room.participants.size === 0;

      // Non-host goes to waiting room if host is present
      if (!isHost && room.participants.size > 0) {
        room.waitingRoom.set(socket.id, { socketId: socket.id, userId, userName });
        socket.emit('waiting-room', { message: 'Waiting for the host to admit you...' });
        io.to(room.hostSocketId).emit('waiting-room-update', { waiting: [...room.waitingRoom.values()] });
        return;
      }

      admitToRoom(socket, room, roomId, userId, userName, io, isHost);
    });

    // ─── HOST: ADMIT ──────────────────────────────────────────────
    socket.on('admit-participant', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      const waiting = room.waitingRoom.get(targetSocketId);
      if (!waiting) return;
      room.waitingRoom.delete(targetSocketId);
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) admitToRoom(targetSocket, room, socket.roomId, waiting.userId, waiting.userName, io, false);
      socket.emit('waiting-room-update', { waiting: [...room.waitingRoom.values()] });
    });

    // ─── HOST: DENY ───────────────────────────────────────────────
    socket.on('deny-participant', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      room.waitingRoom.delete(targetSocketId);
      const s = io.sockets.sockets.get(targetSocketId);
      if (s) s.emit('admission-denied');
      socket.emit('waiting-room-update', { waiting: [...room.waitingRoom.values()] });
    });

    // ─── WEBRTC SIGNALING ─────────────────────────────────────────
    socket.on('webrtc-offer', ({ targetSocketId, offer }) => {
      socket.to(targetSocketId).emit('webrtc-offer', { fromSocketId: socket.id, fromUserName: socket.userName, offer });
    });
    socket.on('webrtc-answer', ({ targetSocketId, answer }) => {
      socket.to(targetSocketId).emit('webrtc-answer', { fromSocketId: socket.id, answer });
    });
    socket.on('ice-candidate', ({ targetSocketId, candidate }) => {
      socket.to(targetSocketId).emit('ice-candidate', { fromSocketId: socket.id, candidate });
    });

    // ─── MEDIA TOGGLES ────────────────────────────────────────────
    socket.on('toggle-mute', ({ isMuted }) => {
      const room = activeRooms.get(socket.roomId);
      if (room?.participants.has(socket.id)) room.participants.get(socket.id).isMuted = isMuted;
      socket.to(socket.roomId).emit('user-mute-changed', { socketId: socket.id, isMuted });
    });

    socket.on('toggle-video', ({ isVideoOn }) => {
      const room = activeRooms.get(socket.roomId);
      if (room?.participants.has(socket.id)) room.participants.get(socket.id).isVideoOn = isVideoOn;
      socket.to(socket.roomId).emit('user-video-changed', { socketId: socket.id, isVideoOn });
    });

    socket.on('toggle-screen-share', ({ isScreenSharing }) => {
      const room = activeRooms.get(socket.roomId);
      if (room?.participants.has(socket.id)) room.participants.get(socket.id).isScreenSharing = isScreenSharing;
      io.to(socket.roomId).emit('user-screen-share-changed', { socketId: socket.id, userName: socket.userName, isScreenSharing });
    });

    // ─── HOST CONTROLS ────────────────────────────────────────────
    socket.on('host-mute-participant', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      io.to(targetSocketId).emit('force-muted', { by: socket.userName });
      if (room.participants.has(targetSocketId)) room.participants.get(targetSocketId).isMuted = true;
      io.to(socket.roomId).emit('user-mute-changed', { socketId: targetSocketId, isMuted: true });
    });

    socket.on('host-kick-participant', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      const s = io.sockets.sockets.get(targetSocketId);
      if (s) {
        s.emit('you-were-kicked', { by: socket.userName });
        handleLeave(s, io);
      }
    });

    socket.on('host-grant-screenshare', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      room.screenSharePermissions.add(targetSocketId);
      io.to(targetSocketId).emit('screenshare-permission-granted', { by: socket.userName });
    });

    socket.on('host-revoke-screenshare', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      room.screenSharePermissions.delete(targetSocketId);
      io.to(targetSocketId).emit('screenshare-permission-revoked');
    });

    socket.on('host-lock-room', ({ locked }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      room.locked = locked;
      io.to(socket.roomId).emit('room-lock-changed', { locked, by: socket.userName });
    });

    socket.on('host-end-meeting', async () => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      io.to(socket.roomId).emit('meeting-ended-by-host', { hostName: socket.userName });
      await endMeetingInDB(socket.roomId, room.participants.size);
      activeRooms.delete(socket.roomId);
    });

    socket.on('host-transfer', ({ targetSocketId }) => {
      const room = activeRooms.get(socket.roomId);
      if (!room || room.hostSocketId !== socket.id) return;
      const newHost = room.participants.get(targetSocketId);
      if (!newHost) return;
      room.participants.forEach((p, sid) => { p.isHost = sid === targetSocketId; });
      room.participants.get(socket.id).isHost = false;
      room.hostSocketId = targetSocketId;
      room.hostUserId = newHost.userId;
      room.screenSharePermissions.add(targetSocketId);
      io.to(socket.roomId).emit('host-changed', { newHostSocketId: targetSocketId, newHostName: newHost.userName });
    });

    // ─── RAISE HAND ───────────────────────────────────────────────
    socket.on('raise-hand', ({ raised }) => {
      const room = activeRooms.get(socket.roomId);
      if (room?.participants.has(socket.id)) room.participants.get(socket.id).handRaised = raised;
      io.to(socket.roomId).emit('hand-raised', { socketId: socket.id, userName: socket.userName, raised });
    });

    // ─── REACTIONS ────────────────────────────────────────────────
    socket.on('send-reaction', ({ emoji }) => {
      io.to(socket.roomId).emit('reaction', { socketId: socket.id, userName: socket.userName, emoji });
    });

    // ─── CHAT ─────────────────────────────────────────────────────
    socket.on('send-message', async ({ roomId, message }) => {
      if (!message?.trim()) return;
      const messageData = {
        id: Date.now(), socketId: socket.id, userId: socket.userId,
        senderName: socket.userName, message: message.trim(), sentAt: new Date().toISOString()
      };
      io.to(roomId).emit('new-message', messageData);
      try {
        const m = await pool.query('SELECT id FROM meetings WHERE room_id=$1', [roomId]);
        if (m.rows[0]) {
          await pool.query(
            'INSERT INTO chat_messages(meeting_id,user_id,sender_name,message) VALUES($1,$2,$3,$4)',
            [m.rows[0].id, socket.userId || null, socket.userName, message.trim()]
          );
        }
      } catch (e) { console.error('Chat save:', e.message); }
    });

    // ─── LEAVE ────────────────────────────────────────────────────
    socket.on('leave-room', () => handleLeave(socket, io));
    socket.on('disconnect', () => handleLeave(socket, io));
  });
};

// ── Admit socket into room ─────────────────────────────────────────
function admitToRoom(socket, room, roomId, userId, userName, io, isHost) {
  socket.join(roomId);
  socket.roomId = roomId;
  socket.userId = userId;
  socket.userName = userName;

  const participantData = { socketId: socket.id, userId, userName, isMuted: false, isVideoOn: true, isScreenSharing: false, handRaised: false, isHost };
  room.participants.set(socket.id, participantData);
  if (isHost) room.screenSharePermissions.add(socket.id);

  socket.to(roomId).emit('user-joined', { socketId: socket.id, userId, userName, isHost });

  const others = [];
  room.participants.forEach((p, sid) => { if (sid !== socket.id) others.push(p); });

  socket.emit('room-participants', {
    participants: others,
    hostSocketId: room.hostSocketId,
    isHost,
    canScreenShare: room.screenSharePermissions.has(socket.id)
  });
  socket.emit('admission-accepted');

  if (userId) {
    pool.query('SELECT id FROM meetings WHERE room_id=$1', [roomId])
      .then(r => {
        if (r.rows[0]) pool.query(
          'INSERT INTO meeting_participants(meeting_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [r.rows[0].id, userId]
        ).catch(() => {});
      }).catch(() => {});
  }
  console.log(`✅ ${userName} joined ${roomId} [host:${isHost}] (${room.participants.size} total)`);
}

// ── Auto-end meeting in DB ─────────────────────────────────────────
async function endMeetingInDB(roomId, participantCount) {
  try {
    const r = await pool.query('SELECT id, started_at FROM meetings WHERE room_id=$1 AND status=$2', [roomId, 'active']);
    if (r.rows[0]) {
      const duration = Math.round((Date.now() - new Date(r.rows[0].started_at)) / 60000);
      await pool.query(
        `UPDATE meetings SET status='ended', ended_at=NOW(), duration_minutes=$1, participant_count=$2 WHERE id=$3`,
        [duration, participantCount, r.rows[0].id]
      );
    }
  } catch (e) { console.error('End meeting DB:', e.message); }
}

// ── Handle disconnect/leave ────────────────────────────────────────
function handleLeave(socket, io) {
  const { roomId, userName } = socket;
  if (!roomId) return;

  const room = activeRooms.get(roomId);
  if (room) {
    room.participants.delete(socket.id);
    room.screenSharePermissions.delete(socket.id);
    room.waitingRoom.delete(socket.id);

    socket.to(roomId).emit('user-left', { socketId: socket.id, userName });

    // Auto-transfer host if host left
    if (room.hostSocketId === socket.id && room.participants.size > 0) {
      const [newHostId, newHost] = [...room.participants.entries()][0];
      room.hostSocketId = newHostId;
      room.hostUserId = newHost.userId;
      newHost.isHost = true;
      room.screenSharePermissions.add(newHostId);
      io.to(roomId).emit('host-changed', { newHostSocketId: newHostId, newHostName: newHost.userName });
    }

    if (room.participants.size === 0) {
      endMeetingInDB(roomId, 0);
      activeRooms.delete(roomId);
    }
  }

  socket.leave(roomId);
  socket.roomId = null;
}

module.exports = setupSocket;
