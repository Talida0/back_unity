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
router.get('/timeline', protect, postController.getTimeline);

// Créer un post (texte + image)
router.post('/', protect, upload.single('image'), postController.createPost);

// Liker un post
router.post('/:id/like', protect, postController.likePost);

// Commenter un post
router.post('/:id/comments', protect, postController.addComment);

// Récupérer les commentaires
router.get('/:id/comments', protect, postController.getComments);

// Modifier un post
router.put('/:id', protect, postController.updatePost);

// Supprimer un post
router.delete('/:id', protect, postController.deletePost);

module.exports = router;
