const { pool } = require('../config/db');

// Documents
exports.createDoc = async (req, res) => {
  const { title, url, desc, uploader } = req.body;
  if (!title || !url) return res.status(400).json({ error: 'title and url required' });
  try {
    const result = await pool.query(
      'INSERT INTO docs (title, url, description, uploader, created_at) VALUES ($1,$2,$3,$4,NOW()) RETURNING *',
      [title, url, desc || null, uploader || null]
    );
    res.status(201).json({ doc: result.rows[0] });
  } catch (err) {
    console.error('CREATE DOC ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

exports.listDocs = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM docs ORDER BY created_at DESC LIMIT 200');
    res.json({ docs: result.rows });
  } catch (err) {
    console.error('LIST DOCS ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

// Events
exports.createEvent = async (req, res) => {
  const { title, description, type, date, classe } = req.body;
  const teacherId = req.user.id;

  if (!title || !date) return res.status(400).json({ error: 'title and date required' });

  try {
    const result = await pool.query(
      'INSERT INTO events (title, description, type, date, classe, teacher_id, created_at) VALUES ($1,$2,$3,$4,$5,$6,NOW()) RETURNING *',
      [title, description || null, type || null, date, classe || null, teacherId]
    );
    const event = result.rows[0];

    // ✅ NOTIFICATIONS : Prévenir tous les élèves de la classe
    if (classe) {
      try {
        const students = await pool.query('SELECT id FROM users WHERE classe = $1', [classe]);
        for (const student of students.rows) {
          await pool.query(
            `INSERT INTO notifications (user_id, from_user_id, type, message, event_id)
             VALUES ($1, $2, $3, $4, $5)`,
            [student.id, teacherId, 'event_created', `Nouvel évènement ${type} : ${title}`, event.id]
          );
        }
      } catch (notifErr) {
        console.error('FAILED TO SEND EVENT NOTIFICATIONS', notifErr);
      }
    }

    res.status(201).json(event);
  } catch (err) {
    console.error('CREATE EVENT ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

exports.getEventsByClasse = async (req, res) => {
  const { classe } = req.params;
  console.log(`🔍 Recherche évènements pour la classe : [${classe}]`);
  try {
    const result = await pool.query(
      `SELECT e.*, CONCAT(u.first_name, ' ', u.last_name) as teacher_name 
       FROM events e 
       LEFT JOIN users u ON e.teacher_id = u.id 
       WHERE e.classe = $1 
       ORDER BY e.date ASC`,
      [classe]
    );
    console.log(`✅ ${result.rows.length} évènement(s) trouvé(s)`);
    res.json(result.rows);
  } catch (err) {
    console.error('GET EVENTS BY CLASSE ERROR', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getEventsByTeacher = async (req, res) => {
  const teacherId = req.user.id;
  try {
    const result = await pool.query(
      'SELECT * FROM events WHERE teacher_id = $1 ORDER BY date ASC',
      [teacherId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('GET TEACHER EVENTS ERROR', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.deleteEvent = async (req, res) => {
  const { id } = req.params;
  const teacherId = req.user.id;
  try {
    // Vérifier que l'évènement appartient au prof (sauf si admin)
    const check = await pool.query('SELECT teacher_id FROM events WHERE id = $1', [id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Évènement non trouvé' });
    
    if (check.rows[0].teacher_id !== teacherId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Non autorisé à supprimer cet évènement' });
    }

    await pool.query('DELETE FROM events WHERE id = $1', [id]);
    // Supprimer aussi les notifications liées si besoin (optionnel ici pour simplifier)
    res.json({ message: 'Évènement supprimé avec succès' });
  } catch (err) {
    console.error('DELETE EVENT ERROR', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.updateEvent = async (req, res) => {
  const { id } = req.params;
  const { title, description, type, date, classe } = req.body;
  const teacherId = req.user.id;
  try {
    const check = await pool.query('SELECT teacher_id FROM events WHERE id = $1', [id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Évènement non trouvé' });
    
    if (check.rows[0].teacher_id !== teacherId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Non autorisé à modifier cet évènement' });
    }

    await pool.query(
      'UPDATE events SET title = $1, description = $2, type = $3, date = $4, classe = $5 WHERE id = $6',
      [title, description, type, date, classe, id]
    );
    res.json({ message: 'Évènement mis à jour avec succès' });
  } catch (err) {
    console.error('UPDATE EVENT ERROR', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getEventById = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT e.*, CONCAT(u.first_name, ' ', u.last_name) as teacher_name 
       FROM events e 
       LEFT JOIN users u ON e.teacher_id = u.id 
       WHERE e.id = $1`, 
      [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Évènement non trouvé' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('GET EVENT BY ID ERROR', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.listEvents = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM events ORDER BY when_at ASC LIMIT 200');
    res.json({ events: result.rows });
  } catch (err) {
    console.error('LIST EVENTS ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

// Announcements
exports.createAnnouncement = async (req, res) => {
  const { title, content, author } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'title and content required' });
  try {
    const result = await pool.query(
      'INSERT INTO announcements (title, content, author, created_at) VALUES ($1,$2,$3,NOW()) RETURNING *',
      [title, content, author || null]
    );
    res.status(201).json({ announcement: result.rows[0] });
  } catch (err) {
    console.error('CREATE ANN ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

exports.listAnnouncements = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 200');
    res.json({ announcements: result.rows });
  } catch (err) {
    console.error('LIST ANN ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

// Polls (options stored as JSONB [{opt:string, votes:int}])
exports.createPoll = async (req, res) => {
  const { question, options } = req.body; // options: array of strings
  if (!question || !Array.isArray(options) || options.length < 2) return res.status(400).json({ error: 'question and at least 2 options required' });
  try {
    const opts = options.map(o => ({ opt: o, votes: 0 }));
    const result = await pool.query('INSERT INTO polls (question, options, total_votes, created_at) VALUES ($1,$2,$3,NOW()) RETURNING *', [question, JSON.stringify(opts), 0]);
    res.status(201).json({ poll: result.rows[0] });
  } catch (err) {
    console.error('CREATE POLL ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

exports.listPolls = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM polls ORDER BY created_at DESC LIMIT 200');
    res.json({ polls: result.rows });
  } catch (err) {
    console.error('LIST POLL ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};

exports.votePoll = async (req, res) => {
  const { id } = req.params;
  const { optionIndex } = req.body;
  if (typeof optionIndex !== 'number') return res.status(400).json({ error: 'optionIndex required' });
  try {
    // Fetch poll
    const r = await pool.query('SELECT * FROM polls WHERE id=$1', [id]);
    const poll = r.rows[0];
    if (!poll) return res.status(404).json({ error: 'Poll not found' });
    const opts = poll.options; // parsed by pg as object
    if (!Array.isArray(opts) || !opts[optionIndex]) return res.status(400).json({ error: 'Invalid option' });
    opts[optionIndex].votes = (opts[optionIndex].votes || 0) + 1;
    const total = (poll.total_votes || 0) + 1;
    const upd = await pool.query('UPDATE polls SET options=$1, total_votes=$2 WHERE id=$3 RETURNING *', [JSON.stringify(opts), total, id]);
    res.json({ poll: upd.rows[0] });
  } catch (err) {
    console.error('VOTE POLL ERROR', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
};
