// Carregado primeiro (ordem alfabética): define o ambiente ANTES de qualquer módulo da aplicação.
// Usa SQLite em memória e segredos de teste, sem tocar em nenhum banco real.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste-cucumber';
process.env.ADMIN_SECRET_KEY = 'senha-admin-cucumber';
