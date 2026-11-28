# SkyRipple Desktop — Guia de Continuidade & Próximas Etapas

Documento de referência para continuar o desenvolvimento do cliente desktop Flutter (`desktop/`) em outra conversa do Antigravity.

---

## 1. Estado Atual do Projeto (`desktop/`)

### Estrutura de Pastas
- `lib/controllers/`
  - `session_controller.dart` — gerenciamento de sessão, tema, cor de destaque e presença
  - `chat_shell_controller.dart` — estado principal de conversas, salas, favoritos e mensagens
  - `notifications_controller.dart` — listagem, leitura, limpeza e badge de notificações
  - `media_controller.dart` — seleção de imagens/anexos e gravação/reprodução de áudio
  - `realtime_coordinator.dart` — coordenação de eventos Socket.IO em tempo real
- `lib/models/`
  - `user_session.dart`, `chat_models.dart`, `conversation_models.dart`, `message_models.dart`, `notification_model.dart`, `date_formatters.dart`
- `lib/services/`
  - `api_http_client.dart` — cliente HTTP base
  - `auth_service.dart` — login/cadastro (`/auth/login`, `/auth/register`, fallback Supabase `grant_type=password` + `/auth/oauth-sync`)
  - `chat_service.dart` — Directs, Salas, Favoritos, Notificações, Chaves E2EE (`/directs/keys`), Moderação (`/rooms/:id/members/...`) e Denúncias (`/reports`)
  - `e2ee_service.dart` — E2EE nos Directs (`pointycastle`: ECDH P-256 + HKDF-SHA256 + AES-256-GCM, envelope `e2ee:v1:`, *Safety Number*, `FileE2eeKeyStore`)
  - `realtime_service.dart` — Socket.IO (`receive_message`, `message_deleted`, `message_edited`, `like_toggled`, `roomPresenceUpdated`, `user_presence_changed`, `new_notification`, `online_users_list`)
  - `audio_service.dart` — gravação (`pw-record` / `parecord` / `arecord`) e reprodução (`ffplay` / `pw-play` / `paplay` / `aplay`)
  - `session_store.dart` — persistência local (`FileSessionStorage` / `MemorySessionStorage`)
- `lib/screens/`
  - `auth_screen.dart` e `main_shell_screen.dart`
- `lib/widgets/`
  - `auth/`, `chat/`, `modals/`, `shell/`, `aero_button.dart`, `chat_bubble.dart`, `roster_item.dart`, `user_avatar.dart`, `well_input.dart`
- `linux/`
  - `CMakeLists.txt` (`APPLICATION_ID = "com.skyripple.desktop"`), `runner/my_application.cc`, `skyripple.desktop`, `skyripple.png`

### Funcionalidades Já Implementadas e Testadas
1. **Autenticação & Persistência de Sessão** (e-mail/senha, URL do servidor configurável, logout)
2. **Directs & Salas** (listagem, criação de sala, entrada em sala, novo direct, membros, favoritos)
3. **Perfil & Aparência** (nome, bio, foto de perfil, tema Claro/Escuro, 5 cores de destaque, status Online/Ocupado/Ausente/Invisível)
4. **Histórico de Mensagens** (divisores de data/mês e paginação `Carregar mensagens anteriores`)
5. **Imagens, Anexos & Exclusão de Mensagens**
6. **Notificações & Badges de Não Lidas** (badge no rail esquerdo, central de notificações, marcar como lida, limpar tudo, navegação por link)
7. **E2EE nos Directs** (compatível com `e2ee:v1:` do web e backend)
8. **Edição de Mensagens, Curtidas & Presença ao Vivo nas Salas**
9. **Mensagens de Áudio** (gravação via microfone e reprodução no chat, inclusive dentro de Directs com E2EE)
10. **Gerenciamento de Salas, Moderação & Denúncias** (editar/excluir sala para dono, promover/remover moderador, expulsar membro, denunciar mensagem via `/reports`)
11. **Empacotamento Linux Release** (`flutter build linux --release` gerando `build/linux/x64/release/bundle/`)

---

## 2. O Que Está Faltando (Próximas Etapas)

