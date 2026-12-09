const request = require('supertest');
const { app } = require('../server');
const { sequelize, User, Notification } = require('../src/models');
const { tokenFor } = require('./helpers');

describe('Notificações REST — Isolamento de Posse (IDOR) e Paginação', () => {
  let userA;
  let userB;
  let tokenA;
  let tokenB;

  beforeEach(async () => {
    await sequelize.sync({ force: true });

    userA = await User.create({
      email: 'usera@example.com',
      displayName: 'User A',
      password: 'hashed-password'
    });

    userB = await User.create({
      email: 'userb@example.com',
      displayName: 'User B',
      password: 'hashed-password'
    });

    tokenA = tokenFor(userA.id);
    tokenB = tokenFor(userB.id);
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('GET /api/notifications lista apenas notificações do usuário autenticado (sem vazar de terceiros ou user_id null)', async () => {
    const notifA = await Notification.create({
      user_id: userA.id,
      type: 'message',
      title: 'Privada A',
      content: 'Conteúdo secreto A',
      read: false
    });

    const notifNull = await Notification.create({
      user_id: null,
      type: 'system',
      title: 'Aviso Global Legado',
      content: 'Registro sem dono',
      read: false
    });

    await Notification.create({
      user_id: userB.id,
      type: 'message',
      title: 'Privada B',
      content: 'Conteúdo B',
      read: false
    });

    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('Privada B');
    expect(res.body.some(n => n.id === notifA.id || n.id === notifNull.id)).toBe(false);
  });

  it('GET /api/notifications suporta paginação com limit e offset sem recriar seed', async () => {
    await Notification.create({
      user_id: userA.id,
      type: 'info',
      title: 'Notif 1',
      created_at: new Date('2026-01-01T10:00:00Z')
    });
    await Notification.create({
      user_id: userA.id,
      type: 'info',
      title: 'Notif 2',
      created_at: new Date('2026-01-01T11:00:00Z')
    });
    await Notification.create({
      user_id: userA.id,
      type: 'info',
      title: 'Notif 3',
      created_at: new Date('2026-01-01T12:00:00Z')
    });

    const page1 = await request(app)
      .get('/api/notifications?limit=2&offset=0')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(page1.status).toBe(200);
    expect(page1.body.map(n => n.title)).toEqual(['Notif 3', 'Notif 2']);

    const page2 = await request(app)
      .get('/api/notifications?limit=2&offset=2')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(page2.status).toBe(200);
    expect(page2.body.map(n => n.title)).toEqual(['Notif 1']);

    const pageEmpty = await request(app)
      .get('/api/notifications?limit=2&offset=10')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(pageEmpty.status).toBe(200);
    expect(pageEmpty.body).toEqual([]);
  });

  it('bloqueia IDOR em PATCH /:id/read e DELETE /:id para notificações de outro usuário ou user_id null', async () => {
    const notifA = await Notification.create({
      user_id: userA.id,
      type: 'message',
      title: 'Notif de A',
      read: false
    });

    const notifNull = await Notification.create({
      user_id: null,
      type: 'system',
      title: 'Notif Null',
      read: false
    });

    const readARes = await request(app)
      .patch(`/api/notifications/${notifA.id}/read`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(readARes.status).toBe(404);

    const readNullRes = await request(app)
      .patch(`/api/notifications/${notifNull.id}/read`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(readNullRes.status).toBe(404);

    const deleteARes = await request(app)
      .delete(`/api/notifications/${notifA.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(deleteARes.status).toBe(404);

    const deleteNullRes = await request(app)
      .delete(`/api/notifications/${notifNull.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(deleteNullRes.status).toBe(404);

    const persistedA = await Notification.findByPk(notifA.id);
    const persistedNull = await Notification.findByPk(notifNull.id);
    expect(persistedA).not.toBeNull();
    expect(persistedA.read).toBe(false);
    expect(persistedNull).not.toBeNull();
    expect(persistedNull.read).toBe(false);
  });

  it('PATCH /read-all e DELETE /all afetam apenas registros do usuário autenticado', async () => {
    const notifA = await Notification.create({
      user_id: userA.id,
      type: 'message',
      title: 'Notif A',
      read: false
    });
    const notifNull = await Notification.create({
      user_id: null,
      type: 'system',
      title: 'Notif Global',
      read: false
    });
    const notifB = await Notification.create({
      user_id: userB.id,
      type: 'message',
      title: 'Notif B',
      read: false
    });

    const readAllRes = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(readAllRes.status).toBe(200);

    expect((await Notification.findByPk(notifB.id)).read).toBe(true);
    expect((await Notification.findByPk(notifA.id)).read).toBe(false);
    expect((await Notification.findByPk(notifNull.id)).read).toBe(false);

    const clearRes = await request(app)
      .delete('/api/notifications/all')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(clearRes.status).toBe(200);

    expect(await Notification.findByPk(notifB.id)).toBeNull();
    expect(await Notification.findByPk(notifA.id)).not.toBeNull();
    expect(await Notification.findByPk(notifNull.id)).not.toBeNull();
  });

  it('POST /api/notifications sempre vincula ao req.userId ignorando user_id forjado no body', async () => {
    const res = await request(app)
      .post('/api/notifications')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        user_id: userA.id,
        userId: userA.id,
        type: 'info',
        title: 'Tentativa de spoofing',
        content: 'Teste'
      });

    expect(res.status).toBe(201);
    const created = await Notification.findByPk(res.body.id);
    expect(created).not.toBeNull();
    expect(created.user_id).toBe(userB.id);
  });
});
