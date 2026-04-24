// backend/controllers/notificationController.js
const { pool } = require('../config/db');

exports.getNotifications = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `SELECT 
                n.id,
                n.type,
                n.message,
                n.is_read,
                n.created_at,
                n.from_user_id,
                n.post_id,
                n.announcement_id,
                n.preview,
                u.username,
                u.first_name,
                u.last_name,
                u.avatarurl
             FROM notifications n
             LEFT JOIN users u ON u.id = n.from_user_id
             WHERE n.user_id = $1
             ORDER BY n.created_at DESC`,
            [userId]
        );

        res.status(200).json(result.rows);

    } catch (error) {
        console.error('❌ Erreur notifications:', error);
        res.status(500).json({ message: "Erreur serveur notifications." });
    }
};