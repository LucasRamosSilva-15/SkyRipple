# Auditoria Arquitetural e Plano de Refatoração — Cliente Desktop Flutter (`desktop/`)

Este documento reúne o diagnóstico técnico, a proposta de arquitetura modular (aplicando SRP e separação entre estado/negócio e camada visual Aero/Skeuomórfica) e o plano incremental de refatoração do cliente Desktop Flutter do SkyRipple (`desktop/`), preservando todas as funcionalidades entregues (E2EE, presença online em tempo real, áudio, anexos, favoritos, notificações e exibição de avatares/ícones de salas).

---

## 1. Diagnóstico Técnico

O diretório `desktop/` soma **11.914 linhas** em Dart (`10.442` em `lib/` + `1.472` em `test/`). O `desktop/pubspec.yaml` não possui pacotes externos de estado (como `provider` ou `riverpod`), portanto o uso de **`ChangeNotifier` + `ListenableBuilder`** nativos do Flutter é a solução ideal sem novas dependências.

### Problemas por Arquivo e Violações de SRP/Acoplamento

1. **`desktop/lib/screens/main_shell_screen.dart` — 4.881 linhas (176.865 bytes, ~46% de todo `lib/`)**
   - **God Widget (`_MainShellScreenState`):** concentra simultaneamente:
     - Estado e carregamento de listas (`_directs`, `_rooms`, `_favorites`, `_notifications`);
     - Gerenciamento de conversa ativa, mensagens, paginação (`_loadOlderMessages`) e scroll;
     - Orquestração de Socket.io (`_connectRealtime`: `onOnlineUsers`, `onMessage`, `onMessageDeleted`, `onMessageEdited`, `onLikeToggled`, `onRoomPresenceUpdated`, `onUserPresenceChanged`, `onNotification`);
     - Orquestração de E2EE (`_e2ee.initIdentity`, `_refreshAllDirectsE2ee`, `_refreshPeerE2ee`, `_decryptDirectMessages`, cifragem no envio);
     - Gravação e reprodução de áudio (`_startAudioRecording`, `_stopAndSendAudioRecording`, `_toggleAudioPlayback`) e seleção/salvamento de anexos;
     - Ações de moderação (`_toggleMemberModerator`, `_kickRoomMember`, `_openManageRoomDialog`, `_openReportMessageDialog`);
     - Modais completos embutidos no mesmo arquivo (13 classes privadas: `_NewDirectDialog`, `_CreateRoomDialog`, `_EditMessageDialog`, `_ManageRoomDialog`, `_ReportMessageDialog`, `_RailIconButton`, `_SegmentTab`, `_RolePillBadge`, `_MemberGroupHeader`, `_MemberRow`, `_ThemeChoiceCard`, `_AccentSphere`, `_PresenceChip`) e lógica de layout de 4 áreas (Rail esquerdo, Roster, Stage do chat/favoritos e Inspector direito).
   - **Vazamento de parsing/regra de negócio para UI:** `_openNotificationLink`, `_resolveMessagePresence`, resolução de avatar do remetente e formatação de timestamps ficam dentro do `State` da tela.

2. **`desktop/lib/screens/auth_screen.dart` — 853 linhas (29.072 bytes)**
   - Mistura formulário de Login/Cadastro, validação de campos, painel visual `_SkyHeroPanel`, ícone `_GoogleLogoIcon` e o modal `_ServerUrlDialog` no mesmo arquivo.

3. **`desktop/lib/services/chat_service.dart` — 803 linhas (20.582 bytes)** e **`desktop/lib/services/auth_service.dart` — 254 linhas**
   - `HttpChatApiClient` concentra 5 domínios distintos (Directs, Salas/Moderação, Favoritos, Notificações e Chaves E2EE).
   - O cliente HTTP `_request` em `chat_service.dart` (linhas 761–802) duplica a lógica de `_requestJson` em `auth_service.dart` (linhas 197–253).

4. **`desktop/lib/models/chat_models.dart` — 633 linhas (18.383 bytes)**
   - Agrega 7 modelos (`ChatConversation`, `MessageHistoryPage`, `ChatMessage`, `RoomMember`, `DirectoryUser`, `FavoriteItem`, `AppNotification`) e formatadores de data/hora no mesmo arquivo.

5. **`desktop/lib/main.dart` — 197 linhas**
   - `_SkyRippleAppState` gerencia sessão e preferências via `setState` e repassa 12+ callbacks para `MainShellScreen` e `AuthScreen`.

