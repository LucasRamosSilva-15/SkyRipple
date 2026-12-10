const crypto = require('crypto');
const UserRepository = require('../repositories/UserRepository');
const {
  hashPassword,
  verifyPassword,
  verifyDummyPassword,
  generateToken,
  validatePasswordPolicy,
  sanitizeEmail,
  isAccountLocked,
  recordFailedLogin,
  resetFailedLogin,
  revokeUserTokens
} = require('../utils/security');
const { logSecurityEvent } = require('../utils/auditLogger');

const OAUTH_CODE_TTL_MS = 60 * 1000;
const oauthOneTimeCodes = new Map();

const purgeExpiredOAuthCodes = () => {
  const now = Date.now();
  for (const [key, entry] of oauthOneTimeCodes.entries()) {
    if (entry.expiresAt <= now) {
      oauthOneTimeCodes.delete(key);
    }
  }
};

const ensureActiveAccount = (user) => {
  const status = String(user?.status || 'active').toLowerCase();
  if (status === 'banned' || status === 'suspended') {
    throw new Error('Conta banida ou suspensa. Sem permissão para acessar.');
  }
};

class UserService {
  async register(userData) {
    const { email, password, displayName } = userData;

    if (!email || !password) {
      throw new Error('E-mail e senha são obrigatórios.');
    }

    const normalizedEmail = sanitizeEmail(email);
    const policy = validatePasswordPolicy(password);
    if (!policy.isValid) {
      throw new Error(policy.message);
    }

    const existingUser = await UserRepository.findByEmail(normalizedEmail);
    if (existingUser && existingUser.password) {
      throw new Error('Já existe um usuário com este e-mail.');
    }

    const hashedPassword = await hashPassword(password);
    const resolvedDisplayName =
      (displayName && displayName.trim()) ||
      existingUser?.displayName ||
      normalizedEmail.split('@')[0];

    const newUser = existingUser
      ? await existingUser.update({
          password: hashedPassword,
          displayName: resolvedDisplayName
        })
      : await UserRepository.create({
          email: normalizedEmail,
          password: hashedPassword,
          displayName: resolvedDisplayName
        });

    logSecurityEvent({
      eventType: 'AUTH_REGISTER_SUCCESS',
      level: 'INFO',
      actor: { id: newUser.id, email: newUser.email },
      action: 'register',
      status: 'SUCCESS'
    });

    return newUser;
  }

  async login(email, password) {
    if (!email || !password) {
      throw new Error('Credenciais inválidas.');
    }

    const normalizedEmail = sanitizeEmail(email);

    const lockStatus = isAccountLocked(normalizedEmail);
    if (lockStatus.isLocked) {
      logSecurityEvent({
        eventType: 'AUTH_ACCOUNT_LOCKED',
        level: 'SECURITY',
        actor: { email: normalizedEmail },
        action: 'login',
        status: 'BLOCKED',
        details: { remainingMinutes: lockStatus.remainingMinutes }
      });
      throw new Error(`Conta temporariamente bloqueada por excesso de tentativas. Tente novamente em ${lockStatus.remainingMinutes} minuto(s).`);
    }

    const user = await UserRepository.findByEmail(normalizedEmail);

    if (!user) {
      await verifyDummyPassword(password);
      recordFailedLogin(normalizedEmail);
      logSecurityEvent({
        eventType: 'AUTH_LOGIN_FAILED',
        level: 'WARN',
        actor: { email: normalizedEmail },
        action: 'login',
        status: 'FAILURE',
        details: { reason: 'User not found' }
      });
      throw new Error('Credenciais inválidas.');
    }

    const { isValid, needsRehash } = await verifyPassword(user.password, password);
    if (!isValid) {
      const failInfo = recordFailedLogin(normalizedEmail);
      logSecurityEvent({
        eventType: 'AUTH_LOGIN_FAILED',
        level: 'WARN',
        actor: { id: user.id, email: user.email },
        action: 'login',
        status: 'FAILURE',
        details: { reason: 'Incorrect password', isLocked: failInfo.isLocked }
      });
      throw new Error('Credenciais inválidas.');
    }

    resetFailedLogin(normalizedEmail);
    ensureActiveAccount(user);

    if (needsRehash) {
      try {
        const upgradedHash = await hashPassword(password);
        await user.update({ password: upgradedHash });
      } catch (err) {
        console.warn('[SECURITY] Falha ao atualizar hash para Argon2id:', err.message);
      }
    }

    const token = generateToken({
      id: user.id,
      email: user.email
    });

    logSecurityEvent({
      eventType: 'AUTH_LOGIN_SUCCESS',
      level: 'INFO',
      actor: { id: user.id, email: user.email },
      action: 'login',
      status: 'SUCCESS'
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        hasPassword: Boolean(user.password)
      },
      token
    };
  }

  async getAllUsers() {
    return await UserRepository.findAll();
  }

  async getUserById(id) {
    const user = await UserRepository.findById(id);
    if (!user) throw new Error('Usuário não encontrado.');
    return user;
  }

