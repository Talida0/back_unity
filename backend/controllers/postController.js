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

// === Créer un post ===
exports.createPost = [
    upload.single('image'),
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
        const userId = req.user.id;
        const result = await pool.query(
            `SELECT 
                p.id, p.content, p.image_url, p.created_at, 
                u.id AS user_id, u.username, COALESCE(u.avatarurl, 'https://i.pravatar.cc/150') AS avatarurl,
                (SELECT COUNT(*)::int FROM post_likes WHERE post_id = p.id) AS likes_count,
                (SELECT COUNT(*)::int FROM post_comments WHERE post_id = p.id) AS comments_count,
                EXISTS(SELECT 1 FROM post_likes WHERE post_id = p.id AND user_id = $1) AS is_liked
            FROM posts p
            JOIN users u ON p.user_id = u.id
            ORDER BY p.created_at DESC
            LIMIT 50`,
            [userId]
        );
        res.status(200).json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Erreur serveur lors de la récupération du fil." });
    }
};

// === Liker un post ===
exports.likePost = async (req, res) => {
    try {
        const userId = req.user.id;
        const postId = req.params.id;

        // Vérifier si déjà liké
        const existing = await pool.query(
            'SELECT id FROM post_likes WHERE user_id = $1 AND post_id = $2',
            [userId, postId]
        );

        if (existing.rows.length > 0) {
            // Déjà liké → unlike
            await pool.query(
                'DELETE FROM post_likes WHERE user_id = $1 AND post_id = $2',
                [userId, postId]
            );
            return res.status(200).json({ liked: false, message: 'Like retiré' });
        }

        // Liker
        await pool.query(
            'INSERT INTO post_likes (user_id, post_id) VALUES ($1, $2)',
            [userId, postId]
        );

        // Récupérer le propriétaire du post
        const postOwner = await pool.query(
            'SELECT user_id, content FROM posts WHERE id = $1',
            [postId]
        );

        if (postOwner.rows.length > 0) {
            const ownerId = postOwner.rows[0].user_id;
            const preview = postOwner.rows[0].content?.substring(0, 50) || null;

            // ✅ NOTIFICATION : like — seulement si ce n'est pas son propre post
            if (ownerId !== userId) {
                await pool.query(
                    `INSERT INTO notifications (user_id, from_user_id, type, message, post_id, preview)
                     VALUES ($1, $2, 'like_post', 'A aimé votre post', $3, $4)`,
                    [ownerId, userId, postId, preview]
                );
                console.log(`✓ Notification like envoyée à userId ${ownerId}`);
            }
        }

        res.status(200).json({ liked: true, message: 'Post liké' });
    } catch (err) {
        console.error('❌ Erreur like:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

// === Commenter un post ===
exports.addComment = async (req, res) => {
    try {
        const userId = req.user.id;
        const postId = req.params.id;
        const { content } = req.body;

        if (!content || content.trim() === '') {
            return res.status(400).json({ message: "Le commentaire est vide." });
        }

        // Insérer le commentaire
        const result = await pool.query(
            'INSERT INTO post_comments (user_id, post_id, content) VALUES ($1, $2, $3) RETURNING *',
            [userId, postId, content.trim()]
        );

        // Récupérer le propriétaire du post
        const postOwner = await pool.query(
            'SELECT user_id, content FROM posts WHERE id = $1',
            [postId]
        );

        if (postOwner.rows.length > 0) {
            const ownerId = postOwner.rows[0].user_id;
            const preview = content.substring(0, 50);

            // ✅ NOTIFICATION : commentaire — seulement si ce n'est pas son propre post
            if (ownerId !== userId) {
                await pool.query(
                    `INSERT INTO notifications (user_id, from_user_id, type, message, post_id, preview)
                     VALUES ($1, $2, 'comment_reply', 'A commenté votre post', $3, $4)`,
                    [ownerId, userId, postId, preview]
                );
                console.log(`✓ Notification commentaire envoyée à userId ${ownerId}`);
            }
        }

        res.status(201).json({ comment: result.rows[0] });
    } catch (err) {
        console.error('❌ Erreur commentaire:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

// === Récupérer les commentaires d'un post ===
exports.getComments = async (req, res) => {
    try {
        const postId = req.params.id;
        const result = await pool.query(
            `SELECT 
                c.id, c.content, c.created_at, 
                u.id AS user_id, u.username, u.first_name, u.last_name, 
                COALESCE(u.avatarurl, 'https://i.pravatar.cc/150') AS avatarurl 
            FROM post_comments c
            JOIN users u ON c.user_id = u.id
            WHERE c.post_id = $1
            ORDER BY c.created_at ASC`,
            [postId]
        );
        res.status(200).json(result.rows);
    } catch (err) {
        console.error('❌ Erreur récupération commentaires:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

// === Supprimer un post ===
exports.deletePost = async (req, res) => {
    try {
        const userId = req.user.id;
        const postId = req.params.id;

        const result = await pool.query(
            'DELETE FROM posts WHERE id = $1 AND user_id = $2 RETURNING *',
            [postId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Post introuvable ou non autorisé." });
        }

        res.status(200).json({ message: "Post supprimé." });
    } catch (err) {
        console.error('❌ Erreur suppression post:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

// === Modifier un post ===
exports.updatePost = async (req, res) => {
    try {
        const userId = req.user.id;
        const postId = req.params.id;
        const { content } = req.body;

        if (!content) {
            return res.status(400).json({ message: "Contenu requis." });
        }

        const result = await pool.query(
            'UPDATE posts SET content = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
            [content, postId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Post introuvable ou non autorisé." });
        }

        res.status(200).json({ post: result.rows[0] });
    } catch (err) {
        console.error('❌ Erreur modification post:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};