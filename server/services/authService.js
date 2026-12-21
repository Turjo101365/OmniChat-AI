/**
 * Accounts and sign-in.
 *
 * Every visitor gets a guest account the first time the app opens, so their
 * chats and documents are private from the start without a sign-up form.
 * A guest can later turn that account into a named one with an email and a
 * password, keeping everything they made. Tokens are JWTs signed with
 * JWT_SECRET.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');

const TOKEN_TTL = process.env.JWT_EXPIRES_IN || '30d';
const DEV_SECRET = 'omnichat-dev-secret-change-me';
let generatedSecret = null;

function jwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!generatedSecret) {
      generatedSecret = crypto.randomBytes(48).toString('hex');
      console.warn('[Auth] JWT_SECRET is not set: using a random secret, so everyone is signed out when the server restarts.');
    }
    return generatedSecret;
  }
  return DEV_SECRET;
}

function badRequest(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.is_guest ? null : row.email,
    guest: Boolean(row.is_guest),
    createdAt: row.created_at,
  };
}

function issueToken(row) {
  const user = publicUser(row);
  const token = jwt.sign({ id: user.id, name: user.name, guest: user.guest }, jwtSecret(), { expiresIn: TOKEN_TTL });
  return { token, user };
}

function verifyToken(token) {
  return jwt.verify(token, jwtSecret());
}

let dummyHash = null;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkCredentials({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 255) throw badRequest('Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 8) throw badRequest('Use a password of at least 8 characters.');
  if (password.length > 200) throw badRequest('That password is too long.');
  return cleanEmail;
}

async function findById(id) {
  const rows = await db.query('SELECT id, name, email, is_guest, created_at FROM users WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function findByEmail(email) {
  const rows = await db.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
  return rows[0] || null;
}

async function createGuest() {
  const tag = crypto.randomBytes(6).toString('hex');
  const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
  const result = await db.query('INSERT INTO users (name, email, password_hash, is_guest) VALUES (?, ?, ?, ?)', [
    'Guest',
    `guest-${tag}@guest.omnichat.invalid`,
    passwordHash,
    1,
  ]);
  return issueToken(await findById(result.insertId));
}

/**
 * Creates a named account. When the caller is a guest, the guest account
 * becomes the named one, so its chats and documents stay with it.
 */
async function register({ name, email, password, currentUser }) {
  const cleanEmail = checkCredentials({ email, password });
  const cleanName = String(name || '').trim().slice(0, 80) || cleanEmail.split('@')[0];
  if (await findByEmail(cleanEmail)) throw badRequest('An account with that email already exists. Sign in instead.', 409);
  const passwordHash = await bcrypt.hash(password, 10);

  if (currentUser?.guest) {
    const guest = await findById(currentUser.id);
    if (guest?.is_guest) {
      await db.query('UPDATE users SET name = ?, email = ?, password_hash = ?, is_guest = ? WHERE id = ?', [
        cleanName,
        cleanEmail,
        passwordHash,
        0,
        guest.id,
      ]);
      return issueToken(await findById(guest.id));
    }
  }

  const result = await db.query('INSERT INTO users (name, email, password_hash, is_guest) VALUES (?, ?, ?, ?)', [
    cleanName,
    cleanEmail,
    passwordHash,
    0,
  ]);
  return issueToken(await findById(result.insertId));
}

async function login({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const row = cleanEmail ? await findByEmail(cleanEmail) : null;
  // Compare even when there is no such user, so timing does not reveal which emails exist
  if (!dummyHash) dummyHash = bcrypt.hashSync('not-a-real-password', 10);
  const hash = row?.password_hash || dummyHash;
  const ok = await bcrypt.compare(String(password || ''), hash).catch(() => false);
  if (!row || row.is_guest || !ok) throw badRequest('Wrong email or password.', 401);
  return issueToken(row);
}

module.exports = { createGuest, register, login, verifyToken, findById, publicUser, issueToken, jwtSecret };
