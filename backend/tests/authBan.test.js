const request = require('supertest');
const app = require('../src/app');
const { sequelize, User } = require('../src/models');

describe('Bloqueio de contas banidas ou suspensas na autenticação (HTTP 403)', () => {
  beforeEach(async () => {
    await sequelize.sync({ force: true });
  });

  it('retorna HTTP 403 ao tentar fazer login tradicional com conta banida', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Usuário Banido',
        email: 'banido@example.com',
        password: 'Password123!'
      });

    await User.update({ status: 'banned' }, { where: { email: 'banido@example.com' } });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'banido@example.com',
        password: 'Password123!'
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/banida|suspensa/i);
    expect(res.body.token).toBeUndefined();
  });

  it('retorna HTTP 403 ao tentar autenticar via oauth-sync com conta suspensa', async () => {
    await User.create({
      email: 'suspenso@example.com',
      displayName: 'Usuário Suspenso',
      password: null,
      status: 'suspended'
    });

    const res = await request(app)
      .post('/api/auth/oauth-sync')
      .send({
        email: 'suspenso@example.com',
        name: 'Usuário Suspenso'
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/banida|suspensa/i);
    expect(res.body.token).toBeUndefined();
  });
});
