// Insert test users into database
const { pool } = require('./config/db');

async function insertTestUsers() {
    try {
        console.log('📝 Insertion d\'utilisateurs test...');
        
        const users = [
            { username: 'alice', email: 'alice@esme.fr', password_hash: 'test123', first_name: 'Alice', last_name: 'Martin' },
            { username: 'bob', email: 'bob@esme.fr', password_hash: 'test123', first_name: 'Bob', last_name: 'Dupont' },
            { username: 'charlie', email: 'charlie@esme.fr', password_hash: 'test123', first_name: 'Charlie', last_name: 'Leclerc' },
            { username: 'diana', email: 'diana@esme.fr', password_hash: 'test123', first_name: 'Diana', last_name: 'Schmidt' },
            { username: 'eve', email: 'eve@esme.fr', password_hash: 'test123', first_name: 'Eve', last_name: 'Johnson' }
        ];

        for (const user of users) {
            try {
                await pool.query(
                    'INSERT INTO users (username, email, password_hash, first_name, last_name) VALUES ($1, $2, $3, $4, $5)',
                    [user.username, user.email, user.password_hash, user.first_name, user.last_name]
                );
                console.log(`✓ ${user.first_name} ${user.last_name} créé`);
            } catch (err) {
                if (err.code === '23505') {
                    console.log(`⚠️ ${user.first_name} ${user.last_name} existe déjà`);
                } else {
                    console.error(`❌ Erreur pour ${user.first_name}:`, err.message);
                }
            }
        }

        // Afficher les utilisateurs
        const result = await pool.query('SELECT id, username, first_name, last_name FROM users');
        console.log('\n📋 Utilisateurs en base:');
        result.rows.forEach(u => console.log(`  - ${u.username} (${u.first_name} ${u.last_name})`));

        process.exit(0);
    } catch (error) {
        console.error('❌ Erreur:', error.message);
        process.exit(1);
    }
}

insertTestUsers();
