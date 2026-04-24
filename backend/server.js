// backend/server.js
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const { pool } = require('./config/db');

// Routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users'); 
const postRoutes = require('./routes/posts');
const messageRoutes = require('./routes/message');
const friendsRoutes = require('./routes/ami');
const contentRoutes = require('./routes/content');
const notificationRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin'); // ✅ AJOUTÉ

const app = express();
const port = 3000;

process.on('uncaughtException', (err) => {
    console.error('❌ Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

app.use(cors());
app.use(bodyParser.json());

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

        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                password_hash VARCHAR(255),
                password VARCHAR(255),
                first_name VARCHAR(50),
                last_name VARCHAR(50),
                role VARCHAR(50) DEFAULT 'eleve',
                classe VARCHAR(50),
                bio VARCHAR(160),
                avatarurl VARCHAR(255),
                is_verified BOOLEAN DEFAULT false,
                verification_token VARCHAR(255),
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('✓ Table users OK');

        try {
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(50);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(50);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password VARCHAR(255);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'eleve';`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS classe VARCHAR(50);`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT false;`);
            await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token VARCHAR(255);`);
            // Force les comptes existants à true pour éviter le blocage
            await pool.query(`UPDATE users SET is_verified = true WHERE verification_token IS NULL AND is_verified IS NOT true;`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_first_name ON users(first_name);`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_last_name ON users(last_name);`);
            console.log('✓ Index et colonnes additionnelles créées');
        } catch (indexErr) {
            console.log('⚠️ Index déjà existants ou erreur mineure:', indexErr.message);
        }

        await pool.query(`
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                recipient_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                text TEXT NOT NULL,
                file_url TEXT,
                file_type VARCHAR(50),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                is_read BOOLEAN DEFAULT false
            );
            ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_url TEXT;
            ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_type VARCHAR(50);
        `);
        console.log('✓ Table messages OK');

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

        // ✅ AJOUTÉ : Table notifications
        await pool.query(`
        CREATE TABLE IF NOT EXISTS notifications (
            id SERIAL PRIMARY KEY,
            user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            from_user_id INT REFERENCES users(id) ON DELETE SET NULL,
            type VARCHAR(50) NOT NULL,
            message TEXT NOT NULL,
            preview TEXT,
            post_id INT,
            announcement_id INT,
            is_read BOOLEAN DEFAULT false,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
        await pool.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS event_id INT;`);
        console.log('✓ Table notifications OK');

        // ✅ AJOUTÉ : Table group_messages
        await pool.query(`
            CREATE TABLE IF NOT EXISTS group_messages (
                id SERIAL PRIMARY KEY,
                group_id INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                content TEXT NOT NULL,
                file_url TEXT,
                file_type VARCHAR(50),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            ALTER TABLE group_messages ADD COLUMN IF NOT EXISTS file_url TEXT;
            ALTER TABLE group_messages ADD COLUMN IF NOT EXISTS file_type VARCHAR(50);
        `);
        console.log('✓ Table group_messages OK');

        // ✅ AJOUTÉ : Table events (pour les enseignants)
        await pool.query(`
            CREATE TABLE IF NOT EXISTS events (
                id SERIAL PRIMARY KEY,
                title VARCHAR(100) NOT NULL,
                description TEXT,
                type VARCHAR(50),
                date DATE NOT NULL,
                classe VARCHAR(50),
                teacher_id INT REFERENCES users(id) ON DELETE CASCADE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        // Sécurité : au cas où la table existait déjà sans ces colonnes
        await pool.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS type VARCHAR(50);`);
        await pool.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS classe VARCHAR(50);`);
        await pool.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS date DATE;`);
        
        console.log('✓ Table events OK');

        console.log('✓ Migration BD terminée ✅');

    } catch (error) {
        console.error('⚠️ Erreur lors de la migration:', error.message);
        console.error('Stack:', error.stack);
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
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes); // ✅ AJOUTÉ
app.use('/uploads', express.static('uploads'));

// ✅ Route d'accès au Tableau de Bord web HTML
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

app.use(express.static(path.join(__dirname, '../')));

app.use((err, req, res, next) => {
    console.error('❌ Middleware error:', err.message);
    res.status(500).json({ error: 'Erreur serveur', message: err.message });
});

async function startServer() {
    console.log('➡️ Démarrage du serveur...');
    await testDatabaseConnection();
    await initializeDatabase();
    app.listen(port, () => {
        console.log(`✓ Serveur backend démarré sur http://localhost:${port}`);
    });
}

startServer().catch(err => {
    console.error('❌ Erreur démarrage serveur:', err);
});