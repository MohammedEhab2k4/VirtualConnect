const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Create a new meeting room
const createMeeting = async (req, res) => {
  const { title } = req.body;
  const hostId = req.user.id;

  if (!title) {
    return res.status(400).json({ error: 'Meeting title is required' });
  }

  try {
    const roomId = uuidv4().slice(0, 8).toUpperCase(); // Short room ID like "A3F2BC1D"

    const result = await pool.query(
      `INSERT INTO meetings (room_id, title, host_id, status)
       VALUES ($1, $2, $3, 'active')
       RETURNING id, room_id, title, host_id, started_at, status`,
      [roomId, title, hostId]
    );

    const meeting = result.rows[0];

    // Add host as participant
    await pool.query(
      'INSERT INTO meeting_participants (meeting_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [meeting.id, hostId]
    );

    res.status(201).json({
      message: 'Meeting created',
      meeting: {
        id: meeting.id,
        roomId: meeting.room_id,
        title: meeting.title,
        startedAt: meeting.started_at,
        status: meeting.status
      }
    });
  } catch (err) {
    console.error('Create meeting error:', err);
    res.status(500).json({ error: 'Server error creating meeting' });
  }
};

// Get meeting info by room ID
const getMeeting = async (req, res) => {
  const { roomId } = req.params;

  try {
    const result = await pool.query(
      `SELECT m.*, u.name as host_name
       FROM meetings m
       LEFT JOIN users u ON m.host_id = u.id
       WHERE m.room_id = $1`,
      [roomId]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const meeting = result.rows[0];

    res.json({
      meeting: {
        id: meeting.id,
        roomId: meeting.room_id,
        title: meeting.title,
        hostName: meeting.host_name,
        startedAt: meeting.started_at,
        status: meeting.status
      }
    });
  } catch (err) {
    console.error('Get meeting error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// End a meeting
const endMeeting = async (req, res) => {
  const { roomId } = req.params;
  const userId = req.user.id;

  try {
    // Check if user is the host
    const meeting = await pool.query(
      'SELECT * FROM meetings WHERE room_id = $1 AND host_id = $2',
      [roomId, userId]
    );

    if (!meeting.rows[0]) {
      return res.status(403).json({ error: 'Only the host can end the meeting' });
    }

    const startedAt = meeting.rows[0].started_at;
    const endedAt = new Date();
    const durationMinutes = Math.round((endedAt - new Date(startedAt)) / 60000);

    // Get participant count
    const participants = await pool.query(
      'SELECT COUNT(*) FROM meeting_participants WHERE meeting_id = $1',
      [meeting.rows[0].id]
    );

    await pool.query(
      `UPDATE meetings
       SET status = 'ended', ended_at = $1, duration_minutes = $2, participant_count = $3
       WHERE room_id = $4`,
      [endedAt, durationMinutes, parseInt(participants.rows[0].count), roomId]
    );

    res.json({ message: 'Meeting ended successfully' });
  } catch (err) {
    console.error('End meeting error:', err);
    res.status(500).json({ error: 'Server error ending meeting' });
  }
};

// Get meeting history for a user
const getMeetingHistory = async (req, res) => {
  const userId = req.user.id;

  try {
    const result = await pool.query(
      `SELECT DISTINCT m.id, m.room_id, m.title, m.started_at, m.ended_at,
              m.duration_minutes, m.participant_count, m.status,
              u.name as host_name,
              CASE WHEN m.host_id = $1 THEN true ELSE false END as is_host
       FROM meetings m
       LEFT JOIN users u ON m.host_id = u.id
       JOIN meeting_participants mp ON m.id = mp.meeting_id
       WHERE mp.user_id = $1
       ORDER BY m.started_at DESC
       LIMIT 50`,
      [userId]
    );

    res.json({ meetings: result.rows });
  } catch (err) {
    console.error('Meeting history error:', err);
    res.status(500).json({ error: 'Server error fetching history' });
  }
};

// Get chat messages for a meeting
const getChatMessages = async (req, res) => {
  const { roomId } = req.params;

  try {
    const meetingResult = await pool.query(
      'SELECT id FROM meetings WHERE room_id = $1',
      [roomId]
    );

    if (!meetingResult.rows[0]) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const messages = await pool.query(
      `SELECT cm.id, cm.sender_name, cm.message, cm.sent_at
       FROM chat_messages cm
       WHERE cm.meeting_id = $1
       ORDER BY cm.sent_at ASC`,
      [meetingResult.rows[0].id]
    );

    res.json({ messages: messages.rows });
  } catch (err) {
    console.error('Get chat error:', err);
    res.status(500).json({ error: 'Server error fetching messages' });
  }
};

module.exports = { createMeeting, getMeeting, endMeeting, getMeetingHistory, getChatMessages };
