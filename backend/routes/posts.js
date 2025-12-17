// backend/routes/posts.js
const express = require('express');
const router = express.Router();
const postController = require('../controllers/postController');
const { protect } = require('../middleware/auth'); 
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// === Multer pour les uploads ===
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = 'uploads';
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

// === Routes ===

// Récupérer le fil d'actualité
router.get('/timeline', postController.getTimeline);

// Créer un post (texte + image)
router.post('/', protect, upload.single('image'), postController.createPost);

module.exports = router;
