const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect } = require('../middleware/auth');
const { adminAuth } = require('../middleware/adminAuth');

// Toutes les routes admin doivent être protégées et restreintes aux admins
router.use(protect);
router.use(adminAuth);

// Récupérer la liste des inscriptions en attente
router.get('/pending', adminController.getPendingUsers);

// Approuver un utilisateur
router.post('/approve/:id', adminController.approveUser);

// Rejeter un utilisateur
router.delete('/reject/:id', adminController.rejectUser);

module.exports = router;
