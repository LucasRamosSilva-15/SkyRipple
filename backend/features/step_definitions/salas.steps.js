const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('assert');
const { garantirUsuario } = require('./comuns.steps');

async function criarSalaPor(world, nomeSala, nomeUsuario) {
  const u = await garantirUsuario(world, nomeUsuario);
  const r = await world.api('POST', '/api/rooms', { name: nomeSala, description: 'Sala de teste' }, u.token);
  assert.strictEqual(r.status, 201, `Falha ao criar sala: ${r.status} ${JSON.stringify(r.body)}`);
  world.salas = world.salas || {};
  world.salas[nomeSala] = r.body;
  return r.body;
}
module.exports.criarSalaPor = criarSalaPor;

const idDaSala = (world, nome) => {
  const sala = (world.salas || {})[nome];
  assert.ok(sala, `A sala "${nome}" não foi criada neste cenário`);
  return sala.id;
};
module.exports.idDaSala = idDaSala;

Given('que existe a sala {string} criada por {string}', async function (nomeSala, nomeUsuario) {
  await criarSalaPor(this, nomeSala, nomeUsuario);
});

When('eu criar a sala {string} com descrição {string}', async function (nome, descricao) {
  await this.api('POST', '/api/rooms', { name: nome, description: descricao });
  if (this.resposta.status === 201) {
    this.salas = this.salas || {};
    this.salas[nome] = this.resposta.body;
  }
});

When('eu listar as salas', async function () {
  await this.api('GET', '/api/rooms');
});

When('eu consultar a sala {string}', async function (nome) {
  await this.api('GET', `/api/rooms/${idDaSala(this, nome)}`);
});

When('eu consultar uma sala inexistente', async function () {
  await this.api('GET', '/api/rooms/00000000-0000-0000-0000-000000000000');
});

When('eu renomear a sala {string} para {string}', async function (nome, novoNome) {
  await this.api('PUT', `/api/rooms/${idDaSala(this, nome)}`, { name: novoNome });
});

When('eu excluir a sala {string}', async function (nome) {
  await this.api('DELETE', `/api/rooms/${idDaSala(this, nome)}`);
});

When('eu excluir a sala {string} como administrador', async function (nome) {
  await this.api('DELETE', `/api/admin/rooms/${idDaSala(this, nome)}`);
});

Then('a sala retornada deve se chamar {string}', function (nome) {
  const corpo = this.resposta.body;
  assert.strictEqual((corpo.room || corpo).name, nome);
});

Then('a lista deve conter as salas {string} e {string}', function (a, b) {
  const nomes = this.resposta.body.map((s) => s.name);
  assert.ok(nomes.includes(a), `Sala "${a}" ausente da listagem: ${nomes}`);
  assert.ok(nomes.includes(b), `Sala "${b}" ausente da listagem: ${nomes}`);
});

async function statusDaSala(world, nome) {
  const dono = world.usuarios.Ana || Object.values(world.usuarios)[0];
  const token = dono ? dono.token : world.token;
  const r = await world.api('GET', `/api/rooms/${idDaSala(world, nome)}`, undefined, token);
  return r.status;
}

Then('a sala {string} não deve mais existir', async function (nome) {
  assert.strictEqual(await statusDaSala(this, nome), 404);
});

Then('a sala {string} ainda deve existir', async function (nome) {
  assert.strictEqual(await statusDaSala(this, nome), 200);
});
