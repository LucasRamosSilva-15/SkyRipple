const mockSingle = jest.fn().mockResolvedValue({ data: null, error: null });
const mockEq = jest.fn().mockReturnValue({ single: mockSingle });
const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
const mockUpdate = jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ error: null }) });
const mockDelete = jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ error: null }) });
const mockFrom = jest.fn().mockReturnValue({
  select: mockSelect,
  update: mockUpdate,
  delete: mockDelete
});

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom
  }))
}));

const request = require('supertest');
const ioClient = require('socket.io-client');
const { app, server } = require('../server');
const { sequelize, User, Room, Message } = require('../src/models');
const { tokenFor } = require('./helpers');
const { generateAdminToken, resetAdminFailedLogin, clearRevocations } = require('../src/utils/security');

describe('Segurança Admin — /api/stats, Logout/Revogação, Brute-Force e Socket Auth', () => {
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let port;
  const originalAdminSecret = process.env.ADMIN_SECRET_KEY;

  beforeAll(async () => {
    process.env.ADMIN_SECRET_KEY = 'super-secret-admin-key-test';
    await new Promise((resolve) => {
      server.listen(0, () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    process.env.ADMIN_SECRET_KEY = originalAdminSecret;
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  });

  beforeEach(async () => {
    await sequelize.sync({ force: true });
    resetAdminFailedLogin();
    clearRevocations();

    userA = await User.create({
      email: 'author@example.com',
      displayName: 'Autor',
      password: 'hashed-password'
    });

    userB = await User.create({
      email: 'attacker@example.com',
      displayName: 'Invasor',
      password: 'hashed-password'
    });

    tokenA = tokenFor(userA.id);
    tokenB = tokenFor(userB.id);
  });

  it('GET /api/stats bloqueia usuário comum com 403, exige token (401) e libera apenas para admin_token (200)', async () => {
    const noAuth = await request(app).get('/api/stats');
    expect(noAuth.status).toBe(401);

    const commonUserRes = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(commonUserRes.status).toBe(403);

    const adminTok = generateAdminToken();
    const adminRes = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toHaveProperty('pending_reports');
    expect(adminRes.body).toHaveProperty('active_bans');

    await User.create({
      email: 'banned@example.com',
      displayName: 'Banido',
      password: 'hashed-password',
      status: 'banned'
    });

    const publicRes = await request(app)
      .get('/api/stats/public')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.total_users).toBe(2);
    expect(publicRes.body).toHaveProperty('active_rooms');
    expect(typeof publicRes.body.online_users).toBe('number');
    expect(publicRes.body).not.toHaveProperty('pending_reports');
    expect(publicRes.body).not.toHaveProperty('active_bans');
  });

  it('POST /api/admin/logout revoga o admin_token imediatamente (401 em chamadas seguintes)', async () => {
    const loginRes = await request(app)
      .post('/api/admin/auth')
      .send({ password: 'super-secret-admin-key-test' });
    expect(loginRes.status).toBe(200);
    const adminTok = loginRes.body.token;

    const beforeLogout = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/admin/logout')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(afterLogout.status).toBe(401);
  });

  it('bloqueia força bruta global no login admin com 429 após 10 falhas consecutivas', async () => {
    for (let i = 0; i < 9; i++) {
      const failRes = await request(app)
        .post('/api/admin/auth')
        .send({ password: `wrong-${i}` });
      expect(failRes.status).toBe(401);
    }

    const tenthFail = await request(app)
      .post('/api/admin/auth')
      .send({ password: 'wrong-9' });
    expect(tenthFail.status).toBe(429);

    const blockedEvenWithValid = await request(app)
      .post('/api/admin/auth')
      .send({ password: 'super-secret-admin-key-test' });
    expect(blockedEvenWithValid.status).toBe(429);
  });

  it('Socket.IO edit_message e delete_message bloqueiam terceiros e permitem apenas autor ou admin', async () => {
    const room = await Room.create({ name: 'Sala Socket', created_by: userA.id, type: 'public' });
    const msg = await Message.create({
      room_id: room.id,
      user_id: userA.id,
      content: 'Conteúdo original'
    });

    const connectClient = (token) =>
      new Promise((resolve, reject) => {
        const client = ioClient(`http://localhost:${port}`, {
          auth: { token },
          transports: ['websocket']
        });
        client.on('connect', () => resolve(client));
        client.on('connect_error', reject);
      });

    const attackerSocket = await connectClient(tokenB);
    const authorSocket = await connectClient(tokenA);

    const attackerError = await new Promise((resolve) => {
      attackerSocket.once('message_error', resolve);
      attackerSocket.emit('edit_message', {
        room: room.id,
        messageId: msg.id,
        message: 'Hackeado'
      });
    });
    expect(attackerError.error).toMatch(/permissão/i);

    const stillOriginal = await Message.findByPk(msg.id);
    expect(stillOriginal.content).toBe('Conteúdo original');

    const attackerDelError = await new Promise((resolve) => {
      attackerSocket.once('message_error', resolve);
      attackerSocket.emit('delete_message', {
        room: room.id,
        messageId: msg.id
      });
    });
    expect(attackerDelError.error).toMatch(/permissão/i);
    expect(await Message.findByPk(msg.id)).not.toBeNull();

    // Autor consegue editar
    await new Promise((resolve) => {
      authorSocket.once('message_edited', resolve);
      authorSocket.emit('joinRoom', { roomId: room.id });
      setTimeout(() => {
        authorSocket.emit('edit_message', {
          room: room.id,
          messageId: msg.id,
          message: 'Editado pelo autor'
        });
      }, 50);
    });
    const editedMsg = await Message.findByPk(msg.id);
    expect(editedMsg.content).toBe('Editado pelo autor');

    // Admin consegue excluir
    const adminSocket = await connectClient(generateAdminToken());
    await new Promise((resolve) => {
      authorSocket.once('message_deleted', resolve);
      adminSocket.emit('delete_message', {
        room: room.id,
        messageId: msg.id
      });
    });
    expect(await Message.findByPk(msg.id)).toBeNull();

    attackerSocket.disconnect();
    authorSocket.disconnect();
    adminSocket.disconnect();
  });
});
