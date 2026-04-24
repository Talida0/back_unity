// backend/controllers/authController.js
const { pool } = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = 'VOTRE_SUPER_CLE_SECRETE_ETUDIANTE_123';
const ALLOWED_DOMAINS = ['@esme.fr'];

const isStudentEmail = (email) => {
    return ALLOWED_DOMAINS.some(domain => email.endsWith(domain));
};

// =====================
// REGISTER
// =====================
exports.register = async (req, res) => {
        let { 
        username, 
        email, 
        password, 
        firstName,   // camelCase depuis Kotlin
        first_name,  // snake_case depuis le JSON
        lastName,    // camelCase depuis Kotlin  
        last_name,   // snake_case depuis le JSON
        role, 
        classe 
    } = req.body;

    // Normalise les deux formats
    const prenom = firstName || first_name;
    const nom = lastName || last_name;

    if (!username || !email || !password || !prenom || !nom || !role) {
        return res.status(400).json({ error: 'Tous les champs sont requis' });
    }

    if (role === 'eleve' && !classe) {
        return res.status(400).json({ error: 'La classe est requise pour les étudiants' });
    }

    email = email.trim().toLowerCase();

    // Déscommente si tu veux restreindre aux emails @esme.fr en production
    // if (!isStudentEmail(email)) {
    //     return res.status(403).json({ error: 'Inscription réservée aux étudiants ESME.' });
    // }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash, first_name, last_name, role, classe) 
             VALUES ($1, $2, $3, $4, $5, $6, $7) 
             RETURNING id, username, email, first_name, last_name, role, classe`,
            [username, email, hashedPassword, firstName, lastName, role, classe || null]
        );

        res.status(201).json({ message: 'Utilisateur créé', user: result.rows[0] });

    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: "Nom d'utilisateur ou email déjà utilisé" });
        }
        console.error('AUTH REGISTER ERROR:', err);
        res.status(500).json({ error: 'Erreur serveur', details: err.message });
    }
};

// =====================
// LOGIN
// =====================
exports.login = async (req, res) => {
    let { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email et mot de passe requis' });
    }

    email = email.trim().toLowerCase();

    try {
        const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        const user = result.rows[0];

        if (!user) return res.status(401).json({ error: 'Email ou mot de passe incorrect' });

        // ✅ CORRIGÉ : password_hash au lieu de password
        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) return res.status(401).json({ error: 'Email ou mot de passe incorrect' });

        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.json({
            message: 'Connexion réussie',
            token: token,
            user: { 
                id: user.id, 
                username: user.username, 
                email: user.email,
                firstName: user.first_name,
                lastName: user.last_name,
                role: user.role,
                classe: user.classe
            }
        });

    } catch (err) {
        console.error('AUTH LOGIN ERROR:', err);
        res.status(500).json({ error: 'Erreur serveur', details: err.message });
    }
};

// =====================
// FORGOT PASSWORD
// =====================
exports.forgotPassword = async (req, res) => {
    let { email } = req.body;
    
    if (!email) {
        return res.status(400).json({ error: 'Email requis' });
    }

    email = email.trim().toLowerCase();

    try {
        const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        const user = result.rows[0];

        if (!user) {
            return res.json({ message: 'Si un compte correspond à cette adresse, une notification a été envoyée à l\'administrateur.' });
        }

        // Générer un mot de passe temporaire aléatoire (ex: temp_a8b4c)
        const tempPassword = 'temp_' + Math.random().toString(36).substring(2, 8);
        const hashedPassword = await bcrypt.hash(tempPassword, 10);

        // Mettre à jour le mot de passe dans la base de données
        await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashedPassword, user.id]);

        // Créer une notification pour les administrateurs (ex: Agnès Bouelle)
        const admins = await pool.query("SELECT id FROM users WHERE role = 'personnel'");
        for (let admin of admins.rows) {
            await pool.query(
                `INSERT INTO notifications (user_id, from_user_id, type, message, preview)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    admin.id, 
                    user.id, 
                    'admin_alert', 
                    `Demande de réinitialisation pour ${user.email}.`,
                    `Nouveau mot de passe temporaire : ${tempPassword}`
                ]
            );
        }

        // Comme il n'y a pas de système d'e-mail configuré pour le projet, 
        // on affiche le mot de passe temporaire directement dans la console du serveur Node.js
        console.log(`\n========================================`);
        console.log(`🔑 DEMANDE DE REINITIALISATION DE MOT DE PASSE`);
        console.log(`Utilisateur : ${user.email} (${user.first_name || ''} ${user.last_name || ''})`);
        console.log(`NOUVEAU MOT DE PASSE TEMPORAIRE : ${tempPassword}`);
        console.log(`========================================\n`);

        res.json({ message: 'Demande envoyée ! L\'admin vous contactera.' });

    } catch (err) {
        console.error('AUTH FORGOT PASSWORD ERROR:', err);
        res.status(500).json({ error: 'Erreur serveur', details: err.message });
    }
};

// =====================
// CHANGE PASSWORD
// =====================
exports.changePassword = async (req, res) => {
    let { oldPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!oldPassword || !newPassword) {
        return res.status(400).json({ error: 'L\'ancien et le nouveau mot de passe sont requis' });
    }

    try {
        const result = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
        const user = result.rows[0];

        if (!user) {
            return res.status(404).json({ error: 'Utilisateur introuvable' });
        }

        const match = await bcrypt.compare(oldPassword, user.password_hash);
        if (!match) {
            return res.status(401).json({ error: 'L\'ancien mot de passe est incorrect' });
        }

        const hashedNewPassword = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashedNewPassword, userId]);

        res.json({ message: 'Mot de passe modifié avec succès' });

    } catch (err) {
        console.error('AUTH CHANGE PASSWORD ERROR:', err);
        res.status(500).json({ error: 'Erreur serveur', details: err.message });
    }
};