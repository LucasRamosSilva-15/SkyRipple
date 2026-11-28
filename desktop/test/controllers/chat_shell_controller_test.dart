import 'package:flutter_test/flutter_test.dart';
import 'package:skyripple_desktop/controllers/chat_shell_controller.dart';
import 'package:skyripple_desktop/controllers/notifications_controller.dart';
import 'package:skyripple_desktop/models/chat_models.dart';
import 'package:skyripple_desktop/models/user_session.dart';
import 'package:skyripple_desktop/services/chat_service.dart';
import 'package:skyripple_desktop/services/e2ee_service.dart';
import 'package:skyripple_desktop/services/realtime_service.dart';
import 'package:skyripple_desktop/widgets/user_avatar.dart';

class _StubRealtimeClient implements RealtimeClient {
  @override
  void connect({
    required String apiUrl,
    required String token,
    required String userId,
    required void Function(Map<String, dynamic> payload) onMessage,
    required void Function(List<String> onlineUserIds) onOnlineUsers,
    void Function(String messageId)? onMessageDeleted,
    void Function(String messageId, String newContent)? onMessageEdited,
    void Function(String messageId, String userId)? onLikeToggled,
    void Function(String roomId, List<String> onlineUserIds, int onlineCount)?
        onRoomPresenceUpdated,
    void Function(String userId, bool isOnline)? onUserPresenceChanged,
    void Function(Map<String, dynamic> payload)? onNotification,
  }) {}

  @override
  void joinRoom(String roomId, String userId) {}

  @override
  void leaveRoom(String roomId, String userId) {}

  @override
  void editMessage({
    required String roomId,
    required String messageId,
    required String content,
  }) {}

  @override
  void toggleLike({
    required String roomId,
    required String messageId,
    required String userId,
  }) {}

  @override
  void dispose() {}
}

class _StubChatClient implements ChatApiClient {
  _StubChatClient({
    this.directs = const [],
    this.rooms = const [],
    this.roomMembers = const [],
    this.publicKeys = const {},
    this.pagesByBefore = const {},
  });

  final List<ChatConversation> directs;
  final List<ChatConversation> rooms;
  final List<RoomMember> roomMembers;
  final Map<String, Map<String, dynamic>?> publicKeys;
  final Map<String?, MessageHistoryPage> pagesByBefore;

  @override
  Future<List<ChatConversation>> listDirectConversations({
    required String apiUrl,
    required String token,
  }) async =>
      directs;

  @override
  Future<List<ChatConversation>> listRooms({
    required String apiUrl,
    required String token,
  }) async =>
      rooms;

  @override
  Future<List<RoomMember>> listRoomMembers({
    required String apiUrl,
    required String token,
    required String roomId,
  }) async =>
      roomMembers;

  @override
  Future<MessageHistoryPage> listRoomMessagesPage({
    required String apiUrl,
    required String token,
    required String roomId,
    required String currentUserId,
    String? before,
    int limit = 50,
  }) async =>
      pagesByBefore[before] ??
      const MessageHistoryPage(
        messages: [],
        hasMore: false,
        nextCursor: null,
      );

  @override
  Future<List<FavoriteItem>> listFavorites({
    required String apiUrl,
    required String token,
  }) async =>
      const [];

  @override
  Future<List<AppNotification>> listNotifications({
    required String apiUrl,
    required String token,
  }) async =>
      const [];

  @override
  Future<MessageHistoryPage> listDirectMessagesPage({
    required String apiUrl,
    required String token,
    required String conversationId,
    required String currentUserId,
    String? before,
    int limit = 50,
  }) async {
    return pagesByBefore[before] ??
        const MessageHistoryPage(
          messages: [],
          hasMore: false,
          nextCursor: null,
        );
  }

  @override
  Future<Map<String, dynamic>?> getPublicKey({
    required String apiUrl,
    required String token,
    required String userId,
  }) async =>
      publicKeys[userId];

  @override
  Future<void> putPublicKey({
    required String apiUrl,
    required String token,
    required Map<String, dynamic> publicKey,
  }) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  const testUser = SkyRippleUser(
    id: 'u1',
    name: 'Lucas',
    email: 'lucas@example.com',
  );

