const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('assert');
const { idDaSala } = require('./salas.steps');

async function favoritar(world, nome) {
  return world.api('POST', '/api/favorites', { item_type: 'room', item_id: idDaSala(world, nome), title: nome });
}

const nomesFavoritos = (resp) => (resp.body.rooms || []).map((r) => r.name || r.title);

Given('que favoritei a sala {string}', async function (nome) {
  const r = await favoritar(this, nome);
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
});

When('eu favoritar a sala {string}', async function (nome) {
  await favoritar(this, nome);
});

When('eu remover a sala {string} dos favoritos', async function (nome) {
  await this.api('DELETE', `/api/favorites/room/${idDaSala(this, nome)}`);
});

When('{string} listar os seus favoritos', async function (nome) {
  await this.api('GET', '/api/favorites', undefined, this.usuarios[nome].token);
});

Then('a sala {string} deve aparecer nos meus favoritos', async function (nome) {
  const r = await this.api('GET', '/api/favorites');
  assert.ok(nomesFavoritos(r).includes(nome), `Favoritos: ${JSON.stringify(r.body)}`);
});

Then('a sala {string} não deve aparecer nos meus favoritos', async function (nome) {
  const r = await this.api('GET', '/api/favorites');
  assert.ok(!nomesFavoritos(r).includes(nome), `Favoritos: ${JSON.stringify(r.body)}`);
});

Then('a lista de favoritos de {string} deve estar vazia', function (nome) {
  assert.strictEqual(this.resposta.status, 200);
  assert.deepStrictEqual(this.resposta.body.rooms, []);
  assert.deepStrictEqual(this.resposta.body.messages, []);
});

// ---------- Administrador ----------
Given('que estou autenticado como administrador', async function () {
  const r = await this.api('POST', '/api/admin/auth', { password: process.env.ADMIN_SECRET_KEY }, null);
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  this.token = r.body.token;
});

When('eu tentar entrar como administrador com a senha {string}', async function (senha) {
  await this.api('POST', '/api/admin/auth', { password: senha }, null);
});
