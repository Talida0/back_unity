const { pool } = require('../config/db');

exports.getPendingUsers = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, username, email, first_name, last_name, role, classe, created_at 
             FROM users 
             WHERE is_verified = false 
             ORDER BY created_at DESC`
        );
        res.status(200).json(result.rows);
    } catch (err) {
        console.error('❌ Erreur admin getPending:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

exports.approveUser = async (req, res) => {
    try {
        const userId = req.params.id;
        const result = await pool.query(
            `UPDATE users SET is_verified = true WHERE id = $1 RETURNING id`,
            [userId]
        );
        
        if (result.rows.length === 0) {
             return res.status(404).json({ message: "Compte introuvable" });
        }
        res.status(200).json({ message: "Compte approuvé de façon permanente !" });
    } catch (err) {
        console.error('❌ Erreur admin approve:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};

exports.rejectUser = async (req, res) => {
    try {
        const userId = req.params.id;
        // Supprime purement et simplement le compte rejeté pour nettoyer la BDD
        const result = await pool.query(
            `DELETE FROM users WHERE id = $1 RETURNING id`,
            [userId]
        );
        
        if (result.rows.length === 0) {
             return res.status(404).json({ message: "Compte introuvable" });
        }
        res.status(200).json({ message: "Compte refusé et supprimé." });
    } catch (err) {
        console.error('❌ Erreur admin reject:', err);
        res.status(500).json({ message: "Erreur serveur" });
    }
};