6. **Riscos de Regressão mapeados em `desktop/test/widget_test.dart` (1.472 linhas, 13 testes)**
   - **Assinaturas públicas obrigatórias:** `SkyRippleApp(authClient:, chatClient:, realtimeClient:, sessionStorage:)` e `MainShellScreen(..., e2eeService:, audioService:)`.
   - **Interfaces mockadas:** `AuthApiClient`, `ChatApiClient`, `RealtimeClient`, `AudioService`, `SessionStorage`, `E2eeService(keyStore: MemoryE2eeKeyStore())`.
   - **Seletores sensíveis:** Textos exatos (`'Bem-vindo de volta'`, `'Entrar no SkyRipple'`, `'Conversas'`, `'Salas'`, `'Enviar'`, `'Configurações & Perfil'`, `'Salvar Alterações'`, `'Servidor SkyRipple'`, `'Criar nova sala'`, `'Criar sala'`, `'Criptografia ponta a ponta ativa'`, `'Carregar mensagens anteriores'`, `'Notificações'`, `'Marcar todas como lidas'`, `'Editar mensagem'`, `'Excluir mensagem'`, `'0 online agora'`, `'1 online agora'`) e ícones (`Icons.settings_rounded`, `Icons.light_mode_rounded`, `Icons.visibility_outlined`, `Icons.group_add_outlined`, `Icons.star_border_rounded`, `Icons.star_rounded`, `Icons.delete_outline_rounded`, `Icons.notifications_rounded`, `Icons.close_rounded`, `Icons.edit_outlined`, `Icons.favorite_border_rounded`, `Icons.favorite_rounded`), além de `find.byType(Dialog)` e `find.byType(TextField)`.

---

## 2. Nova Arquitetura Proposta (`desktop/lib/`)

```text
desktop/lib/
├── main.dart
├── controllers/
│   ├── session_controller.dart        # Sessão, login/logout, preferências e persistência (ChangeNotifier)
│   ├── chat_shell_controller.dart     # Listas (directs, rooms, favorites), seleção, mensagens, paginação e E2EE
│   ├── realtime_coordinator.dart      # Assinatura de eventos Socket.io (presença, mensagens, likes, notificações)
│   ├── media_controller.dart          # Gravação/reprodução de áudio e seleção/salvamento de anexos
│   └── notifications_controller.dart  # Estado de notificações, leitura, limpeza e navegação por link
├── models/
│   ├── user_session.dart              # SkyRippleUser, AuthResult, DesktopPreferences, StoredSession
│   ├── conversation_models.dart       # ChatConversation, RoomMember, DirectoryUser, FavoriteItem
│   ├── message_models.dart            # ChatMessage, MessageHistoryPage
│   ├── notification_model.dart        # AppNotification
│   └── date_formatters.dart           # Formatadores de data/hora de mensagens e roster
├── services/
│   ├── api_http_client.dart           # Cliente HTTP compartilhado (substitui _request e _requestJson duplicados)
│   ├── auth_service.dart              # AuthApiClient + HttpAuthApiClient
│   ├── chat_service.dart              # ChatApiClient + HttpChatApiClient (delegando HTTP para ApiHttpClient)
│   ├── realtime_service.dart          # RealtimeClient + SocketIoRealtimeClient + NoopRealtimeClient
│   ├── e2ee_service.dart              # E2eeService + E2eeKeyStore (sem alterações de contrato)
│   ├── audio_service.dart             # AudioService + SystemAudioService
│   └── session_store.dart             # SessionStorage + FileSessionStorage + MemorySessionStorage
├── theme/
│   └── skyripple_theme.dart           # Tokens e extensão de tema Aero/Midnight
├── screens/
│   ├── auth_screen.dart               # Tela enxuta de Login/Registro
│   └── main_shell_screen.dart         # Composição da shell (Rail + Roster + Stage + Inspector) usando ListenableBuilder
└── widgets/
    ├── aero_button.dart
    ├── chat_bubble.dart
    ├── roster_item.dart
    ├── user_avatar.dart
    ├── well_input.dart
    ├── auth/
    │   ├── sky_hero_panel.dart        # _SkyHeroPanel + _GoogleLogoIcon
    │   └── server_url_dialog.dart     # _ServerUrlDialog
    ├── shell/
    │   ├── left_rail.dart             # Rail lateral, _RailIconButton e menu de presença
    │   ├── roster_panel.dart          # Carrossel "ONLINE AGORA", _SegmentTab e lista de conversas
    │   ├── context_inspector.dart     # Painel direito (Direct, Membros da sala, Favoritos, _MemberRow)
    │   └── favorites_stage.dart       # Área central de favoritos
    ├── chat/
    │   ├── chat_stage.dart            # Cabeçalho do chat, lista paginada de mensagens e composer
    │   └── message_row.dart           # Linha de mensagem com avatar, bolha e ações (editar/excluir/like/denunciar)
    └── modals/
        ├── settings_profile_dialog.dart # Modal de perfil/tema/sair (_ThemeChoiceCard, _AccentSphere, _PresenceChip)
        ├── notifications_dialog.dart    # Diálogo de notificações
        ├── new_direct_dialog.dart       # _NewDirectDialog
        ├── create_room_dialog.dart      # _CreateRoomDialog
        ├── manage_room_dialog.dart      # _ManageRoomDialog
        ├── edit_message_dialog.dart     # _EditMessageDialog
        ├── report_message_dialog.dart   # _ReportMessageDialog
        └── sender_profile_dialog.dart   # Diálogo de perfil do remetente + botão Enviar Direct
```

