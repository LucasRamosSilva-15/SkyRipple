const mockInsert = jest.fn().mockReturnValue({
  select: jest.fn().mockReturnValue({
    single: jest.fn().mockResolvedValue({ data: { id: 'mock-msg-1', content: 'ok' }, error: null })
  })
});
const mockFrom = jest.fn().mockReturnValue({ insert: mockInsert });

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom
  }))
}));

const request = require('supertest');
const ioClient = require('socket.io-client');
const { app, server } = require('../server');
const { sequelize, User, Room, RoomMember, Message } = require('../src/models');
const { tokenFor } = require('./helpers');

describe('Autorização de Entrada em Salas (REST + Socket.IO)', () => {
  let owner;
  let member;
  let outsider;
  let privateRoom;
  let ownerToken;
  let memberToken;
  let outsiderToken;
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
    mockInsert.mockClear();
    mockFrom.mockClear();

    owner = await User.create({
      email: 'owner_room@example.com',
      password: 'hash',
      displayName: 'Owner'
    });
    member = await User.create({
      email: 'member_room@example.com',
      password: 'hash',
      displayName: 'Member'
    });
    outsider = await User.create({
      email: 'outsider_room@example.com',
      password: 'hash',
      displayName: 'Outsider'
    });

    privateRoom = await Room.create({
      name: 'Sala Privada',
      type: 'private',
      owner_id: owner.id,
      created_by: owner.id
    });
    await RoomMember.create({ room_id: privateRoom.id, user_id: owner.id, role: 'owner' });
    await RoomMember.create({ room_id: privateRoom.id, user_id: member.id, role: 'user' });
    await Message.create({ room_id: privateRoom.id, user_id: owner.id, content: 'Segredo da sala' });

    ownerToken = tokenFor(owner.id);
    memberToken = tokenFor(member.id);
    outsiderToken = tokenFor(outsider.id);
  });

  it('REST: retorna HTTP 403 ao tentar ler histórico sem ser membro da sala', async () => {
    const res = await request(app)
      .get(`/api/rooms/${privateRoom.id}/messages`)
      .set('Authorization', `Bearer ${outsiderToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/permissão/i);
  });

  it('REST: retorna HTTP 404 ao tentar ler histórico de sala inexistente', async () => {
    const res = await request(app)
      .get('/api/rooms/00000000-0000-4000-8000-000000000000/messages')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(404);
  });

  it('REST: membro expulso perde imediatamente acesso ao histórico (HTTP 403)', async () => {
    const beforeKick = await request(app)
      .get(`/api/rooms/${privateRoom.id}/messages`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(beforeKick.status).toBe(200);

    const kickRes = await request(app)
      .delete(`/api/rooms/${privateRoom.id}/members/${member.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Teste de expulsão' });
    expect(kickRes.status).toBe(200);

    const afterKick = await request(app)
      .get(`/api/rooms/${privateRoom.id}/messages`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(afterKick.status).toBe(403);
  });

  it('Socket.IO: bloqueia joinRoom e send_message para não-membros', (done) => {
    const client = ioClient(`http://localhost:${port}`, {
      auth: { token: outsiderToken },
      reconnectionDelay: 0,
      forceNew: true
    });

    let gotRoomError = false;
    let gotMsgError = false;

    const finishIfDone = () => {
      if (gotRoomError && gotMsgError) {
        expect(mockInsert).not.toHaveBeenCalled();
        client.disconnect();
        done();
      }
    };

    client.on('connect', () => {
      client.emit('joinRoom', { roomId: privateRoom.id, user: { id: owner.id, name: 'Spoofed' } });
      client.emit('send_message', { room: privateRoom.id, userId: owner.id, content: 'Invasão' });
    });

    client.on('room_error', (err) => {
      expect(err.error).toMatch(/permissão/i);
      gotRoomError = true;
      finishIfDone();
    });

    client.on('message_error', (err) => {
      expect(err.error).toMatch(/permissão/i);
      gotMsgError = true;
      finishIfDone();
    });
  });

  it('Socket.IO: ignora payload.userId forjado e usa socket.user.id do JWT', (done) => {
    const client = ioClient(`http://localhost:${port}`, {
      auth: { token: memberToken },
      reconnectionDelay: 0,
      forceNew: true
    });

    client.on('connect', () => {
      client.emit('send_message', {
        room: privateRoom.id,
        userId: owner.id,
        content: 'Mensagem legítima'
      });

      setTimeout(() => {
        expect(mockInsert).toHaveBeenCalledWith([
          expect.objectContaining({
            room_id: privateRoom.id,
            user_id: member.id,
            content: 'Mensagem legítima'
          })
        ]);
        client.disconnect();
        done();
      }, 150);
    });
  });
});
