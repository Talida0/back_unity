// backend/controllers/userController.js
const { pool } = require('../config/db'); 

// 1. Récupérer les informations de l'utilisateur connecté (route GET /api/users/me)
// L'ID utilisateur a été attaché à req.user par le middleware 'protect'
exports.getMe = async (req, res) => {
    const userId = req.user.id; 
    
    try {
        // Récupérer uniquement les informations non sensibles
        const result = await pool.query(
            'SELECT id, username, email, role, first_name, last_name, bio, avatarurl, classe, created_at FROM users WHERE id = $1',
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        // Renvoie l'objet utilisateur dans la clé `user` pour être cohérent avec les autres endpoints
        res.status(200).json({ user: result.rows[0] });

    } catch (error) {
        console.error('Erreur lors de la récupération du profil:', error);
        res.status(500).json({ message: "Erreur serveur lors de la récupération du profil." });
    }
};

// 2. Mettre à jour le profil (route PUT /api/users/me)
exports.updateProfile = async (req, res) => {
    const userId = req.user.id;
    const { 
        username, 
        bio, 
        avatarurl, 
        firstName, 
        first_name, 
        firstname,
        lastName, 
        last_name, 
        lastname,
        classe 
    } = req.body; 

    if (!username) {
        return res.status(400).json({ message: "Le nom d'utilisateur est requis." });
    }

    try {
        const finalFirstName = firstName || first_name || firstname || null;
        const finalLastName = lastName || last_name || lastname || null;

        console.log('Mise à jour du profil pour userId:', userId, { username, bio, finalFirstName, finalLastName, classe });
        
        const result = await pool.query(
            `UPDATE users 
             SET username = $1, bio = $2, avatarurl = $3, first_name = $4, last_name = $5, classe = $6 
             WHERE id = $7 
             RETURNING id, username, email, role, bio, avatarurl, first_name, last_name, classe, created_at`,
            [username, bio || null, avatarurl || null, finalFirstName, finalLastName, classe || null, userId]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        console.log('✓ Profil mis à jour avec succès');
        res.status(200).json({ 
            message: "Profil mis à jour avec succès.", 
            user: result.rows[0] 
        });

    } catch (error) {
        console.error('❌ Erreur lors de la mise à jour du profil:', error.message);
        console.error('Code erreur:', error.code);
        console.error('Détails:', error);
        
        // Code 23505 est l'erreur d'unicité dans PostgreSQL
        if (error.code === '23505') {
            return res.status(400).json({ message: "Ce nom d'utilisateur est déjà pris." });
        }
        // Code 42703 = colonne n'existe pas
        if (error.code === '42703') {
            return res.status(500).json({ message: "Erreur de structure DB: colonne manquante. Veuillez contacter l'admin." });
        }
        res.status(500).json({ message: "Erreur serveur lors de la mise à jour." });
    }
};

// 2.5 Upload d'Avatar (route PUT /api/users/me/avatar)
exports.uploadAvatar = async (req, res) => {
    const userId = req.user.id;

    if (!req.file) {
        return res.status(400).json({ message: "Aucune image n'a été uploadée." });
    }

    try {
        const fullUrl = req.protocol + '://' + req.get('host') + '/uploads/avatars/' + req.file.filename;

        const result = await pool.query(
            'UPDATE users SET avatarurl = $1 WHERE id = $2 RETURNING id, avatarurl',
            [fullUrl, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        res.status(200).json({
            message: "Avatar mis à jour avec succès",
            avatarUrl: fullUrl
        });

    } catch (error) {
        console.error('Erreur lors de l\'upload de l\'avatar:', error);
        res.status(500).json({ message: "Erreur serveur." });
    }
};

// 3. Rechercher des utilisateurs (route GET /api/users/search?q=query)
exports.searchUsers = async (req, res) => {
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
        return res.status(400).json({ message: "La requête de recherche doit contenir au moins 2 caractères." });
    }

    try {
        const query = q.trim();
        const result = await pool.query(
            `SELECT id, username, first_name, last_name, bio, avatarurl 
             FROM users 
             WHERE username ILIKE $1 
                OR first_name ILIKE $1 
                OR last_name ILIKE $1 
                OR (first_name || ' ' || last_name) ILIKE $1
             LIMIT 10`,
            [`%${query}%`]
        );

        res.status(200).json({ users: result.rows });

    } catch (error) {
        console.error('Erreur lors de la recherche d\'utilisateurs:', error);
        res.status(500).json({ message: "Erreur serveur lors de la recherche." });
    }
};

// 3.5. Récupérer tous les utilisateurs (pour les enseignants) (route GET /api/users)
exports.getAllUsers = async (req, res) => {
    // Sécurité: vérifier si l'utilisateur est enseignant ou personnel
    if (req.user.role !== 'enseignant' && req.user.role !== 'personnel' && req.user.role !== 'admin') {
        return res.status(403).json({ message: "Accès réservé au personnel éducatif." });
    }

    try {
        const result = await pool.query(
            `SELECT id, username, first_name, last_name, bio, avatarurl, classe 
             FROM users 
             ORDER BY classe, first_name, last_name`
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Erreur lors de la récupération de tous les utilisateurs:', error);
        res.status(500).json({ message: "Erreur serveur lors de la récupération des utilisateurs." });
    }
};

// 4. Récupérer un utilisateur par ID (route GET /api/users/:id)
exports.getUserById = async (req, res) => {
    const { id } = req.params;

    try {
        const result = await pool.query(
            'SELECT id, username, first_name, last_name, bio, avatarurl, role, classe FROM users WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        res.status(200).json(result.rows[0]);

    } catch (error) {
        console.error('Erreur lors de la récupération de l\'utilisateur:', error);
        res.status(500).json({ message: "Erreur serveur." });
    }
};



// 5. Supprimer le compte (route DELETE /api/users/me)
exports.deleteUser = async (req, res) => {
    const userId = req.user.id;

    try {
        const result = await pool.query(
            'DELETE FROM users WHERE id = $1 RETURNING id',
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        res.status(200).json({ message: "Compte supprimé avec succès." });

    } catch (error) {
        console.error('Erreur lors de la suppression du compte:', error);
        res.status(500).json({ message: "Erreur serveur lors de la suppression." });
    }
};