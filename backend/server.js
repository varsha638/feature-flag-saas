// Multi-Tenant Feature Flag Management System Backend
// Tech: Node.js + Express + SQLite + JWT custom auth

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';

const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || 'superadmin@example.com';
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'super123';

app.use(cors());
app.use(express.json());

// Serve three separate frontend applications
app.use('/super-admin', express.static(path.join(__dirname, '../frontend/super-admin')));
app.use('/admin', express.static(path.join(__dirname, '../frontend/admin')));
app.use('/user', express.static(path.join(__dirname, '../frontend/user')));

let db;

async function initDatabase() {
  db = await open({
    filename: path.join(__dirname, 'feature_flags.sqlite'),
    driver: sqlite3.Database
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN', 'ORG_ADMIN', 'END_USER')),
      organization_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organization_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      feature_key TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(organization_id, feature_key),
      FOREIGN KEY (organization_id) REFERENCES organizations(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
  `);
}

function createToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '2h' });
}

function authenticate(requiredRole = null) {
  return function (req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authorization token missing' });
    }

    const token = authHeader.split(' ')[1];

    try {
      const decoded = jwt.verify(token, JWT_SECRET);

      if (requiredRole && decoded.role !== requiredRole) {
        return res.status(403).json({ message: 'Access denied for this role' });
      }

      req.user = decoded;
      next();
    } catch (error) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
  };
}

function normalizeSlug(slug) {
  return String(slug || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function normalizeFeatureKey(featureKey) {
  return String(featureKey || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Feature flag backend running' });
});

// -------------------- SUPER ADMIN APIs --------------------

app.post('/api/super-admin/login', (req, res) => {
  const { email, password } = req.body;

  if (email === SUPER_ADMIN_EMAIL && password === SUPER_ADMIN_PASSWORD) {
    const token = createToken({ role: 'SUPER_ADMIN', email });
    return res.json({ token, role: 'SUPER_ADMIN' });
  }

  return res.status(401).json({ message: 'Invalid super admin credentials' });
});

app.post('/api/super-admin/organizations', authenticate('SUPER_ADMIN'), async (req, res) => {
  try {
    const { name, slug } = req.body;

    if (!name || !slug) {
      return res.status(400).json({ message: 'Organization name and slug are required' });
    }

    const cleanSlug = normalizeSlug(slug);

    if (!cleanSlug) {
      return res.status(400).json({ message: 'Invalid organization slug' });
    }

    await db.run('INSERT INTO organizations (name, slug) VALUES (?, ?)', [name.trim(), cleanSlug]);

    return res.status(201).json({ message: 'Organization created successfully', slug: cleanSlug });
  } catch (error) {
    if (error.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Organization slug already exists' });
    }
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.get('/api/super-admin/organizations', authenticate('SUPER_ADMIN'), async (req, res) => {
  const organizations = await db.all(`
    SELECT o.id, o.name, o.slug, o.created_at,
           COUNT(DISTINCT u.id) AS user_count,
           COUNT(DISTINCT f.id) AS flag_count
    FROM organizations o
    LEFT JOIN users u ON u.organization_id = o.id
    LEFT JOIN feature_flags f ON f.organization_id = o.id
    GROUP BY o.id
    ORDER BY o.id DESC
  `);

  res.json({ organizations });
});

// -------------------- ORGANIZATION ADMIN APIs --------------------

app.post('/api/admin/signup', async (req, res) => {
  try {
    const { name, email, password, organizationSlug } = req.body;

    if (!name || !email || !password || !organizationSlug) {
      return res.status(400).json({ message: 'Name, email, password, and organization slug are required' });
    }

    const organization = await db.get('SELECT * FROM organizations WHERE slug = ?', [normalizeSlug(organizationSlug)]);

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found. Ask Super Admin to create it first.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await db.run(
      'INSERT INTO users (name, email, password_hash, role, organization_id) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), email.trim().toLowerCase(), passwordHash, 'ORG_ADMIN', organization.id]
    );

    res.status(201).json({ message: 'Organization admin account created successfully' });
  } catch (error) {
    if (error.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.post('/api/admin/login', async (req, res) => {
  const { email, password } = req.body;

  const user = await db.get(
    `SELECT u.*, o.slug AS organization_slug, o.name AS organization_name
     FROM users u
     JOIN organizations o ON o.id = u.organization_id
     WHERE u.email = ? AND u.role = 'ORG_ADMIN'`,
    [String(email || '').trim().toLowerCase()]
  );

  if (!user) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);

  if (!isPasswordValid) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const token = createToken({
    id: user.id,
    role: user.role,
    organizationId: user.organization_id,
    email: user.email
  });

  res.json({
    token,
    role: user.role,
    organization: {
      id: user.organization_id,
      name: user.organization_name,
      slug: user.organization_slug
    }
  });
});

app.get('/api/admin/feature-flags', authenticate('ORG_ADMIN'), async (req, res) => {
  const flags = await db.all(
    'SELECT id, feature_key, is_enabled, created_at, updated_at FROM feature_flags WHERE organization_id = ? ORDER BY id DESC',
    [req.user.organizationId]
  );

  res.json({ flags });
});

app.post('/api/admin/feature-flags', authenticate('ORG_ADMIN'), async (req, res) => {
  try {
    const { featureKey, isEnabled } = req.body;
    const cleanKey = normalizeFeatureKey(featureKey);

    if (!cleanKey) {
      return res.status(400).json({ message: 'Valid feature key is required' });
    }

    await db.run(
      'INSERT INTO feature_flags (organization_id, feature_key, is_enabled, created_by) VALUES (?, ?, ?, ?)',
      [req.user.organizationId, cleanKey, isEnabled ? 1 : 0, req.user.id]
    );

    res.status(201).json({ message: 'Feature flag created successfully', featureKey: cleanKey });
  } catch (error) {
    if (error.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Feature key already exists for this organization' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.put('/api/admin/feature-flags/:id', authenticate('ORG_ADMIN'), async (req, res) => {
  const { id } = req.params;
  const { featureKey, isEnabled } = req.body;
  const cleanKey = normalizeFeatureKey(featureKey);

  const result = await db.run(
    `UPDATE feature_flags
     SET feature_key = ?, is_enabled = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND organization_id = ?`,
    [cleanKey, isEnabled ? 1 : 0, id, req.user.organizationId]
  );

  if (result.changes === 0) {
    return res.status(404).json({ message: 'Feature flag not found for your organization' });
  }

  res.json({ message: 'Feature flag updated successfully' });
});

app.delete('/api/admin/feature-flags/:id', authenticate('ORG_ADMIN'), async (req, res) => {
  const { id } = req.params;

  const result = await db.run(
    'DELETE FROM feature_flags WHERE id = ? AND organization_id = ?',
    [id, req.user.organizationId]
  );

  if (result.changes === 0) {
    return res.status(404).json({ message: 'Feature flag not found for your organization' });
  }

  res.json({ message: 'Feature flag deleted successfully' });
});

// -------------------- END USER APIs --------------------

app.post('/api/user/register', async (req, res) => {
  try {
    const { name, email, organizationSlug } = req.body;

    if (!name || !email || !organizationSlug) {
      return res.status(400).json({ message: 'Name, email, and organization slug are required' });
    }

    const organization = await db.get('SELECT * FROM organizations WHERE slug = ?', [normalizeSlug(organizationSlug)]);

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const existingUser = await db.get('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);

    if (existingUser) {
      if (existingUser.organization_id !== organization.id || existingUser.role !== 'END_USER') {
        return res.status(409).json({ message: 'Email already used by another account type or organization' });
      }

      return res.json({ message: 'End user already registered', organizationSlug: organization.slug });
    }

    await db.run(
      'INSERT INTO users (name, email, role, organization_id) VALUES (?, ?, ?, ?)',
      [name.trim(), email.trim().toLowerCase(), 'END_USER', organization.id]
    );

    res.status(201).json({ message: 'End user registered successfully', organizationSlug: organization.slug });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.get('/api/user/check-feature', async (req, res) => {
  const organizationSlug = normalizeSlug(req.query.organizationSlug);
  const featureKey = normalizeFeatureKey(req.query.featureKey);

  if (!organizationSlug || !featureKey) {
    return res.status(400).json({ message: 'organizationSlug and featureKey are required' });
  }

  const organization = await db.get('SELECT * FROM organizations WHERE slug = ?', [organizationSlug]);

  if (!organization) {
    return res.status(404).json({ message: 'Organization not found' });
  }

  const flag = await db.get(
    'SELECT * FROM feature_flags WHERE organization_id = ? AND feature_key = ?',
    [organization.id, featureKey]
  );

  if (!flag) {
    return res.json({
      organization: organization.slug,
      featureKey,
      exists: false,
      enabled: false,
      message: 'Feature flag does not exist for this organization'
    });
  }

  res.json({
    organization: organization.slug,
    featureKey,
    exists: true,
    enabled: Boolean(flag.is_enabled),
    message: Boolean(flag.is_enabled) ? 'Feature is ENABLED' : 'Feature is DISABLED'
  });
});

app.get('/', (req, res) => {
  res.send(`
    <h1>Multi-Tenant Feature Flag System</h1>
    <ul>
      <li><a href="/super-admin">Super Admin Frontend</a></li>
      <li><a href="/admin">Organization Admin Frontend</a></li>
      <li><a href="/user">End User Frontend</a></li>
    </ul>
  `);
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`Super Admin: http://localhost:${PORT}/super-admin`);
      console.log(`Admin:       http://localhost:${PORT}/admin`);
      console.log(`User:        http://localhost:${PORT}/user`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize database:', error);
  });
