const express = require('express');
const router = express.Router();
const content = require('../controllers/contentController');
const { protect } = require('../middleware/auth');

// Docs
router.post('/docs', protect, content.createDoc);
router.get('/docs', content.listDocs);

// Events
router.post('/events', protect, content.createEvent);
router.get('/events', content.listEvents);
router.get('/events/classe/:classe', protect, content.getEventsByClasse);
router.get('/events/teacher/me', protect, content.getEventsByTeacher);
router.get('/events/:id', protect, content.getEventById);
router.put('/events/:id', protect, content.updateEvent);
router.delete('/events/:id', protect, content.deleteEvent);

// Announcements
router.post('/announcements', protect, content.createAnnouncement);
router.get('/announcements', content.listAnnouncements);

// Polls
router.post('/polls', protect, content.createPoll);
router.get('/polls', content.listPolls);
router.post('/polls/:id/vote', protect, content.votePoll);

module.exports = router;
