# language: pt
Funcionalidade: Autenticação de usuários
  Para usar o chat com segurança
  Como visitante ou usuário cadastrado
  Quero me cadastrar, entrar com e-mail e senha e receber um token JWT

  Cenário: Cadastro realizado com sucesso
    Quando eu me cadastrar com nome "Ana" e e-mail "ana@teste.com" e senha "Senha@12345"
    Então o sistema deve responder com status HTTP 201
    E a resposta deve conter um token JWT
    E a resposta não deve expor a senha do usuário

  Cenário: Cadastro com e-mail já utilizado
    Dado que existe um usuário cadastrado com e-mail "ana@teste.com" e senha "Senha@12345"
    Quando eu me cadastrar com nome "Outra Ana" e e-mail "ana@teste.com" e senha "Senha@12345"
    Então o sistema deve responder com status HTTP 409

  Cenário: Cadastro com senha fraca
    Quando eu me cadastrar com nome "Beto" e e-mail "beto@teste.com" e senha "123"
    Então o sistema deve responder com status HTTP 400

  Cenário: Cadastro sem informar o e-mail
    Quando eu enviar o cadastro sem e-mail
    Então o sistema deve responder com status HTTP 400

  Cenário: Login realizado com sucesso
    Dado que existe um usuário cadastrado com e-mail "ana@teste.com" e senha "Senha@12345"
    Quando o usuário informar suas credenciais válidas
    Então o sistema deve responder com status HTTP 200
    E a resposta deve conter um token JWT

  Cenário: Login com senha incorreta
    Dado que existe um usuário cadastrado com e-mail "ana@teste.com" e senha "Senha@12345"
    Quando o usuário informar uma senha incorreta
    Então o sistema deve retornar erro de autenticação
    E a resposta não deve conter um token JWT

  Cenário: Login com e-mail não cadastrado
    Quando eu fizer login com e-mail "ninguem@teste.com" e senha "Senha@12345"
    Então o sistema deve retornar erro de autenticação

  Cenário: Login sem informar os campos obrigatórios
    Quando eu fizer login sem informar e-mail e senha
    Então o sistema deve responder com status HTTP 400

  Cenário: Consultar o próprio perfil estando autenticado
    Dado que estou autenticado como usuário "Ana"
    Quando eu consultar o meu perfil
    Então o sistema deve responder com status HTTP 200
    E o perfil retornado deve ser de "Ana"

  Cenário: Acesso a uma rota protegida sem autenticação
    Dado que o usuário não está autenticado
    Quando tentar acessar uma rota protegida
    Então o sistema deve responder com status HTTP 401

  Cenário: Acesso a uma rota protegida com token inválido
    Dado que o usuário apresenta um token inválido
    Quando tentar acessar uma rota protegida
    Então o sistema deve responder com status HTTP 401

  Esquema do Cenário: Rotas protegidas exigem autenticação
    Dado que o usuário não está autenticado
    Quando eu fizer uma requisição <metodo> para "<rota>"
    Então o sistema deve responder com status HTTP 401

    Exemplos:
      | metodo | rota                      |
      | GET    | /api/rooms                |
      | GET    | /api/favorites            |
      | GET    | /api/notifications        |
      | GET    | /api/directs/conversations|
      | GET    | /api/auth/me              |

  Cenário: Excluir o próprio perfil impede novos logins
    Dado que estou autenticado como usuário "Ana"
    Quando eu excluir o meu perfil
    Então o sistema deve responder com status HTTP 200
    E o usuário "Ana" não deve conseguir mais fazer login