---

## 3. Plano Incremental em Etapas

### Etapa 1 — Extrair utilitários e subwidgets de `auth_screen.dart` e `api_http_client.dart`
- Extrair `_SkyHeroPanel`, `_GoogleLogoIcon` e `_ServerUrlDialog` para `widgets/auth/`.
- Extrair `_request` / `_requestJson` para `services/api_http_client.dart` mantendo `AuthApiClient` e `ChatApiClient` intactos.
- **Critério de conclusão:** `auth_screen.dart` < 350 linhas; nenhum teste quebrado.
- **Validação:** `cd desktop && flutter analyze && flutter test`

### Etapa 2 — Modularizar `chat_models.dart` com barrel export
- Dividir `chat_models.dart` em `conversation_models.dart`, `message_models.dart`, `notification_model.dart` e `date_formatters.dart`, mantendo `models/chat_models.dart` como barrel (`export '...'`) para não quebrar imports existentes nem `widget_test.dart`.
- **Validação:** `cd desktop && flutter analyze && flutter test`

### Etapa 3 — Extrair diálogos e subwidgets puros de `main_shell_screen.dart`
- Mover os 8 diálogos e componentes visuais puros (`widgets/modals/` e `widgets/shell/`) recebendo dados e callbacks por parâmetro, preservando exatamente os textos e `Icons.*` usados em `widget_test.dart`.
- **Critério de conclusão:** redução de ~1.800 linhas em `main_shell_screen.dart`.
- **Validação:** `cd desktop && flutter analyze && flutter test`

### Etapa 4 — Extrair controllers `ChangeNotifier` (`notifications_controller.dart`, `media_controller.dart`)
- Mover lógica de notificações e gravação/playback de áudio/anexos para controllers independentes com `dispose()` próprio.
- **Validação:** `cd desktop && flutter analyze && flutter test`

### Etapa 5 — Extrair `chat_shell_controller.dart` e `realtime_coordinator.dart`
- Mover estado de `_directs`, `_rooms`, `_favorites`, `_messages`, `_onlineUserIds`, E2EE (`_refreshAllDirectsE2ee`, `_refreshPeerE2ee`, `_decryptDirectMessages`) e listeners Socket.io para `ChatShellController` + `RealtimeCoordinator`.
- Manter a assinatura pública de `MainShellScreen` (incluindo `e2eeService` e `audioService`).
- **Critério de conclusão:** `main_shell_screen.dart` < 400 linhas atuando apenas como compositor com `ListenableBuilder`.
- **Validação:** `cd desktop && flutter analyze && flutter test`

### Etapa 6 — Extrair `session_controller.dart` de `main.dart` (opcional/final)
- Mover restauração de sessão, preferências e autenticação para `SessionController` mantendo `SkyRippleApp(...)` compatível.
- **Validação:** `cd desktop && flutter analyze && flutter test`

---

## 4. Estratégia de Testes

Manter `desktop/test/widget_test.dart` como suíte de regressão ponta a ponta da UI e adicionar testes unitários rápidos por domínio em `desktop/test/`:

1. **`desktop/test/controllers/chat_shell_controller_test.dart`**
   - Testar `onOnlineUsers` / `onUserPresenceChanged` (transição real online/offline e normalização de IDs);
   - Testar atualização de `isE2ee` em `_directs` quando `getPublicKey` retorna chave válida vs. `null`;
   - Testar paginação (`loadOlderMessages` sem duplicar mensagens) e decifragem de histórico/tempo real.
2. **`desktop/test/controllers/notifications_controller_test.dart`**
   - Testar `unreadCount`, `markRead`, `markAllRead`, `clearAll` e deduplicação de notificações em tempo real.
3. **`desktop/test/controllers/media_controller_test.dart`**
   - Testar gravação, cancelamento, envio de áudio e alternância de play/stop usando `_FakeAudioService`.
4. **`desktop/test/services/api_http_client_test.dart` e `desktop/test/widgets/user_avatar_test.dart`**
   - Testar parsing de `ChatConversation.fromRoomJson` / `fromDirectJson` (`image_url`, `profilePhoto`, `otherUser`) e renderização de `UserAvatar` com URL HTTPS, Data URL Base64 e fallback `#`/inicial.