### Etapa 1 (Prioridade Alta) — Autenticação com Conta Google (igual ao Mobile)
- **Referência no Mobile:** `mobile/src/services/supabase.js` (`handleGoogleSignIn` e `syncOAuthUserSession`), `mobile/src/pages/Login.jsx` e `mobile/src/pages/Register.jsx`.
- **O que o Desktop já tem:** `HttpAuthApiClient` em `desktop/lib/services/auth_service.dart` já possui a integração com Supabase (`_supabaseUrl`, `_supabaseAnonKey`) e já consome `POST /api/auth/oauth-sync` enviando `{ email, name, avatar_url }`.
- **O que precisa ser implementado no Desktop:**
  1. **Método `signInWithGoogle` no `AuthApiClient` / `HttpAuthApiClient`** (`lib/services/auth_service.dart`):
     - Subir um servidor HTTP temporário local (`HttpServer.bind(InternetAddress.loopbackIPv4, 0)`) para escutar `http://127.0.0.1:<porta>/callback`.
     - Gerar `code_verifier` e `code_challenge` (PKCE S256) e abrir o navegador padrão do sistema (`xdg-open` no Linux, `cmd /c start` no Windows, `open` no macOS) para:
       `$_supabaseUrl/auth/v1/authorize?provider=google&redirect_to=<callbackUrl>&code_challenge=<challenge>&code_challenge_method=s256`
     - No callback local:
       - Se vier `?code=...` (PKCE): trocar por sessão via `POST $_supabaseUrl/auth/v1/token?grant_type=pkce` (`{ auth_code, code_verifier }`).
       - Se vier `#access_token=...` (Implicit fallback): retornar uma mini página HTML no callback que lê `window.location.hash` e envia `access_token` para `http://127.0.0.1:<porta>/token`.
     - Buscar dados do usuário em `GET $_supabaseUrl/auth/v1/user` com `Authorization: Bearer <access_token>` e `apikey: $_supabaseAnonKey`.
     - Extrair `email`, `full_name`/`name` e `avatar_url`/`picture` de `user_metadata` e chamar `POST <apiUrl>/auth/oauth-sync` (mesmo payload do mobile: `{ email, name, avatar_url }`) para receber o JWT e o usuário do backend SkyRipple.
     - Exibir página HTML de confirmação (`Login concluído! Pode fechar esta aba e voltar ao SkyRipple.`) no navegador.
  2. **UI em `lib/screens/auth_screen.dart`:**
     - Adicionar botão **"Continuar com Google"** nas abas de Login e Cadastro (com estado de loading e cancelamento/timeout caso o usuário feche o navegador).
  3. **Configuração no Supabase Dashboard:**
     - Garantir que `http://127.0.0.1:*` (ou `http://localhost:*`) esteja na lista de **Redirect URLs** permitidas em *Authentication -> URL Configuration*.
  4. **Testes em `test/widget_test.dart`:**
     - Mockar `signInWithGoogle` em `_FakeAuthClient` e testar o fluxo de login com Google até entrar no `MainShellScreen`.

---

### Etapa 2 — Recuperação de Senha (`ForgotPassword`) & Suporte / Feedback
- **Referência no Mobile/Web:**
  - `mobile/src/pages/ForgotPassword.jsx` (fluxo Supabase `resetPasswordForEmail` -> `verifyOtp` -> `updateUser`)
  - `frontend/src/pages/Suporte.jsx` e `frontend/src/pages/Feedback.jsx`
  - `backend/src/routes/feedbackRoutes.js` (`POST /api/feedbacks`)
- **O que fazer no Desktop:**
  1. Link **"Esqueci minha senha"** em `lib/screens/auth_screen.dart` abrindo modal/fluxo de redefinição via Supabase (`POST /auth/v1/recover` + verificação OTP `/auth/v1/verify` + atualização de senha `/auth/v1/user`).
  2. Seção/modal de **Suporte & Enviar Feedback** no menu de Configurações ou rail lateral, enviando para `POST /api/feedbacks`.

---

### Etapa 3 — Melhorias de Salas & Mensagens
- **Sair da sala (`Leave Room`)** e **Transferir posse (`POST /rooms/:id/transfer-ownership`)** no modal de gerenciamento/membros da sala (`backend/src/routes/roomRoutes.js`).
- **Indicador de digitação (`typing`)** se vier a ser adicionado no backend, ou melhoria de rolagem automática ao receber novas mensagens.
- **Confirmar comportamento de áudio em Windows/macOS** (atualmente `SystemAudioService` em `lib/services/audio_service.dart` implementa captura/reprodução via CLI para Linux).

---

### Etapa 4 — Instalador `.rpm` / `.deb` & Teste Ponta a Ponta Real
- **Contexto:** O sistema atual é **Fedora Linux 44**; `rpmbuild`, `dpkg-deb` e `fpm` ainda não estão instalados.
- **O que fazer:**
  1. Criar receita `.spec` (ou `distribute_options.yaml` com `fastforge`) usando os artefatos de `desktop/build/linux/x64/release/bundle/`.
  2. Instalar `rpm-build` (`sudo dnf install -y rpm-build`) e gerar o `.rpm` instalável via `sudo dnf install ./skyripple-desktop-*.rpm`.
  3. Validar ponta a ponta em execução real (`flutter run -d linux`) conectando Desktop ↔ Backend ↔ Web/Mobile (Login Google, Directs com E2EE, Salas, Áudio, Anexos e Notificações).

---

### Etapa 5 — Sincronização Visual no Figma (`SkyRipple-Desktop`) *(Opcional)*
- Arquivo Figma: `https://www.figma.com/design/gUfwsVfFRAosDuD7bPvsZo/SkyRipple-Desktop`
- Já existem as páginas `01 - Foundations & Tokens`, `02 - Desktop Components`, `03 - Desktop Screens` e `04 - Configurações`.
- Falta documentar no Figma as telas/estados mais recentes: Central de Notificações, Gravador/Player de Áudio, Código de Segurança E2EE e Modal de Gerenciar Sala / Denunciar Mensagem.

---

## 3. Regras & Comandos de Verificação

- **Regra do repositório:** manter **zero comentários** (`//`, `/* */`, `///`, `#`) nos arquivos Dart criados ou editados em `desktop/lib/` e `desktop/test/`.
- **Suite de verificação padrão:**
```bash
export PATH="$HOME/develop/flutter/bin:$PATH"
cd desktop
flutter analyze
flutter test
flutter build linux --debug
```
- **Última verificação observada antes da transferência:** `flutter analyze` (0 problemas), `flutter test` (14/14 testes passando) e `flutter build linux --debug` concluído com sucesso.
