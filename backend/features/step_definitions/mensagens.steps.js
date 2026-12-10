const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('assert');
const { garantirUsuario } = require('./comuns.steps');
const { idDaSala } = require('./salas.steps');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function enviar(world, texto, nomeSala, token = world.token) {
  return world.api('POST', `/api/rooms/${idDaSala(world, nomeSala)}/messages`, { content: texto }, token);
}

async function historico(world, nomeSala, query = '', token = world.token) {
  return world.api('GET', `/api/rooms/${idDaSala(world, nomeSala)}/messages${query}`, undefined, token);
}

const textos = (resp) => (resp.body.messages || resp.body).map((m) => m.content);

Given('que enviei a mensagem {string} na sala {string}', async function (texto, sala) {
  const r = await enviar(this, texto, sala);
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  this.mensagem = r.body;
});

Given('que {string} enviou a mensagem {string} na sala {string}', async function (nome, texto, sala) {
  const u = await garantirUsuario(this, nome);
  const r = await enviar(this, texto, sala, u.token);
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  this.mensagens = this.mensagens || {};
  this.mensagens[texto] = r.body;
});

Given('que a sala {string} possui {int} mensagens', async function (sala, quantidade) {
  for (let i = 1; i <= quantidade; i += 1) {
    const r = await enviar(this, `mensagem ${i}`, sala);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    await esperar(5); // garante created_at distintos para o cursor
  }
});

When('eu enviar a mensagem {string} na sala {string}', async function (texto, sala) {
  await enviar(this, texto, sala);
});

When('eu enviar uma mensagem com {int} caracteres na sala {string}', async function (n, sala) {
  await enviar(this, 'a'.repeat(n), sala);
});

When('eu excluir essa mensagem', async function () {
  await this.api('DELETE', `/api/messages/${this.mensagem.id}`);
});

When('eu excluir a mensagem {string}', async function (texto) {
  await this.api('DELETE', `/api/messages/${this.mensagens[texto].id}`);
});

When('eu excluir a mensagem {string} como administrador', async function (texto) {
  await this.api('DELETE', `/api/admin/messages/${this.mensagens[texto].id}`);
});

When('eu pedir o histórico da sala {string} com limite {int}', async function (sala, limite) {
  this.salaAtual = sala;
  await historico(this, sala, `?limit=${limite}`);
  this.paginas = [this.resposta.body];
});

When('eu pedir a página anterior usando o cursor retornado', async function () {
  const cursor = this.resposta.body.nextCursor;
  assert.ok(cursor, 'A página anterior deveria fornecer um nextCursor');
  await historico(this, this.salaAtual, `?limit=3&before=${encodeURIComponent(cursor)}`);
  this.paginas.push(this.resposta.body);
});

Then('o histórico da sala {string} deve conter a mensagem {string}', async function (sala, texto) {
  const r = await historico(this, sala);
  assert.ok(textos(r).includes(texto), `Mensagens: ${textos(r)}`);
});

Then('o histórico da sala {string} não deve conter a mensagem {string}', async function (sala, texto) {
  const r = await historico(this, sala);
  assert.ok(!textos(r).includes(texto), `Mensagens: ${textos(r)}`);
});

Then('devem ser retornadas {int} mensagens em ordem cronológica', function (n) {
  const msgs = this.resposta.body.messages;
  assert.strictEqual(msgs.length, n);
  const datas = msgs.map((m) => new Date(m.created_at).getTime());
  assert.deepStrictEqual(datas, [...datas].sort((a, b) => a - b), 'Mensagens fora de ordem');
});

Then('o histórico deve indicar que existem mensagens anteriores', function () {
  assert.strictEqual(this.paginas[0].hasMore, true);
  assert.ok(this.paginas[0].nextCursor);
});

Then('o histórico deve indicar que não existem mensagens anteriores', function () {
  assert.strictEqual(this.resposta.body.hasMore, false);
  assert.strictEqual(this.resposta.body.nextCursor, null);
});

Then('nenhuma mensagem deve se repetir entre as páginas', function () {
  const ids = this.paginas.flatMap((p) => p.messages.map((m) => m.id));
  assert.strictEqual(new Set(ids).size, ids.length, 'Há mensagens repetidas entre as páginas');
});
