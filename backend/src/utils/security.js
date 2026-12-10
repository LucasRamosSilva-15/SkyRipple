const crypto = require('crypto');
const argon2 = require('argon2');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_DEFAULT_EXPIRY = '7d';
const ADMIN_TOKEN_EXPIRY = '8h';
const JWT_ISSUER = 'webchat:skyripple';
const JWT_AUDIENCE = 'webchat:client';
const JWT_ALGORITHM = 'HS256';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('[CRITICAL_SECURITY] JWT_SECRET não configurado no ambiente de produção.');
    }
    return 'fallback_secret';
  }
  return secret;
};

const DUMMY_ARGON2_HASH = '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQxMjM0NTY3OA$9NN7P6MNgziJaIP/Hu2wSWLHaR67YsCkQXubuitkbE8';

const revokedUsers = new Map();
const revokedTokens = new Map();
const REVOCATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const purgeExpiredRevocations = () => {
  const now = Date.now();
  for (const [jti, expMs] of revokedTokens.entries()) {
    if (!expMs || expMs <= now) {
      revokedTokens.delete(jti);
    }
  }
  for (const [userId, revokedAtMs] of revokedUsers.entries()) {
    if (now - revokedAtMs > REVOCATION_TTL_MS) {
      revokedUsers.delete(userId);
    }
  }
};

const revocationCleanupTimer = setInterval(purgeExpiredRevocations, 15 * 60 * 1000);
if (typeof revocationCleanupTimer.unref === 'function') {
  revocationCleanupTimer.unref();
}

const revokeUserTokens = (userId) => {
  if (!userId) return;
  revokedUsers.set(String(userId), Date.now());
};

const revokeSingleToken = (jti, expMs = null) => {
  if (jti) {
    const expiry = typeof expMs === 'number' && Number.isFinite(expMs)
      ? expMs
      : Date.now() + REVOCATION_TTL_MS;
    revokedTokens.set(String(jti), expiry);
  }
};

const isTokenRevoked = (decodedToken) => {
  if (!decodedToken) return true;
  const userId = String(decodedToken.id || decodedToken.sub);
  const userRevokedAt = revokedUsers.get(userId);
  if (userRevokedAt) {
    const tokenIssuedAt = decodedToken.iat ? decodedToken.iat * 1000 : 0;
    if (tokenIssuedAt <= userRevokedAt) {
      return true;
    }
  }
  if (decodedToken.jti) {
    const expMs = revokedTokens.get(String(decodedToken.jti));
    if (expMs !== undefined) {
      if (expMs <= Date.now()) {
        revokedTokens.delete(String(decodedToken.jti));
      } else {
        return true;
      }
    }
  }
  return false;
};

const clearRevocations = () => {
  revokedUsers.clear();
  revokedTokens.clear();
};

const failedLoginAttempts = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

const isAccountLocked = (email) => {
  const key = sanitizeEmail(email);
  if (!key) return { isLocked: false, remainingMinutes: 0 };
  const record = failedLoginAttempts.get(key);
  if (!record) return { isLocked: false, remainingMinutes: 0 };

  const now = Date.now();
  if (record.lockedUntil && record.lockedUntil > now) {
    const remainingMinutes = Math.ceil((record.lockedUntil - now) / 60000);
    return { isLocked: true, remainingMinutes };
  }

  if (record.lockedUntil && record.lockedUntil <= now) {
    failedLoginAttempts.delete(key);
    return { isLocked: false, remainingMinutes: 0 };
  }

  return { isLocked: false, remainingMinutes: 0 };
};

const recordFailedLogin = (email) => {
  const key = sanitizeEmail(email);
  if (!key) return { isLocked: false, remainingMinutes: 0 };

  const now = Date.now();
  const record = failedLoginAttempts.get(key) || { count: 0, lockedUntil: null, lastAttempt: now };

  if (now - record.lastAttempt > LOCKOUT_WINDOW_MS) {
    record.count = 0;
  }

  record.count += 1;
  record.lastAttempt = now;

  if (record.count >= MAX_FAILED_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_WINDOW_MS;
    failedLoginAttempts.set(key, record);
    const remainingMinutes = Math.ceil(LOCKOUT_WINDOW_MS / 60000);
    return { isLocked: true, remainingMinutes };
  }

  failedLoginAttempts.set(key, record);
  return { isLocked: false, remainingMinutes: 0 };
};

const resetFailedLogin = (email) => {
  const key = sanitizeEmail(email);
  if (key) {
    failedLoginAttempts.delete(key);
  }
};

const clearAccountLockouts = () => {
  failedLoginAttempts.clear();
};

const MAX_ADMIN_FAILED_ATTEMPTS = 10;
const ADMIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
let adminFailedState = { count: 0, lockedUntil: null, lastAttempt: 0 };

const isAdminLocked = () => {
  const now = Date.now();
  if (adminFailedState.lockedUntil && adminFailedState.lockedUntil > now) {
    const remainingMinutes = Math.ceil((adminFailedState.lockedUntil - now) / 60000);
    return { isLocked: true, remainingMinutes };
  }
  if (adminFailedState.lockedUntil && adminFailedState.lockedUntil <= now) {
    adminFailedState = { count: 0, lockedUntil: null, lastAttempt: 0 };
  }
  return { isLocked: false, remainingMinutes: 0 };
};

