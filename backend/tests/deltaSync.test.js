const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { sequelize, User, Room, RoomMember, Message, DirectConversation, DirectMessage } = require('../src/models');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

describe('Delta Sync (since) — Salas e Directs', () => {
  let tokenA;
  let userA;
  let userB;
  let room;
  let conv;
  let t1;
  let t2;
  let t3;

  beforeAll(async () => {
    await sequelize.sync({ force: true });

    userA = await User.create({
      email: 'delta_a@example.com',
      password: 'hashed_password',
      displayName: 'Delta A'
    });
    userB = await User.create({
      email: 'delta_b@example.com',
      password: 'hashed_password',
      displayName: 'Delta B'
    });

    tokenA = jwt.sign({ id: userA.id, email: userA.email }, JWT_SECRET, { expiresIn: '1h', issuer: 'webchat:skyripple', audience: 'webchat:client' });

    room = await Room.create({
      name: 'Sala Delta',
      description: 'Testes since',
      category: 'Geral',
      owner_id: userA.id,
      created_by: userA.id
    });
    await RoomMember.create({
      room_id: room.id,
      user_id: userA.id,
      role: 'owner'
    });

    conv = await DirectConversation.create({
      user1_id: userA.id,
      user2_id: userB.id
    });

    t1 = new Date('2026-12-01T10:00:00.000Z');
    t2 = new Date('2026-12-01T10:05:00.000Z');
    t3 = new Date('2026-12-01T10:10:00.000Z');

    await Message.create({ room_id: room.id, user_id: userA.id, content: 'Sala 1', created_at: t1 });
    await Message.create({ room_id: room.id, user_id: userB.id, content: 'Sala 2', created_at: t2 });
    await Message.create({ room_id: room.id, user_id: userA.id, content: 'Sala 3', created_at: t3 });

    await DirectMessage.create({ conversation_id: conv.id, sender_id: userA.id, content: 'DM 1', created_at: t1 });
    await DirectMessage.create({ conversation_id: conv.id, sender_id: userB.id, content: 'DM 2', created_at: t2 });
    await DirectMessage.create({ conversation_id: conv.id, sender_id: userA.id, content: 'DM 3', created_at: t3 });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('GET /api/rooms/:roomId/messages?since=ISO retorna apenas mensagens posteriores em ordem ASC', async () => {
    const res = await request(app)
      .get(`/api/rooms/${room.id}/messages?since=${encodeURIComponent(t1.toISOString())}&limit=50`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages.map((m) => m.content)).toEqual(['Sala 2', 'Sala 3']);
  });

  it('GET /api/rooms/:roomId/messages?since=epoch_ms aceita timestamp numérico em ms', async () => {
    const res = await request(app)
      .get(`/api/rooms/${room.id}/messages?since=${t2.getTime()}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages.map((m) => m.content)).toEqual(['Sala 3']);
  });

  it('GET /api/rooms/:roomId/messages?since=futuro retorna array vazio', async () => {
    const res = await request(app)
      .get(`/api/rooms/${room.id}/messages?since=${encodeURIComponent(t3.toISOString())}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages).toEqual([]);
  });

  it('GET /api/rooms/:roomId/messages?since=invalido retorna HTTP 400', async () => {
    const res = await request(app)
      .get(`/api/rooms/${room.id}/messages?since=not-a-date`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/since/i);
  });

  it('GET /api/directs/conversations/:id/messages?since=ISO retorna apenas mensagens posteriores em ordem ASC', async () => {
    const res = await request(app)
      .get(`/api/directs/conversations/${conv.id}/messages?since=${encodeURIComponent(t1.toISOString())}&limit=50`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages.map((m) => m.text)).toEqual(['DM 2', 'DM 3']);
  });

  it('GET /api/directs/conversations/:id/messages?since=futuro retorna array vazio', async () => {
    const res = await request(app)
      .get(`/api/directs/conversations/${conv.id}/messages?since=${encodeURIComponent(t3.toISOString())}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages).toEqual([]);
  });

  it('GET /api/directs/conversations/:id/messages?since=invalido retorna HTTP 400', async () => {
    const res = await request(app)
      .get(`/api/directs/conversations/${conv.id}/messages?since=invalid_ts`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/since/i);
  });
});