  async updateStatus(id, status) {
    const user = await UserRepository.findById(id);
    if (!user) throw new Error('Usuário não encontrado.');
    const updated = await user.update({ status });

    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'banned' || normalized === 'suspended' || normalized === 'banido' || normalized === 'suspenso') {
      revokeUserTokens(id);
      if (global.io) {
        global.io.in(`user_${id}`).disconnectSockets(true);
      }
      logSecurityEvent({
        eventType: 'USER_STATUS_REVOKED',
        level: 'SECURITY',
        actor: { id: user.id, email: user.email },
        action: 'update_status',
        status: 'REVOKED',
        details: { newStatus: status }
      });
    }

    return updated;
  }

  async deleteUser(id) {
    const user = await UserRepository.findById(id);
    if (!user) throw new Error('Usuário não encontrado.');

    revokeUserTokens(id);
    logSecurityEvent({
      eventType: 'DATA_DELETION',
      level: 'WARN',
      actor: { id: user.id, email: user.email },
      action: 'delete_profile',
      status: 'SUCCESS'
    });

    await UserRepository.delete(id);
    return true;
  }
  async syncOAuthUser({ email, name, avatar_url }) {
    if (!email) {
      throw new Error('E-mail é obrigatório para autenticação OAuth.');
    }

    const normalizedEmail = sanitizeEmail(email);
    let user = await UserRepository.findByEmail(normalizedEmail);

    const displayName = (name && name.trim()) || normalizedEmail.split('@')[0];

    if (!user) {
      user = await UserRepository.create({
        email: normalizedEmail,
        displayName,
        profilePhoto: avatar_url || null,
        password: null,
        role: 'user',
        status: 'active'
      });

      logSecurityEvent({
        eventType: 'AUTH_OAUTH_REGISTER_SUCCESS',
        level: 'INFO',
        actor: { id: user.id, email: user.email },
        action: 'oauth_register',
        status: 'SUCCESS'
      });
    } else {
      const updates = {};
      if (!user.displayName && displayName) {
        updates.displayName = displayName;
      }
      if (!user.profilePhoto && avatar_url) {
        updates.profilePhoto = avatar_url;
      }
      if (Object.keys(updates).length > 0) {
        await user.update(updates);
      }

      logSecurityEvent({
        eventType: 'AUTH_OAUTH_LOGIN_SUCCESS',
        level: 'INFO',
        actor: { id: user.id, email: user.email },
        action: 'oauth_login',
        status: 'SUCCESS'
      });
    }

    ensureActiveAccount(user);

    const token = generateToken({
      id: user.id,
      email: user.email
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        profilePhoto: user.profilePhoto,
        role: user.role,
        hasPassword: Boolean(user.password)
      },
      token
    };
  }

  async setPassword(userId, newPassword, currentPassword = null) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }

    const policy = validatePasswordPolicy(newPassword);
    if (!policy.isValid) {
      throw new Error(policy.message);
    }

    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }

    if (user.password) {
      if (!currentPassword) {
        throw new Error('Senha atual é obrigatória para alterar a senha existente.');
      }
      const { isValid } = await verifyPassword(user.password, currentPassword);
      if (!isValid) {
        throw new Error('Credenciais inválidas.');
      }
    }

    const hashedPassword = await hashPassword(newPassword);
    const updatedUser = await user.update({ password: hashedPassword });

    logSecurityEvent({
      eventType: 'AUTH_SET_PASSWORD_SUCCESS',
      level: 'INFO',
      actor: { id: user.id, email: user.email },
      action: 'set_password',
      status: 'SUCCESS'
    });

    return updatedUser;
  }

  async createOAuthCode(userId, { state = null, supabaseAccessToken = null, supabaseRefreshToken = null } = {}) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }

    purgeExpiredOAuthCodes();
    const code = crypto.randomBytes(32).toString('hex');
    oauthOneTimeCodes.set(code, {
      userId: user.id,
      state: state ? String(state) : null,
      supabaseAccessToken: supabaseAccessToken || null,
      supabaseRefreshToken: supabaseRefreshToken || null,
      expiresAt: Date.now() + OAUTH_CODE_TTL_MS
    });

    return { code, expiresInSeconds: Math.floor(OAUTH_CODE_TTL_MS / 1000) };
  }

  async exchangeOAuthCode(code) {
    if (!code || typeof code !== 'string') {
      throw new Error('Código OAuth obrigatório.');
    }

    purgeExpiredOAuthCodes();
    const entry = oauthOneTimeCodes.get(code);
    if (!entry) {
      throw new Error('Código OAuth inválido ou expirado.');
    }
    oauthOneTimeCodes.delete(code);

    if (entry.expiresAt <= Date.now()) {
      throw new Error('Código OAuth inválido ou expirado.');
    }

    const user = await UserRepository.findById(entry.userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }
    ensureActiveAccount(user);

    const token = generateToken({
      id: user.id,
      email: user.email
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        profilePhoto: user.profilePhoto,
        role: user.role,
        hasPassword: Boolean(user.password)
      },
      token,
      state: entry.state,
      supabaseAccessToken: entry.supabaseAccessToken,
      supabaseRefreshToken: entry.supabaseRefreshToken
    };
  }
}

module.exports = new UserService();