const recordAdminFailedLogin = () => {
  const now = Date.now();
  if (now - adminFailedState.lastAttempt > ADMIN_LOCKOUT_WINDOW_MS) {
    adminFailedState.count = 0;
  }
  adminFailedState.count += 1;
  adminFailedState.lastAttempt = now;

  if (adminFailedState.count >= MAX_ADMIN_FAILED_ATTEMPTS) {
    adminFailedState.lockedUntil = now + ADMIN_LOCKOUT_WINDOW_MS;
    return { isLocked: true, remainingMinutes: Math.ceil(ADMIN_LOCKOUT_WINDOW_MS / 60000) };
  }
  return { isLocked: false, remainingMinutes: 0 };
};

const resetAdminFailedLogin = () => {
  adminFailedState = { count: 0, lockedUntil: null, lastAttempt: 0 };
};

const hashPassword = async (plainPassword) => {
  return await argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4
  });
};

const verifyPassword = async (storedHash, plainPassword) => {
  if (!storedHash || typeof storedHash !== 'string' || !plainPassword) {
    await verifyDummyPassword(plainPassword);
    return { isValid: false, needsRehash: false };
  }

  if (storedHash.startsWith('$argon2')) {
    try {
      const isValid = await argon2.verify(storedHash, plainPassword);
      return { isValid, needsRehash: false };
    } catch {
      return { isValid: false, needsRehash: false };
    }
  }

  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    try {
      const isValid = await bcrypt.compare(plainPassword, storedHash);
      return { isValid, needsRehash: isValid };
    } catch {
      return { isValid: false, needsRehash: false };
    }
  }

  return { isValid: false, needsRehash: false };
};

const verifyDummyPassword = async (plainPassword) => {
  try {
    await argon2.verify(DUMMY_ARGON2_HASH, plainPassword || 'dummy_password');
  } catch {
  }
};

const safeTimingCompare = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

const generateToken = (payload, options = {}) => {
  const secret = getJwtSecret();
  const jti = payload?.jti || crypto.randomUUID();
  return jwt.sign({ ...payload, jti }, secret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: options.expiresIn || JWT_DEFAULT_EXPIRY,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    ...options
  });
};

const validateStartupSecrets = () => {
  if (process.env.NODE_ENV === 'production') {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret || jwtSecret.length < 32) {
      throw new Error('[CRITICAL_SECURITY] JWT_SECRET deve estar definido com pelo menos 32 caracteres em produção.');
    }
    if (!process.env.ADMIN_SECRET_KEY) {
      console.warn('[SECURITY_WARNING] ADMIN_SECRET_KEY não configurado no ambiente de produção.');
    }
  }
};

const verifyToken = (token, options = {}) => {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    ...options
  });

  if (isTokenRevoked(decoded)) {
    throw new Error('Token revogado ou sessão encerrada.');
  }

  return decoded;
};

const generateAdminToken = (payload = {}, options = {}) => {
  const jti = payload.jti || crypto.randomUUID();
  return generateToken(
    { id: 'admin-system', role: 'admin', jti, ...payload },
    { expiresIn: ADMIN_TOKEN_EXPIRY, ...options }
  );
};

const validatePasswordPolicy = (password) => {
  if (!password || typeof password !== 'string') {
    return { isValid: false, message: 'Senha é obrigatória.' };
  }
  if (password.length < 6) {
    return { isValid: false, message: 'A senha deve conter no mínimo 6 caracteres.' };
  }
  if (password.length > 128) {
    return { isValid: false, message: 'A senha não pode exceder 128 caracteres.' };
  }
  return { isValid: true };
};

const sanitizeEmail = (email) => {
  if (!email || typeof email !== 'string') return '';
  return email.trim().toLowerCase();
};

const sanitizeText = (input) => {
  if (typeof input !== 'string') return input;
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/javascript:[^"']*/gi, '')
    .replace(/on\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '')
    .trim();
};

const isAllowedOrigin = (origin, frontendUrl) => {
  if (!origin) return true;
  const allowed = [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
    'https://web-chat-project-web2.vercel.app',
    frontendUrl,
    process.env.FRONTEND_URL,
    process.env.CLIENT_URL
  ].filter(Boolean);

  if (allowed.includes(origin)) return true;
  if (/\.vercel\.app$/.test(origin)) return true;

  const localhostRegex = /^https?:\/\/(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$/;
  return localhostRegex.test(origin);
};

module.exports = {
  hashPassword,
  verifyPassword,
  verifyDummyPassword,
  safeTimingCompare,
  generateToken,
  verifyToken,
  generateAdminToken,
  validatePasswordPolicy,
  sanitizeEmail,
  sanitizeText,
  isAllowedOrigin,
  revokeUserTokens,
  revokeSingleToken,
  isTokenRevoked,
  clearRevocations,
  purgeExpiredRevocations,
  validateStartupSecrets,
  isAccountLocked,
  recordFailedLogin,
  resetFailedLogin,
  clearAccountLockouts,
  isAdminLocked,
  recordAdminFailedLogin,
  resetAdminFailedLogin,
  getJwtSecret
};
