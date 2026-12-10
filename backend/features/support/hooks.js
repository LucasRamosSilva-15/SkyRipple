const { Before, AfterAll, BeforeAll } = require('@cucumber/cucumber');
const { sequelize } = require('../../src/models');

BeforeAll(async () => {
  await sequelize.sync({ force: true });
});

// Cada cenário começa com o banco limpo: dados controlados e testes independentes.
Before(async () => {
  await sequelize.sync({ force: true });
});

AfterAll(async () => {
  await sequelize.close();
});
