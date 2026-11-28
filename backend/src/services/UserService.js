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
    return await user.update({ status });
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
}

module.exports = new UserService();
