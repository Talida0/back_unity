// backend/controllers/amiController.js
const { pool } = require('../config/db');

module.exports = {
    getAllUsers: async (req, res) => {
        try {
            const result = await pool.query(
                'SELECT id, username, email, first_name, last_name, bio, avatarurl, classe FROM users WHERE id != $1 ORDER BY first_name',
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur utilisateurs:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getMyFriends: async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT DISTINCT u.id, u.username, u.email, u.first_name, u.last_name, u.bio
                 FROM users u
                 JOIN friendships f ON (
                    (f.user_id_1 = $1 AND f.user_id_2 = u.id) OR
                    (f.user_id_2 = $1 AND f.user_id_1 = u.id)
                 )
                 WHERE f.status = 'accepted'
                 ORDER BY u.first_name`,
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur amis:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getFriendsByUserId: async (req, res) => {
        try {
            const { id } = req.params;
            const result = await pool.query(
                `SELECT DISTINCT u.id, u.username, u.email, u.first_name, u.last_name, u.bio
                 FROM users u
                 JOIN friendships f ON (
                    (f.user_id_1 = $1 AND f.user_id_2 = u.id) OR
                    (f.user_id_2 = $1 AND f.user_id_1 = u.id)
                 )
                 WHERE f.status = 'accepted'
                 ORDER BY u.first_name`,
                [id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur amis by ID:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getFriendRequests: async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.bio
                 FROM users u
                 JOIN friendships f ON f.user_id_1 = u.id
                 WHERE f.user_id_2 = $1 AND f.status = 'pending'
                 ORDER BY u.first_name`,
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur demandes:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getSentRequests: async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.bio
                 FROM users u
                 JOIN friendships f ON f.user_id_2 = u.id
                 WHERE f.user_id_1 = $1 AND f.status = 'pending'
                 ORDER BY u.first_name`,
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur demandes envoyées:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    addFriend: async (req, res) => {
        try {
            const { friendId, toId } = req.body;
            const targetId = toId || friendId;
            const fromId = req.user.id;

            if (!targetId) {
                return res.status(400).json({ error: 'friendId requis' });
            }

            const userExists = await pool.query('SELECT id FROM users WHERE id = $1', [targetId]);
            if (userExists.rows.length === 0) {
                return res.status(404).json({ error: 'Utilisateur introuvable' });
            }

            const existing = await pool.query(
                `SELECT id FROM friendships 
                 WHERE (user_id_1 = $1 AND user_id_2 = $2) OR (user_id_1 = $2 AND user_id_2 = $1)`,
                [fromId, targetId]
            );

            if (existing.rows.length > 0) {
                return res.status(400).json({ error: 'Relation déjà existante' });
            }

            await pool.query(
                'INSERT INTO friendships (user_id_1, user_id_2, status) VALUES ($1, $2, $3)',
                [fromId, targetId, 'pending']
            );

            // ✅ NOTIFICATION : demande d'ami reçue
            await pool.query(
                `INSERT INTO notifications (user_id, from_user_id, type, message)
                 VALUES ($1, $2, $3, $4)`,
                [targetId, fromId, 'friend_request', "Vous avez reçu une demande d'ami"]
            );

            console.log(`✓ Notification envoyée à userId ${targetId}`);
            res.json({ success: true, message: 'Demande envoyée' });
        } catch (error) {
            console.error('❌ Erreur ajout ami:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    acceptRequest: async (req, res) => {
        try {
            const { friendId, requesterId, fromId } = req.body;
            const senderId = requesterId || fromId || friendId;
            const toId = req.user.id;

            if (!senderId) {
                return res.status(400).json({ error: 'requesterId requis' });
            }

            const result = await pool.query(
                `UPDATE friendships 
                 SET status = 'accepted' 
                 WHERE user_id_1 = $1 AND user_id_2 = $2 AND status = 'pending'
                 RETURNING *`,
                [senderId, toId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Demande introuvable' });
            }

            // ✅ NOTIFICATION : demande d'ami acceptée
            await pool.query(
                `INSERT INTO notifications (user_id, from_user_id, type, message)
                 VALUES ($1, $2, $3, $4)`,
                [senderId, toId, 'friend_accepted', "A accepté votre demande d'ami"]
            );

            console.log(`✓ Notification envoyée à userId ${senderId}`);
            res.json({ success: true, message: 'Ami ajouté' });
        } catch (error) {
            console.error('❌ Erreur acceptation:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    rejectRequest: async (req, res) => {
        try {
            const { friendId, requesterId, fromId } = req.body;
            const senderId = requesterId || fromId || friendId;
            const toId = req.user.id;

            console.log(`[rejectRequest] Attempting to reject request from ${senderId} to ${toId}`);

            if (!senderId) {
                return res.status(400).json({ error: 'requesterId requis' });
            }

            const result = await pool.query(
                `DELETE FROM friendships 
                 WHERE user_id_1 = $1 AND user_id_2 = $2 AND status = 'pending'
                 RETURNING *`,
                [senderId, toId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Demande introuvable' });
            }

            // ✅ NOTIFICATION : demande d'ami refusée
            await pool.query(
                `INSERT INTO notifications (user_id, from_user_id, type, message)
                 VALUES ($1, $2, $3, $4)`,
                [senderId, toId, 'friend_rejected', "A refusé votre demande d'ami"]
            );

            console.log(`✓ Notification envoyée à userId ${senderId}`);
            res.json({ success: true, message: 'Demande rejetée' });
        } catch (error) {
            console.error('❌ Erreur rejet:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    removeFriend: async (req, res) => {
        try {
            const { friendId } = req.body;
            const userId = req.user.id;

            if (!friendId) {
                return res.status(400).json({ error: 'friendId requis' });
            }

            const result = await pool.query(
                `DELETE FROM friendships 
                 WHERE (user_id_1 = $1 AND user_id_2 = $2) OR (user_id_1 = $2 AND user_id_2 = $1)
                 AND status = 'accepted'
                 RETURNING *`,
                [userId, friendId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Ami introuvable' });
            }

            res.json({ success: true, message: 'Ami supprimé' });
        } catch (error) {
            console.error('❌ Erreur suppression ami:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getMyGroups: async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT g.id, g.name, g.description, COUNT(gm.user_id) as memberCount
                 FROM groups g
                 LEFT JOIN group_members gm ON g.id = gm.group_id
                 WHERE g.id IN (
                    SELECT group_id FROM group_members WHERE user_id = $1
                 )
                 GROUP BY g.id, g.name, g.description
                 ORDER BY g.created_at DESC`,
                [req.user.id]
            );
            res.json(result.rows);
        } catch (error) {
            console.error('❌ Erreur groupes:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    createGroup: async (req, res) => {
        try {
            const { name, description, memberIds } = req.body;
            const creatorId = req.user.id;

            if (!name) {
                return res.status(400).json({ error: 'Nom requis' });
            }

            const groupResult = await pool.query(
                'INSERT INTO groups (name, description, creator_id, created_at) VALUES ($1, $2, $3, NOW()) RETURNING id',
                [name, description || '', creatorId]
            );

            const groupId = groupResult.rows[0].id;

            await pool.query(
                'INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1, $2, NOW())',
                [groupId, creatorId]
            );

            if (memberIds && memberIds.length > 0) {
                for (const memberId of memberIds) {
                    await pool.query(
                        'INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1, $2, NOW())',
                        [groupId, memberId]
                    );

                    // ✅ NOTIFICATION : ajouté à un groupe
                    await pool.query(
                        `INSERT INTO notifications (user_id, from_user_id, type, message)
                         VALUES ($1, $2, $3, $4)`,
                        [memberId, creatorId, 'group_added', "Vous avez été ajouté à un groupe"]
                    );
                }
            }

            res.json({ success: true, groupId, message: 'Groupe créé' });
        } catch (error) {
            console.error('❌ Erreur groupe:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getGroupDetails: async (req, res) => {
        try {
            const { id } = req.params;
            const groupResult = await pool.query(
                'SELECT id, name, description, creator_id FROM groups WHERE id = $1',
                [id]
            );

            if (groupResult.rows.length === 0) {
                return res.status(404).json({ error: 'Groupe introuvable' });
            }

            const membersResult = await pool.query(
                `SELECT u.id, u.username, u.first_name, u.last_name, u.avatarurl, u.classe
                 FROM users u
                 JOIN group_members gm ON u.id = gm.user_id
                 WHERE gm.group_id = $1`,
                [id]
            );

            const group = groupResult.rows[0];
            group.members = membersResult.rows;

            res.json(group);
        } catch (error) {
            console.error('❌ Erreur détails groupe:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    addMemberToGroup: async (req, res) => {
        console.log('🔹 Tentative ajout membres au groupe:', req.params.id);
        console.log('🔹 Body:', req.body);
        try {
            const { id } = req.params;
            const { memberIds } = req.body;
            const senderId = req.user.id;

            if (!memberIds || !Array.isArray(memberIds)) {
                return res.status(400).json({ error: 'memberIds requis' });
            }

            const groupId = parseInt(id, 10);
            if (isNaN(groupId)) {
                return res.status(400).json({ error: 'ID de groupe invalide' });
            }

            for (const memberId of memberIds) {
                await pool.query(
                    'INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1, $2, NOW()) ON CONFLICT (group_id, user_id) DO NOTHING',
                    [groupId, memberId]
                );

                // ✅ NOTIFICATION
                await pool.query(
                    `INSERT INTO notifications (user_id, from_user_id, type, message)
                     VALUES ($1, $2, $3, $4)`,
                    [memberId, senderId, 'group_added', "Vous avez été ajouté à un groupe"]
                );
            }

            res.json({ success: true, message: 'Membres ajoutés' });
        } catch (error) {
            console.error('❌ Erreur ajout membres:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    },

    getFriendshipStatus: async (req, res) => {
        try {
            const { friendId } = req.params;
            const myId = req.user.id;

            const result = await pool.query(
                `SELECT status, user_id_1 as requester FROM friendships 
                 WHERE (user_id_1 = $1 AND user_id_2 = $2) OR (user_id_1 = $2 AND user_id_2 = $1)`,
                [myId, friendId]
            );

            if (result.rows.length === 0) {
                return res.json({ status: 'none' });
            }

            const friendship = result.rows[0];
            res.json({ 
                status: friendship.status,
                isRequester: friendship.requester == myId
            });
        } catch (error) {
            console.error('❌ Erreur status:', error);
            res.status(500).json({ error: 'Erreur serveur' });
        }
    }
};