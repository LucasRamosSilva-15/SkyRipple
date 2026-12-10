# language: pt
Funcionalidade: Favoritos (CRUD)
  Como usuário autenticado
  Quero marcar salas como favoritas, listá-las e removê-las

  Contexto:
    Dado que estou autenticado como usuário "Ana"
    E que existe a sala "Geral" criada por "Ana"

  Cenário: Favoritar uma sala
    Quando eu favoritar a sala "Geral"
    Então o sistema deve responder com status HTTP 201
    E a sala "Geral" deve aparecer nos meus favoritos

  Cenário: Remover um favorito
    Dado que favoritei a sala "Geral"
    Quando eu remover a sala "Geral" dos favoritos
    Então o sistema deve responder com status HTTP 200
    E a sala "Geral" não deve aparecer nos meus favoritos

  Cenário: Favoritos são privados de cada usuário
    Dado que favoritei a sala "Geral"
    E que existe outro usuário "Beto"
    Quando "Beto" listar os seus favoritos
    Então a lista de favoritos de "Beto" deve estar vazia
