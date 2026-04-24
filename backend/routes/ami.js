const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const amiController = require('../controllers/amiController');

// Routes publiques (récupérer tous les utilisateurs)
router.get('/', protect, amiController.getAllUsers);

// Routes protégées (demandes, amis, groupes)
router.get('/friends', protect, amiController.getMyFriends);
router.get('/friends/:id', protect, amiController.getFriendsByUserId);
router.get('/requests', protect, amiController.getFriendRequests);
router.get('/requests/sent', protect, amiController.getSentRequests);
router.get('/status/:friendId', protect, amiController.getFriendshipStatus);
router.get('/groups', protect, amiController.getMyGroups);

// Actions sur les amis
router.post('/add', protect, amiController.addFriend);
router.post('/accept', protect, amiController.acceptRequest);
router.post('/reject', protect, amiController.rejectRequest);
router.post('/decline', protect, amiController.rejectRequest);
router.post('/remove', protect, amiController.removeFriend);

// Groupes
router.post('/groups/create', protect, amiController.createGroup);
router.get('/groups/:id', protect, amiController.getGroupDetails);
router.post('/groups/:id/add-members', protect, amiController.addMemberToGroup);

module.exports = router;
