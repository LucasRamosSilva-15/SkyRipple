const { setWorldConstructor, World } = require('@cucumber/cucumber');
const request = require('supertest');

const app = require('../../src/app');

const SENHA_PADRAO = 'Senha@12345';

class WebChatWorld extends World {
  constructor(options) {
    super(options);
    this.app = app;
    this.usuarios = {};     // nome -> { id, email, senha, token }
    this.token = null;      // token usado nas requisições do cenário
    this.resposta = null;   // última resposta HTTP
    this.sala = null;       // última sala criada/consultada
    this.mensagem = null;   // última mensagem criada
    this.contador = 0;
  }

  proximoId() {
    this.contador += 1;
    return `${Date.now()}${this.contador}`;
  }

  async api(metodo, caminho, corpo, token = this.token) {
    let req = request(this.app)[metodo.toLowerCase()](caminho);
    if (token) req = req.set('Authorization', `Bearer ${token}`);
    if (corpo !== undefined) req = req.send(corpo);
    this.resposta = await req;
    return this.resposta;
  }

  async cadastrarUsuario(nome, email, senha = SENHA_PADRAO) {
    const r = await request(this.app)
      .post('/api/auth/register')
      .send({ name: nome, email, password: senha });
    if (r.status !== 201) {
      throw new Error(`Falha ao cadastrar ${nome}: ${r.status} ${JSON.stringify(r.body)}`);
    }
    this.usuarios[nome] = { id: r.body.user.id, email, senha, token: r.body.token };
    return this.usuarios[nome];
  }
}

setWorldConstructor(WebChatWorld);
module.exports = { SENHA_PADRAO };
