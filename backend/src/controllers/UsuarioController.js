const UserService = require('../services/UserService');
const { revokeSingleToken, revokeUserTokens } = require('../utils/security');
const { handleError, toPublicUser } = require('./errorHandler');

class UsuarioController {
  async register(req, res) {
    try {
      const { name, displayName, email, password } = req.body;
      const user = await UserService.register({
        email,
        password,
        displayName: displayName || name
      });

      const { token } = await UserService.login(email, password);
      return res.status(201).json({ user: toPublicUser(user), token });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async login(req, res) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
      }
      const { user, token } = await UserService.login(email, password);
      return res.status(200).json({ user: toPublicUser(user), token });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async me(req, res) {
    try {
      const user = await UserService.getUserById(req.userId);
      return res.status(200).json(toPublicUser(user));
    } catch (error) {
      return handleError(res, error);
    }
  }

  async deleteProfile(req, res) {
    try {
      await UserService.deleteUser(req.userId);
      return res.status(200).json({ message: 'Perfil excluído com sucesso.' });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async list(req, res) {
    try {
      const users = await UserService.getAllUsers();
      return res.status(200).json(users.map(toPublicUser));
    } catch (error) {
      return handleError(res, error);
    }
  }

  async updateStatus(req, res) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const user = await UserService.updateStatus(id, status);
      return res.status(200).json(user);
    } catch (error) {
      return handleError(res, error);
    }
  }

  async oauthSync(req, res) {
    try {
      const { email, name, avatar_url } = req.body;
      const { user, token } = await UserService.syncOAuthUser({ email, name, avatar_url });
      return res.status(200).json({ user: toPublicUser(user), token });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async oauthCode(req, res) {
    try {
      const { state, supabaseAccessToken, supabaseRefreshToken } = req.body || {};
      const result = await UserService.createOAuthCode(req.userId, {
        state,
        supabaseAccessToken,
        supabaseRefreshToken
      });
      return res.status(201).json(result);
    } catch (error) {
      return handleError(res, error);
    }
  }

  async oauthExchange(req, res) {
    try {
      const { code } = req.body || {};
      const result = await UserService.exchangeOAuthCode(code);
      return res.status(200).json({
        user: toPublicUser(result.user),
        token: result.token,
        state: result.state,
        supabaseAccessToken: result.supabaseAccessToken,
        supabaseRefreshToken: result.supabaseRefreshToken
      });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async logout(req, res) {
    try {
      if (req.userJti) {
        revokeSingleToken(req.userJti, req.userExp ? req.userExp * 1000 : null);
      } else if (req.userId) {
        revokeUserTokens(req.userId);
      }
      return res.status(200).json({ success: true, message: 'Sessão encerrada com sucesso.' });
    } catch (error) {
      return handleError(res, error);
    }
  }

  async setPassword(req, res) {
    try {
      const { password, currentPassword } = req.body || {};
      const user = await UserService.setPassword(req.userId, password, currentPassword);
      return res.status(200).json({
        message: 'Senha definida com sucesso.',
        user: toPublicUser(user)
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
}

module.exports = new UsuarioController();
