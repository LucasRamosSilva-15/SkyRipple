# language: pt
Funcionalidade: Controle de acesso e permissões
  Para proteger os dados do sistema
  Como plataforma
  Quero que cada papel execute somente as operações permitidas

  Cenário: Dono da sala pode excluí-la
    Dado que estou autenticado como usuário "Ana"
    E que existe a sala "Sala da Ana" criada por "Ana"
    Quando eu excluir a sala "Sala da Ana"
    Então o sistema deve permitir a operação

  Cenário: Usuário comum não pode excluir a sala de outra pessoa
    Dado que existe a sala "Sala da Ana" criada por "Ana"
    E que estou autenticado como usuário "Beto"
    Quando eu excluir a sala "Sala da Ana"
    Então o sistema deve responder com status HTTP 403
    E a sala "Sala da Ana" ainda deve existir

  Cenário: Usuário comum não pode editar a sala de outra pessoa
    Dado que existe a sala "Sala da Ana" criada por "Ana"
    E que estou autenticado como usuário "Beto"
    Quando eu renomear a sala "Sala da Ana" para "Invadida"
    Então o sistema deve responder com status HTTP 403

  Cenário: Usuário comum não pode excluir a mensagem de outra pessoa
    Dado que existe a sala "Sala da Ana" criada por "Ana"
    E que "Ana" enviou a mensagem "Mensagem da Ana" na sala "Sala da Ana"
    E que estou autenticado como usuário "Beto"
    Quando eu excluir a mensagem "Mensagem da Ana"
    Então o sistema deve responder com status HTTP 403

  Cenário: Rota administrativa sem autenticação
    Dado que o usuário não está autenticado
    Quando eu fizer uma requisição GET para "/api/admin/users"
    Então o sistema deve responder com status HTTP 401

  Cenário: Usuário comum não acessa rotas administrativas
    Dado que estou autenticado como usuário "Ana"
    Quando eu fizer uma requisição GET para "/api/admin/users"
    Então o sistema deve responder com status HTTP 403

  Cenário: Login de administrador com senha incorreta
    Quando eu tentar entrar como administrador com a senha "errada"
    Então o sistema deve retornar erro de autenticação

  Cenário: Administrador acessa rotas administrativas
    Dado que estou autenticado como administrador
    Quando eu fizer uma requisição GET para "/api/admin/users"
    Então o sistema deve permitir a operação

  Cenário: Administrador pode excluir a sala de qualquer usuário
    Dado que existe a sala "Sala da Ana" criada por "Ana"
    E que estou autenticado como administrador
    Quando eu excluir a sala "Sala da Ana" como administrador
    Então o sistema deve permitir a operação
    E a sala "Sala da Ana" não deve mais existir

  Cenário: Administrador pode excluir a mensagem de qualquer usuário
    Dado que existe a sala "Sala da Ana" criada por "Ana"
    E que "Ana" enviou a mensagem "Mensagem da Ana" na sala "Sala da Ana"
    E que estou autenticado como administrador
    Quando eu excluir a mensagem "Mensagem da Ana" como administrador
    Então o sistema deve permitir a operação
