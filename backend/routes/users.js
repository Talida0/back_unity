const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController'); 
const { protect } = require('../middleware/auth'); 
const upload = require('../middleware/upload');

router.get('/me', protect, userController.getMe);
router.put('/me', protect, userController.updateProfile);
router.put('/me/avatar', protect, upload.single('avatar'), userController.uploadAvatar);
router.get('/search', protect, userController.searchUsers);
router.get('/:id', protect, userController.getUserById);
router.get('/', protect, userController.getAllUsers); // Route pour enseignants
router.delete('/me', protect, userController.deleteUser);

module.exports = router;