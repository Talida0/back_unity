// backend/controllers/postController.js
const { pool } = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// === Multer pour gérer les uploads ===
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

// === Middleware pour créer un post (texte + image) ===
exports.createPost = [
    upload.single('image'), // 'image' = nom du champ FormData côté frontend
    async (req, res) => {
        try {
            const userId = req.user.id;
            const content = req.body.content || null;
            const image_url = req.file ? `/uploads/${req.file.filename}` : null;

            if (!content && !image_url) {
                return res.status(400).json({ message: "Le post est vide." });
            }

            const result = await pool.query(
                'INSERT INTO posts (user_id, content, image_url) VALUES ($1, $2, $3) RETURNING *',
                [userId, content, image_url]
            );

            res.status(201).json({ post: result.rows[0] });
        } catch (err) {
            console.error(err);
            res.status(500).json({ message: "Erreur serveur" });
        }
    }
];

// === Récupérer le fil d'actualité ===
exports.getTimeline = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT 
                p.id, p.content, p.image_url, p.created_at, 
                u.id AS user_id, u.username, COALESCE(u.avatarurl, 'https://i.pravatar.cc/150') AS avatarurl 
            FROM posts p
            JOIN users u ON p.user_id = u.id
            ORDER BY p.created_at DESC
            LIMIT 20`
        );
        res.status(200).json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Erreur serveur lors de la récupération du fil." });
    }
};
