const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('assert');
const request = require('supertest');
const { SENHA_PADRAO } = require('../support/world');

const emailDe = (nome) => `${nome.toLowerCase().replace(/\s+/g, '.')}@teste.com`;

// Garante que o usuário existe (cadastrando via API se necessário) e devolve seus dados.
async function garantirUsuario(world, nome) {
  if (!world.usuarios[nome]) await world.cadastrarUsuario(nome, emailDe(nome));
  return world.usuarios[nome];
}
module.exports.garantirUsuario = garantirUsuario;

// ---------- Dado ----------
Given('que existe um usuário cadastrado com e-mail {string} e senha {string}', async function (email, senha) {
  await this.cadastrarUsuario('Ana', email, senha);
  this.credenciais = { email, senha };
});

Given('que estou autenticado como usuário {string}', async function (nome) {
  const u = await garantirUsuario(this, nome);
  this.token = u.token;
});

Given('que existe outro usuário {string}', async function (nome) {
  await garantirUsuario(this, nome);
});

Given('que o usuário não está autenticado', function () {
  this.token = null;
});

Given('que o usuário apresenta um token inválido', function () {
  this.token = 'token.invalido.qualquer';
});

// ---------- Quando ----------
When('tentar acessar uma rota protegida', async function () {
  await this.api('GET', '/api/rooms');
});

When('eu fizer uma requisição {word} para {string}', async function (metodo, rota) {
  await this.api(metodo, rota);
});

// ---------- Então ----------
Then('o sistema deve responder com status HTTP {int}', function (status) {
  assert.strictEqual(
    this.resposta.status,
    status,
    `Esperado ${status}, recebido ${this.resposta.status}: ${JSON.stringify(this.resposta.body)}`
  );
});

Then('o sistema deve permitir a operação', function () {
  assert.ok(
    this.resposta.status >= 200 && this.resposta.status < 300,
    `Operação deveria ser permitida, mas retornou ${this.resposta.status}: ${JSON.stringify(this.resposta.body)}`
  );
});

Then('o sistema deve retornar erro de autenticação', function () {
  assert.strictEqual(this.resposta.status, 401, `Esperado 401, recebido ${this.resposta.status}`);
  assert.ok(this.resposta.body.error, 'A resposta deveria trazer uma mensagem de erro');
});

module.exports.request = request;
module.exports.SENHA_PADRAO = SENHA_PADRAO;
