const { When, Then } = require('@cucumber/cucumber');
const assert = require('assert');
const request = require('supertest');

// ---------- Cadastro ----------
When('eu me cadastrar com nome {string} e e-mail {string} e senha {string}', async function (nome, email, senha) {
  await this.api('POST', '/api/auth/register', { name: nome, email, password: senha }, null);
});

When('eu enviar o cadastro sem e-mail', async function () {
  await this.api('POST', '/api/auth/register', { name: 'Sem Email', password: 'Senha@12345' }, null);
});

// ---------- Login ----------
When('o usuário informar suas credenciais válidas', async function () {
  await this.api('POST', '/api/auth/login', { email: this.credenciais.email, password: this.credenciais.senha }, null);
});

When('o usuário informar uma senha incorreta', async function () {
  await this.api('POST', '/api/auth/login', { email: this.credenciais.email, password: 'SenhaErrada@999' }, null);
});

When('eu fizer login com e-mail {string} e senha {string}', async function (email, senha) {
  await this.api('POST', '/api/auth/login', { email, password: senha }, null);
});

When('eu fizer login sem informar e-mail e senha', async function () {
  await this.api('POST', '/api/auth/login', {}, null);
});

// ---------- Perfil ----------
When('eu consultar o meu perfil', async function () {
  await this.api('GET', '/api/auth/me');
});

When('eu excluir o meu perfil', async function () {
  await this.api('DELETE', '/api/auth/me');
});

// ---------- Verificações ----------
Then('a resposta deve conter um token JWT', function () {
  const { token } = this.resposta.body;
  assert.ok(token, 'A resposta deveria conter um token');
  assert.strictEqual(token.split('.').length, 3, 'O token deveria ter o formato JWT (3 partes)');
});

Then('a resposta não deve conter um token JWT', function () {
  assert.ok(!this.resposta.body.token, 'Não deveria haver token na resposta');
});

Then('a resposta não deve expor a senha do usuário', function () {
  assert.ok(!JSON.stringify(this.resposta.body).includes('Senha@12345'), 'A senha vazou na resposta');
  assert.strictEqual(this.resposta.body.user.password, undefined);
});

Then('o perfil retornado deve ser de {string}', function (nome) {
  assert.strictEqual(this.resposta.body.displayName, nome);
});

Then('o usuário {string} não deve conseguir mais fazer login', async function (nome) {
  const u = this.usuarios[nome];
  const r = await request(this.app).post('/api/auth/login').send({ email: u.email, password: u.senha });
  assert.notStrictEqual(r.status, 200, 'O login não deveria funcionar após excluir o perfil');
});
