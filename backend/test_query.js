const { pool } = require('./config/db');

async function test() {
    try {
        const result = await pool.query(
            `SELECT 
                c.id, c.content, c.created_at, 
                u.id AS user_id, u.username, u.first_name, u.last_name, 
                COALESCE(u.avatarurl, 'https://i.pravatar.cc/150') AS avatarurl 
            FROM post_comments c
            JOIN users u ON c.user_id = u.id
            WHERE c.post_id = $1
            ORDER BY c.created_at ASC`,
            [1]
        );
        console.log("SUCCESS");
        console.log(result.rows);
    } catch(e) {
        console.log("FAIL", e.message);
    }
    process.exit();
}
test();
