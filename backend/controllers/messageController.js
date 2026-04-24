// backend/controllers/messageController.js
const { pool } = require('../config/db');

// ─── Création automatique de la table group_messages si elle n'existe pas ────
(async () => {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS group_messages (
                id         SERIAL PRIMARY KEY,
                group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                sender_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                content    TEXT NOT NULL,
                file_url   TEXT,
                file_type  VARCHAR(50),
                created_at TIMESTAMP DEFAULT NOW()
            )
        `);
        // Mise à jour de la table existante si besoin
        try { await pool.query("ALTER TABLE group_messages ADD COLUMN IF NOT EXISTS file_url TEXT"); } catch(_) {}
        try { await pool.query("ALTER TABLE group_messages ADD COLUMN IF NOT EXISTS file_type VARCHAR(50)"); } catch(_) {}
        
        // Mise à jour de la table messages (privés)
        try { await pool.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_url TEXT"); } catch(_) {}
        try { await pool.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_type VARCHAR(50)"); } catch(_) {}

        console.log('✅ Table group_messages et messages prêtes pour les pièces jointes');
    } catch (err) {
        console.error('❌ Impossible de préparer les tables de messages:', err.message);
    }
})();

module.exports = {

    // ─── Conversations (privées + groupes) ───────────────────────────────────
    getConversations: async (req, res) => {
        try {
            const userId = req.user.id;

            // 1. Conversations PRIVÉES
            const privateConvs = await pool.query(`
                SELECT
                    t.other_user_id,
                    NULL::int        AS group_id,
                    NULL::varchar    AS name,
                    u.username       AS other_username,
                    u.first_name     AS other_first_name,
                    u.last_name      AS other_last_name,
                    lm.last_message  AS last_message,
                    t.last_message_time,
                    t.unread_count
                FROM (
                    SELECT
                        CASE WHEN sender_id = $1 THEN recipient_id ELSE sender_id END AS other_user_id,
                        MAX(created_at) AS last_message_time,
                        COUNT(CASE WHEN recipient_id = $1 AND is_read = false THEN 1 END) AS unread_count
                    FROM messages
                    WHERE sender_id = $1 OR recipient_id = $1
                    GROUP BY CASE WHEN sender_id = $1 THEN recipient_id ELSE sender_id END
                ) t
                JOIN users u ON u.id = t.other_user_id
                LEFT JOIN LATERAL (
                    SELECT text AS last_message
                    FROM messages
                    WHERE (sender_id = $1 AND recipient_id = t.other_user_id)
                       OR (sender_id = t.other_user_id AND recipient_id = $1)
                    ORDER BY created_at DESC LIMIT 1
                ) lm ON true
            `, [userId]);

            // 2. Conversations GROUPE
            let groupRows = [];
            try {
                const groupConvs = await pool.query(`
                    SELECT
                        NULL::int     AS other_user_id,
                        g.id          AS group_id,
                        g.name        AS name,
                        NULL::varchar AS other_username,
                        NULL::varchar AS other_first_name,
                        NULL::varchar AS other_last_name,
                        'Nouveau groupe'::varchar AS last_message,
                        g.created_at  AS last_message_time,
                        0             AS unread_count
                    FROM groups g
                    JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = $1
                    ORDER BY g.created_at DESC
                `, [userId]);
                groupRows = groupConvs.rows;

                // Enrichir avec le vrai dernier message
                for (const grp of groupRows) {
                    try {
                        const lastMsg = await pool.query(
                            `SELECT content, created_at FROM group_messages WHERE group_id = $1 ORDER BY created_at DESC LIMIT 1`,
                            [grp.group_id]
                        );
                        if (lastMsg.rows.length > 0) {
                            grp.last_message = lastMsg.rows[0].content;
                            grp.last_message_time = lastMsg.rows[0].created_at;
                        }
                    } catch (_) {}
                }
            } catch (groupErr) {
                console.warn('⚠️ Erreur groupes:', groupErr.message);
            }

            // Fusion & tri
            const all = [...privateConvs.rows, ...groupRows].sort((a, b) => {
                const ta = a.last_message_time ? new Date(a.last_message_time).getTime() : 0;
                const tb = b.last_message_time ? new Date(b.last_message_time).getTime() : 0;
                return tb - ta;
            });

            res.json(all);
        } catch (error) {
            console.error('Erreur getConversations:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Messages privés ─────────────────────────────────────────────────────
    getMessages: async (req, res) => {
        try {
            const { userId } = req.params;
            const currentUserId = req.user.id;

            const result = await pool.query(`
                SELECT id, sender_id, recipient_id AS receiver_id, text AS content, created_at, file_url, file_type
                FROM messages
                WHERE (sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1)
                ORDER BY created_at ASC
            `, [currentUserId, userId]);

            await pool.query(`
                UPDATE messages SET is_read = true
                WHERE recipient_id = $1 AND sender_id = $2 AND is_read = false
            `, [currentUserId, userId]);

            res.json(result.rows);
        } catch (error) {
            console.error('Erreur récupération messages:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Envoyer un message privé ─────────────────────────────────────────────
    sendMessage: async (req, res) => {
        try {
            const { receiverId, content, recipientId, text, fileUrl, fileType } = req.body;
            const senderId = req.user.id;
            const finalReceiverId = receiverId || recipientId;
            const finalContent = content || text || ""; // Autoriser contenu vide si fichier

            if (!finalReceiverId || (!finalContent.trim() && !fileUrl)) {
                return res.status(400).json({ error: 'Destinataire et texte/fichier requis' });
            }

            const result = await pool.query(`
                INSERT INTO messages (sender_id, recipient_id, text, created_at, is_read, file_url, file_type)
                VALUES ($1, $2, $3, NOW(), false, $4, $5)
                RETURNING id, sender_id, recipient_id AS receiver_id, text AS content, created_at, file_url, file_type
            `, [senderId, finalReceiverId, finalContent, fileUrl || null, fileType || null]);

            res.status(201).json(result.rows[0]);
        } catch (error) {
            console.error('Erreur envoi message privé:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Uploader un fichier (Image/PDF) ───────────────────────────────────
    uploadChatFile: async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ error: "Aucun fichier uploadé." });
            }

            const fullUrl = req.protocol + '://' + req.get('host') + '/uploads/chat/' + req.file.filename;
            
            res.json({
                fileUrl: fullUrl,
                fileType: req.file.mimetype.startsWith('image/') ? 'image' : 'pdf',
                originalName: req.file.originalname
            });
        } catch (error) {
            console.error('Erreur upload chat file:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Membres d'un groupe ──────────────────────────────────────────────────
    // GET /api/messages/group/:groupId/members
    // Retourne TOUS les membres inscrits dans group_members,
    // même ceux qui n'ont jamais envoyé de message.
    getGroupMembers: async (req, res) => {
        try {
            const { groupId } = req.params;
            const userId = req.user.id;

            // Vérif : l'appelant est bien membre du groupe
            const membership = await pool.query(
                'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
                [groupId, userId]
            );
            if (membership.rows.length === 0) {
                return res.status(403).json({ error: 'Accès refusé' });
            }

            // Tous les membres depuis group_members (pas depuis les messages)
            const result = await pool.query(`
                SELECT u.id, u.username, u.first_name, u.last_name
                FROM group_members gm
                JOIN users u ON u.id = gm.user_id
                WHERE gm.group_id = $1
                ORDER BY u.first_name ASC
            `, [groupId]);

            res.json({ members: result.rows });
        } catch (error) {
            console.error('Erreur getGroupMembers:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Messages de groupe ───────────────────────────────────────────────────
    getGroupMessages: async (req, res) => {
        try {
            const { groupId } = req.params;
            const userId = req.user.id;

            const membership = await pool.query(
                'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
                [groupId, userId]
            );
            if (membership.rows.length === 0) {
                return res.status(403).json({ error: 'Accès refusé' });
            }

            const result = await pool.query(`
                SELECT gm.id, gm.sender_id, gm.content, gm.created_at, gm.file_url, gm.file_type,
                       u.username, u.first_name, u.last_name
                FROM group_messages gm
                JOIN users u ON u.id = gm.sender_id
                WHERE gm.group_id = $1
                ORDER BY gm.created_at ASC
            `, [groupId]);

            res.json(result.rows);
        } catch (error) {
            console.error('Erreur messages groupe:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    // ─── Envoyer dans un groupe ───────────────────────────────────────────────
    sendGroupMessage: async (req, res) => {
        try {
            const senderId = req.user.id;

            const rawGroupId = req.body.groupId ?? req.body.group_id;
            const groupId = parseInt(rawGroupId, 10);
            const content = req.body.content?.trim() || "";
            const fileUrl = req.body.fileUrl;
            const fileType = req.body.fileType;

            console.log(`[sendGroupMessage] senderId=${senderId} groupId=${groupId} fileUrl=${fileUrl}`);

            if (!groupId || isNaN(groupId)) {
                return res.status(400).json({ error: 'groupId manquant ou invalide' });
            }
            if (!content && !fileUrl) {
                return res.status(400).json({ error: 'Message ou fichier requis' });
            }

            const membership = await pool.query(
                'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
                [groupId, senderId]
            );
            if (membership.rows.length === 0) {
                return res.status(403).json({ error: 'Accès refusé : vous n\'êtes pas membre de ce groupe' });
            }

            const result = await pool.query(`
                INSERT INTO group_messages (group_id, sender_id, content, created_at, file_url, file_type)
                VALUES ($1, $2, $3, NOW(), $4, $5)
                RETURNING id, sender_id, content, created_at, file_url, file_type
            `, [groupId, senderId, content, fileUrl || null, fileType || null]);

            console.log(`[sendGroupMessage] ✅ Message inséré id=${result.rows[0].id}`);
            res.status(201).json(result.rows[0]);

        } catch (error) {
            console.error('[sendGroupMessage] ❌ ERREUR DÉTAILLÉE:', error.message);
            console.error(error.stack);
            res.status(500).json({ error: 'Erreur serveur', detail: error.message });
        }
    },

    // ─── Contacts ────────────────────────────────────────────────────────────
    getContacts: async (req, res) => {
        try {
            const result = await pool.query(
                'SELECT id, username, email, avatarurl FROM users WHERE id != $1 ORDER BY username',
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },
        // ─── Quitter un groupe ────────────────────────────────────────────────────
    leaveGroup: async (req, res) => {
        try {
            const { groupId } = req.params;
            const userId = req.user.id;

            const result = await pool.query(
                'DELETE FROM group_members WHERE group_id = $1 AND user_id = $2',
                [groupId, userId]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({ message: "Membre non trouvé dans ce groupe" });
            }

            res.json({ message: "Vous avez quitté le groupe avec succès" });
        } catch (error) {
            console.error("Erreur leaveGroup:", error);
            res.status(500).json({ message: "Erreur lors de la sortie du groupe" });
        }
    },

    // ─── Archiver une conversation ────────────────────────────────────────────
    archiveConversation: async (req, res) => {
        try {
            const { userId } = req.params;
            await pool.query(
                `INSERT INTO archived_conversations (user_id, archived_with_user_id)
                 VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [req.user.id, userId]
            );
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: 'Erreur serveur' });
        }
    }
};