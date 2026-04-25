const express = require('express');
const router = express.Router();
const {
  createMeeting,
  getMeeting,
  endMeeting,
  getMeetingHistory,
  getChatMessages
} = require('../controllers/meetingController');
const { authenticateToken } = require('../middleware/auth');

router.post('/create', authenticateToken, createMeeting);
router.get('/history', authenticateToken, getMeetingHistory);
router.get('/:roomId', authenticateToken, getMeeting);
router.put('/:roomId/end', authenticateToken, endMeeting);
router.get('/:roomId/chat', authenticateToken, getChatMessages);

module.exports = router;
