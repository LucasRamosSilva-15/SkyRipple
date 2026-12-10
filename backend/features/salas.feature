# language: pt
Funcionalidade: Gerenciamento de salas (CRUD)
  Como usuário autenticado
  Quero criar, consultar, editar e excluir salas de chat

  Contexto:
    Dado que estou autenticado como usuário "Ana"

  Cenário: Criar uma sala
    Quando eu criar a sala "Estudos de Redes" com descrição "Dúvidas da disciplina"
    Então o sistema deve responder com status HTTP 201
    E a sala retornada deve se chamar "Estudos de Redes"

  Cenário: Criar uma sala sem nome
    Quando eu criar a sala "" com descrição "sem nome"
    Então o sistema deve responder com status HTTP 400

  Cenário: Listar as salas existentes
    Dado que existe a sala "Sala A" criada por "Ana"
    E que existe a sala "Sala B" criada por "Ana"
    Quando eu listar as salas
    Então o sistema deve responder com status HTTP 200
    E a lista deve conter as salas "Sala A" e "Sala B"

  Cenário: Consultar uma sala pelo identificador
    Dado que existe a sala "Sala A" criada por "Ana"
    Quando eu consultar a sala "Sala A"
    Então o sistema deve responder com status HTTP 200
    E a sala retornada deve se chamar "Sala A"

  Cenário: Consultar uma sala inexistente
    Quando eu consultar uma sala inexistente
    Então o sistema deve responder com status HTTP 404

  Cenário: Editar uma sala sendo o dono
    Dado que existe a sala "Sala A" criada por "Ana"
    Quando eu renomear a sala "Sala A" para "Sala Atualizada"
    Então o sistema deve responder com status HTTP 200
    E a sala retornada deve se chamar "Sala Atualizada"

  Cenário: Excluir uma sala sendo o dono
    Dado que existe a sala "Sala A" criada por "Ana"
    Quando eu excluir a sala "Sala A"
    Então o sistema deve responder com status HTTP 200
    E a sala "Sala A" não deve mais existir
