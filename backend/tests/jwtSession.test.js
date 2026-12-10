const request = require('supertest');
const ioClient = require('socket.io-client');
const { app, server } = require('../server');
const { sequelize, User } = require('../src/models');
const UserService = require('../src/services/UserService');
const {
  generateToken,
  revokeSingleToken,
  isTokenRevoked,
  clearRevocations,
  purgeExpiredRevocations,
  validateStartupSecrets
} = require('../src/utils/security');

describe('JWT & Gestão de Sessão — Revogação, Banimento, Socket Guard e Startup', () => {
  let user;
  let userToken;
  let port;

  beforeAll(async () => {
    await new Promise((resolve) => {
      server.listen(0, () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  });

  beforeEach(async () => {
    await sequelize.sync({ force: true });
    clearRevocations();

    user = await User.create({
      email: 'jwtuser@example.com',
      displayName: 'JWT User',
      password: 'hashed-password',
      status: 'active'
    });

    userToken = generateToken({ id: user.id, email: user.email });
  });

  it('POST /api/auth/logout revoga o jti imediatamente e bloqueia chamadas REST seguintes com 401', async () => {
    const beforeLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${userToken}`);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.success).toBe(true);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterLogout.status).toBe(401);
  });

  it('updateStatus(userId, "banned") revoga JWT ativo (401 no REST) e desconecta sockets ativos', async () => {
    const client = ioClient(`http://localhost:${port}`, {
      auth: { token: userToken },
      transports: ['websocket']
    });

    await new Promise((resolve, reject) => {
      client.on('connect', resolve);
      client.on('connect_error', reject);
    });

    const disconnectedPromise = new Promise((resolve) => {
      client.on('disconnect', resolve);
    });

    await UserService.updateStatus(user.id, 'banned');

    await disconnectedPromise;
    expect(client.connected).toBe(false);

    const restAfterBan = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(restAfterBan.status).toBe(401);

    client.close();
  });

  it('socket conectado é bloqueado com auth_error e desconectado se o token for revogado ou expirar durante a sessão', async () => {
    const shortToken = generateToken({ id: user.id, email: user.email }, { expiresIn: '2s' });

    const client = ioClient(`http://localhost:${port}`, {
      auth: { token: shortToken },
      transports: ['websocket']
    });

    await new Promise((resolve, reject) => {
      client.on('connect', resolve);
      client.on('connect_error', reject);
    });

    // Revogar via logout REST enquanto o socket já está conectado
    await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${shortToken}`);

    const authErrPromise = new Promise((resolve) => {
      client.once('auth_error', resolve);
    });
    const disconnectPromise = new Promise((resolve) => {
      client.once('disconnect', resolve);
    });

    client.emit('get_online_users');

    const errPayload = await authErrPromise;
    expect(errPayload.error).toMatch(/expirada ou revogada/i);
    await disconnectPromise;
    expect(client.connected).toBe(false);

    client.close();
  });

  it('purgeExpiredRevocations remove jti já expirados sem afetar jti válidos', () => {
    revokeSingleToken('expired-jti', Date.now() - 1000);
    revokeSingleToken('active-jti', Date.now() + 60000);

    purgeExpiredRevocations();

    expect(isTokenRevoked({ id: 'u1', jti: 'expired-jti' })).toBe(false);
    expect(isTokenRevoked({ id: 'u1', jti: 'active-jti' })).toBe(true);
  });

  it('validateStartupSecrets exige JWT_SECRET >= 32 caracteres em NODE_ENV=production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;

    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'short-secret';
      expect(() => validateStartupSecrets()).toThrow(/32 caracteres/i);

      process.env.JWT_SECRET = 'a'.repeat(32);
      expect(() => validateStartupSecrets()).not.toThrow();
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.JWT_SECRET = prevSecret;
    }
  });
});
