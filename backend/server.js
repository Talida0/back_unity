// backend/server.js
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const { pool } = require('./config/db'); // Assure-toi que ce fichier existe

// Routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users'); 
const postRoutes = require('./routes/posts');
const messageRoutes = require('./routes/message');
const friendsRoutes = require('./routes/ami');
const contentRoutes = require('./routes/content');

const app = express();
const port = 3000;

// =======================
// Gestion des exceptions
// =======================
process.on('uncaughtException', (err) => {
    console.error('❌ Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

// =======================
// Middlewares
// =======================
app.use(cors());
app.use(bodyParser.json());

// =======================
// TEST & INITIALISATION DB
// =======================
async function testDatabaseConnection() {
    try {
        const result = await pool.query('SELECT NOW()');
        console.log('✓ Connexion à PostgreSQL réussie:', result.rows[0].now);
    } catch (error) {
        console.error('❌ Impossible de se connecter à PostgreSQL:', error.message);
    }
}

async function initializeDatabase() {
    try {
        console.log('🔹 Vérification/migration des tables et colonnes...');

        // Créer la table users si elle n'existe pas
        const userTableExists = await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                first_name VARCHAR(50),
                last_name VARCHAR(50),
                bio VARCHAR(160),
                avatarurl VARCHAR(255),
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('✓ Table users OK');

        // Créer les index pour la recherche (un par un pour éviter les erreurs)
        try {
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`);
            // Ajouter les colonnes manquantes si elles n'existent pas
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(50);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(50);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_first_name ON users(first_name);`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_last_name ON users(last_name);`);
            console.log('✓ Index créés');
        } catch (indexErr) {
            console.log('⚠️ Index déjà existants ou erreur mineure:', indexErr.message);
        }

        // Table messages
        await pool.query(`
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                recipient_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                text TEXT NOT NULL,
                file_url VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                is_read BOOLEAN DEFAULT false
            );
        `);
        console.log('✓ Table messages OK');

        // Table conversations archivées
        await pool.query(`
            CREATE TABLE IF NOT EXISTS archived_conversations (
                user_id INT NOT NULL,
                archived_with_user_id INT NOT NULL,
                archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (user_id, archived_with_user_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (archived_with_user_id) REFERENCES users(id) ON DELETE CASCADE
            );
        `);
        console.log('✓ Table archived_conversations OK');

        // Table friendships
        await pool.query(`
            CREATE TABLE IF NOT EXISTS friendships (
                id SERIAL PRIMARY KEY,
                user_id_1 INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                user_id_2 INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status VARCHAR(20) DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id_1, user_id_2)
            );
        `);
        console.log('✓ Table friendships OK');

        // Table groups
        await pool.query(`
            CREATE TABLE IF NOT EXISTS groups (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                description TEXT,
                creator_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('✓ Table groups OK');

        // Table group_members
        await pool.query(`
            CREATE TABLE IF NOT EXISTS group_members (
                id SERIAL PRIMARY KEY,
                group_id INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(group_id, user_id)
            );
        `);
        console.log('✓ Table group_members OK');

        console.log('✓ Migration BD terminée ✅');

    } catch (error) {
        console.error('⚠️ Erreur lors de la migration:', error.message);
        console.error('Stack:', error.stack);
        // Ne pas arrêter le serveur, juste log l'erreur
    }
}

// =======================
// Routes API
// =======================
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/ami', friendsRoutes);
app.use('/api/content', contentRoutes);
app.use('/uploads', express.static('uploads'));


// Servir le frontend
app.use(express.static(path.join(__dirname, '../')));

// Middleware erreur
app.use((err, req, res, next) => {
    console.error('❌ Middleware error:', err.message);
    res.status(500).json({ error: 'Erreur serveur', message: err.message });
});

// =======================
// LANCEMENT SERVEUR
// =======================
async function startServer() {
    console.log('➡️ Démarrage du serveur...');

    await testDatabaseConnection();
    await initializeDatabase();

    app.listen(port, () => {
        console.log(`✓ Serveur backend démarré sur http://localhost:${port}`);
    });
}

// Start
startServer().catch(err => {
    console.error('❌ Erreur démarrage serveur:', err);
});
