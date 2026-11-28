const request = require('supertest');
const { app } = require('../server');
const sequelize = require('../src/config/database');
const { User } = require('../src/models');

describe('OAuth Synchronization Tests (/auth/oauth-sync)', () => {
  beforeAll(async () => {
    await sequelize.sync({ force: true });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('1. Deve falhar com 400 se o e-mail não for fornecido', async () => {
    const res = await request(app)
      .post('/api/auth/oauth-sync')
      .send({ name: 'Google User' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/e-mail/i);
  });

  it('2. Deve registrar um novo usuário via OAuth herdando name, avatar_url e email', async () => {
    const payload = {
      email: 'oauth.google@example.com',
      name: 'Google User Test',
      avatar_url: 'https://lh3.googleusercontent.com/a/photo.jpg'
    };

    const res = await request(app)
      .post('/api/auth/oauth-sync')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user).toHaveProperty('id');
    expect(res.body.user.email).toBe(payload.email);
    expect(res.body.user.name).toBe(payload.name);
    expect(res.body.user.profilePhoto).toBe(payload.avatar_url);
    expect(res.body.user.hasPassword).toBe(false);

    const userInDb = await User.findOne({ where: { email: payload.email } });
    expect(userInDb).not.toBeNull();
    expect(userInDb.displayName).toBe(payload.name);
    expect(userInDb.profilePhoto).toBe(payload.avatar_url);
    expect(userInDb.password).toBeNull();
  });

  it('3. Deve sincronizar e autenticar usuário existente atualizando foto/nome se ausentes', async () => {
    const payload = {
      email: 'oauth.google@example.com',
      name: 'Google User Test Updated',
      avatar_url: 'https://lh3.googleusercontent.com/a/new-photo.jpg'
    };

    const res = await request(app)
      .post('/api/auth/oauth-sync')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user.email).toBe(payload.email);
  });

  it('4. Deve responder ao preflight (OPTIONS) com os headers CORS apropriados para a Vercel', async () => {
    const res = await request(app)
      .options('/api/auth/oauth-sync')
      .set('Origin', 'https://web-chat-project-web2.vercel.app')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type, Authorization');

    expect([200, 204]).toContain(res.status);
    expect(res.headers['access-control-allow-origin']).toBe('https://web-chat-project-web2.vercel.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('5. Deve incluir headers CORS no POST originado pela Vercel', async () => {
    const res = await request(app)
      .post('/api/auth/oauth-sync')
      .set('Origin', 'https://web-chat-project-web2.vercel.app')
      .send({ email: 'oauth.google@example.com' });

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://web-chat-project-web2.vercel.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('6. Deve responder ao preflight (OPTIONS) para qualquer domínio .vercel.app', async () => {
    const res = await request(app)
      .options('/api/auth/oauth-sync')
      .set('Origin', 'https://outro-branch-deploy.vercel.app')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://outro-branch-deploy.vercel.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('7. Não deve disparar erro 500 no preflight se a origem não for permitida', async () => {
    const res = await request(app)
      .options('/api/auth/oauth-sync')
      .set('Origin', 'https://origem-estranha-desconhecida.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).not.toBe(500);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('8. Deve definir senha via POST /api/auth/set-password, atualizar hasPassword para true e permitir login tradicional', async () => {
    const unauth = await request(app)
      .post('/api/auth/set-password')
      .send({ password: 'SenhaForte#2026' });
    expect(unauth.status).toBe(401);

    const syncRes = await request(app)
      .post('/api/auth/oauth-sync')
      .send({ email: 'oauth.setpass@example.com', name: 'OAuth SetPass' });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.user.hasPassword).toBe(false);
    const token = syncRes.body.token;

    const weakRes = await request(app)
      .post('/api/auth/set-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: '123' });
    expect(weakRes.status).toBe(400);

    const setRes = await request(app)
      .post('/api/auth/set-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'SenhaForte#2026' });
    expect(setRes.status).toBe(200);
    expect(setRes.body.user.hasPassword).toBe(true);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.hasPassword).toBe(true);

    const resyncRes = await request(app)
      .post('/api/auth/oauth-sync')
      .send({ email: 'oauth.setpass@example.com' });
    expect(resyncRes.status).toBe(200);
    expect(resyncRes.body.user.hasPassword).toBe(true);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'oauth.setpass@example.com', password: 'SenhaForte#2026' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toHaveProperty('token');
    expect(loginRes.body.user.hasPassword).toBe(true);

    const overwriteWithoutCurrent = await request(app)
      .post('/api/auth/set-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'OutraSenha#2026' });
    expect(overwriteWithoutCurrent.status).toBe(400);
  });
});
