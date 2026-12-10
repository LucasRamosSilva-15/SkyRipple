# language: pt
Funcionalidade: Mensagens e histórico das salas
  Como usuário autenticado
  Quero enviar, listar e excluir mensagens de uma sala

  Contexto:
    Dado que estou autenticado como usuário "Ana"
    E que existe a sala "Geral" criada por "Ana"

  Cenário: Enviar uma mensagem
    Quando eu enviar a mensagem "Olá, pessoal!" na sala "Geral"
    Então o sistema deve responder com status HTTP 201
    E o histórico da sala "Geral" deve conter a mensagem "Olá, pessoal!"

  Cenário: Enviar uma mensagem vazia
    Quando eu enviar a mensagem "" na sala "Geral"
    Então o sistema deve responder com status HTTP 400

  Cenário: Enviar uma mensagem acima do limite de caracteres
    Quando eu enviar uma mensagem com 1001 caracteres na sala "Geral"
    Então o sistema deve responder com status HTTP 400

  Cenário: Excluir a própria mensagem
    Dado que enviei a mensagem "Apagar depois" na sala "Geral"
    Quando eu excluir essa mensagem
    Então o sistema deve responder com status HTTP 200
    E o histórico da sala "Geral" não deve conter a mensagem "Apagar depois"

  Cenário: Histórico paginado por cursor
    Dado que a sala "Geral" possui 7 mensagens
    Quando eu pedir o histórico da sala "Geral" com limite 3
    Então o sistema deve responder com status HTTP 200
    E devem ser retornadas 3 mensagens em ordem cronológica
    E o histórico deve indicar que existem mensagens anteriores
    Quando eu pedir a página anterior usando o cursor retornado
    Então devem ser retornadas 3 mensagens em ordem cronológica
    E nenhuma mensagem deve se repetir entre as páginas

  Cenário: Limite do histórico é saneado
    Dado que a sala "Geral" possui 7 mensagens
    Quando eu pedir o histórico da sala "Geral" com limite 9999
    Então o sistema deve responder com status HTTP 200
    E devem ser retornadas 7 mensagens em ordem cronológica
    E o histórico deve indicar que não existem mensagens anteriores