  test(
    'onlineDirects reflects only connected users without false-positive defaults',
    () async {
      final chatClient = _StubChatClient(
        directs: const [
          ChatConversation(
            id: 'd1',
            partnerId: 'u2',
            title: 'Ana',
            preview: 'Oi',
            timestamp: '10:00',
            isRoom: false,
            presence: UserPresence.offline,
          ),
          ChatConversation(
            id: 'd2',
            partnerId: 'u3',
            title: 'Bruno',
            preview: 'Olá',
            timestamp: '10:05',
            isRoom: false,
            presence: UserPresence.offline,
          ),
        ],
      );
      final notifications = NotificationsController(
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      final controller = ChatShellController(
        chatClient: chatClient,
        realtimeClient: _StubRealtimeClient(),
        e2eeService: E2eeService(),
        notificationsController: notifications,
        user: testUser,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      await controller.loadInitialData();
      expect(controller.onlineDirects, isEmpty);

      controller.handleOnlineUsers(['u2']);
      expect(controller.onlineDirects.map((d) => d.id), ['d1']);
      expect(controller.directs[0].presence, UserPresence.online);
      expect(controller.directs[1].presence, UserPresence.offline);

      controller.handleUserPresenceChanged('u3', true);
      expect(controller.onlineDirects.map((d) => d.id), ['d1', 'd2']);

      controller.handleUserPresenceChanged('u2', false);
      expect(controller.onlineDirects.map((d) => d.id), ['d2']);

      controller.dispose();
      notifications.dispose();
    },
  );

  test(
    'refreshAllDirectsE2ee marks direct isE2ee true only when peer has valid publicKey',
    () async {
      final peerE2ee = E2eeService(keyStore: MemoryE2eeKeyStore());
      final peerIdentity = await peerE2ee.generateIdentity();
      final e2ee = E2eeService(keyStore: MemoryE2eeKeyStore());
      final chatClient = _StubChatClient(
        directs: const [
          ChatConversation(
            id: 'd1',
            partnerId: 'u2',
            title: 'Com Chave',
            preview: '',
            timestamp: '',
            isRoom: false,
            isE2ee: false,
          ),
          ChatConversation(
            id: 'd2',
            partnerId: 'u3',
            title: 'Sem Chave',
            preview: '',
            timestamp: '',
            isRoom: false,
            isE2ee: true,
          ),
        ],
        publicKeys: {
          'u2': peerIdentity.publicJwk,
          'u3': null,
        },
      );
      final notifications = NotificationsController(
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      final controller = ChatShellController(
        chatClient: chatClient,
        realtimeClient: _StubRealtimeClient(),
        e2eeService: e2ee,
        notificationsController: notifications,
        user: testUser,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      await e2ee.initIdentity(
        userId: 'u1',
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      await controller.loadInitialData();
      await controller.refreshAllDirectsE2ee(controller.directs);

      expect(controller.directs[0].isE2ee, isTrue);
      expect(controller.directs[1].isE2ee, isFalse);

      controller.dispose();
      notifications.dispose();
    },
  );

  test('loadOlderMessages prepends older messages and deduplicates by id',
      () async {
    final m1 = ChatMessage(
      id: 'm1',
      senderId: 'u2',
      senderName: 'Ana',
      text: 'Mais antiga',
      timestamp: '09:00',
      isSent: false,
    );
    final m2 = ChatMessage(
      id: 'm2',
      senderId: 'u2',
      senderName: 'Ana',
      text: 'Duplicada',
      timestamp: '09:05',
      isSent: false,
    );
    final m3 = ChatMessage(
      id: 'm3',
      senderId: 'u1',
      senderName: 'Lucas',
      text: 'Recente',
      timestamp: '09:10',
      isSent: true,
    );

    final chatClient = _StubChatClient(
      directs: const [
        ChatConversation(
          id: 'd1',
          partnerId: 'u2',
          title: 'Ana',
          preview: 'Recente',
          timestamp: '09:10',
          isRoom: false,
        ),
      ],
      pagesByBefore: {
        null: MessageHistoryPage(
          messages: [m2, m3],
          hasMore: true,
          nextCursor: 'cursor-1',
        ),
        'cursor-1': MessageHistoryPage(
          messages: [m1, m2],
          hasMore: false,
          nextCursor: null,
        ),
      },
    );
    final notifications = NotificationsController(
      chatClient: chatClient,
      apiUrl: 'http://localhost:3000',
      token: 'tok',
    );
    final controller = ChatShellController(
      chatClient: chatClient,
      realtimeClient: _StubRealtimeClient(),
      e2eeService: E2eeService(),
      notificationsController: notifications,
      user: testUser,
      apiUrl: 'http://localhost:3000',
      token: 'tok',
    );

    await controller.loadInitialData();
    expect(controller.messages.map((m) => m.id), ['m2', 'm3']);
    expect(controller.hasMoreMessages, isTrue);

    await controller.loadOlderMessages();
    expect(controller.messages.map((m) => m.id), ['m1', 'm2', 'm3']);
    expect(controller.hasMoreMessages, isFalse);

    controller.dispose();
    notifications.dispose();
  });

  test(
    'ChatConversation.fromDirectJson with status active and online true stays offline when absent from onlineUserIds',
    () async {
      final parsedDirect = ChatConversation.fromDirectJson({
        'id': 'd-active',
        'partnerId': 'u2',
        'name': 'ArturRodent',
        'status': 'active',
        'online': true,
        'isE2ee': true,
      });
      final selfDirect = ChatConversation.fromDirectJson({
        'id': 'd-self',
        'partnerId': 'u1',
        'name': 'Lucas',
        'status': 'active',
        'online': true,
      });

      expect(parsedDirect.presence, UserPresence.offline);
      expect(parsedDirect.subtitle, 'Offline');
      expect(parsedDirect.isE2ee, isFalse);

      final chatClient = _StubChatClient(directs: [parsedDirect, selfDirect]);
      final notifications = NotificationsController(
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      final controller = ChatShellController(
        chatClient: chatClient,
        realtimeClient: _StubRealtimeClient(),
        e2eeService: E2eeService(keyStore: MemoryE2eeKeyStore()),
        notificationsController: notifications,
        user: testUser,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      controller.handleOnlineUsers(['u1']);
      await controller.loadInitialData();

      expect(controller.onlineDirects, isEmpty);
      expect(controller.directs[0].presence, UserPresence.offline);
      expect(controller.directs[1].presence, UserPresence.offline);

      controller.dispose();
      notifications.dispose();
    },
  );

  test(
    'refreshAllDirectsE2ee marks only the single peer with valid publicKey as isE2ee true',
    () async {
      final peerE2ee = E2eeService(keyStore: MemoryE2eeKeyStore());
      final peerIdentity = await peerE2ee.generateIdentity();
      final e2ee = E2eeService(keyStore: MemoryE2eeKeyStore());
      final chatClient = _StubChatClient(
        directs: [
          ChatConversation.fromDirectJson({
            'id': 'd1',
            'partnerId': 'u2',
            'name': 'carlos.ramos',
            'isE2ee': true,
          }),
          ChatConversation.fromDirectJson({
            'id': 'd2',
            'partnerId': 'u3',
            'name': 'lucas.ramos',
            'isE2ee': true,
          }),
          ChatConversation.fromDirectJson({
            'id': 'd3',
            'partnerId': 'u4',
            'name': 'ArturRodent',
            'isE2ee': true,
          }),
          ChatConversation.fromDirectJson({
            'id': 'd4',
            'partnerId': 'u5',
            'name': 'wssi',
            'isE2ee': true,
          }),
        ],
        publicKeys: {
          'u2': null,
          'u3': peerIdentity.publicJwk,
          'u4': null,
          'u5': null,
        },
      );
      final notifications = NotificationsController(
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      final controller = ChatShellController(
        chatClient: chatClient,
        realtimeClient: _StubRealtimeClient(),
        e2eeService: e2ee,
        notificationsController: notifications,
        user: testUser,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      await controller.loadInitialData();
      await controller.refreshAllDirectsE2ee(controller.directs);

      expect(controller.directs[0].isE2ee, isFalse);
      expect(controller.directs[1].isE2ee, isTrue);
      expect(controller.directs[2].isE2ee, isFalse);
      expect(controller.directs[3].isE2ee, isFalse);

      controller.dispose();
      notifications.dispose();
    },
  );

  test(
    'roomMembers reconciles online presence and enriches missing avatarUrls',
    () async {
      final chatClient = _StubChatClient(
        rooms: const [
          ChatConversation(
            id: 'r1',
            title: '# Sobre Casa',
            preview: '',
            timestamp: '',
            isRoom: true,
          ),
        ],
        roomMembers: const [
          RoomMember(
            id: 'u1',
            name: 'Lucas Ramos Silva',
            presence: UserPresence.offline,
            role: 'Dono',
          ),
          RoomMember(
            id: 'u2',
            name: 'Gustavo Lobão',
            presence: UserPresence.offline,
          ),
          RoomMember(
            id: 'u3',
            name: 'Offline User',
            presence: UserPresence.offline,
          ),
        ],
        pagesByBefore: {
          null: MessageHistoryPage(
            messages: [
              ChatMessage(
                id: 'm1',
                senderId: 'u2',
                senderName: 'Gustavo Lobão',
                senderAvatarUrl: 'https://cdn.example.com/gustavo.png',
                text: 'Oi pessoal',
                timestamp: '10:00',
                isSent: false,
              ),
            ],
            hasMore: false,
          ),
        },
      );
      final notifications = NotificationsController(
        chatClient: chatClient,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );
      final controller = ChatShellController(
        chatClient: chatClient,
        realtimeClient: _StubRealtimeClient(),
        e2eeService: E2eeService(keyStore: MemoryE2eeKeyStore()),
        notificationsController: notifications,
        user: const SkyRippleUser(
          id: 'u1',
          name: 'Lucas Ramos Silva',
          email: 'lucas@example.com',
          avatarUrl: 'https://cdn.example.com/lucas.png',
        ),
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      controller.handleOnlineUsers(['u2']);
      await controller.loadInitialData();

      expect(controller.roomMembers.length, 3);
      expect(controller.roomMembers[0].presence, UserPresence.online);
      expect(
        controller.roomMembers[0].avatarUrl,
        'https://cdn.example.com/lucas.png',
      );
      expect(controller.roomMembers[1].presence, UserPresence.online);
      expect(
        controller.roomMembers[1].avatarUrl,
        'https://cdn.example.com/gustavo.png',
      );
      expect(controller.roomMembers[2].presence, UserPresence.offline);

      controller.handleRoomPresenceUpdated('r1', ['u3'], 1);
      expect(controller.roomMembers[2].presence, UserPresence.online);

      controller.dispose();
      notifications.dispose();
    },
  );
}
