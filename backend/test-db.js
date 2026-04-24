const { pool } = require('./config/db');

async function testDb() {
    try {
        const res = await pool.query('SELECT * FROM users ORDER BY id DESC LIMIT 5');
        console.log("USERS:", JSON.stringify(res.rows, null, 2));
    } catch(e) {
        console.error("DB ERR:", e);
    } finally {
        pool.end();
    }
}
testDb();
