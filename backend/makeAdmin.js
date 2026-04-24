const { pool } = require('./config/db'); 
pool.query("UPDATE users SET role = 'personnel', is_verified = true WHERE email = 'agnes.bouelle@esme.fr' RETURNING *")
  .then(r => console.log('Updated:', r.rows))
  .catch(console.error)
  .finally(() => process.exit(0));
