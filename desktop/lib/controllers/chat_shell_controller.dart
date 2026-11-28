import 'package:flutter/foundation.dart';

import '../models/chat_models.dart';
import '../models/user_session.dart';
import '../services/auth_service.dart';
import '../services/chat_service.dart';
import '../services/e2ee_service.dart';
import '../services/realtime_service.dart';
import '../widgets/chat_bubble.dart';
import '../widgets/user_avatar.dart';
import 'notifications_controller.dart';

enum ShellNavSection { directs, rooms, favorites }

enum ShellRosterFilter { all, directs, rooms }

class ChatShellController extends ChangeNotifier {
  ChatShellController({
    required this.chatClient,
    required this.realtimeClient,
    required this.e2eeService,
    required this.notificationsController,
    required this.user,
    required this.apiUrl,
    required this.token,
  });

  final ChatApiClient chatClient;
  final RealtimeClient realtimeClient;
  final E2eeService e2eeService;
  final NotificationsController notificationsController;
  final SkyRippleUser user;
  final String apiUrl;
  final String token;

  ShellNavSection _navSection = ShellNavSection.directs;
  ShellRosterFilter _rosterFilter = ShellRosterFilter.directs;
  String? _selectedId;
  String _searchQuery = '';

  bool _loadingLists = true;
  bool _loadingMessages = false;
  bool _loadingOlderMessages = false;
  bool _hasMoreMessages = false;
  String? _nextCursor;
  bool _sending = false;
  String? _statusError;

  List<ChatConversation> _directs = [];
  List<ChatConversation> _rooms = [];
  List<FavoriteItem> _favorites = [];
  List<ChatMessage> _messages = [];
  List<RoomMember> _roomMembers = [];
  Set<String> _onlineUserIds = {};
  Set<String> _roomOnlineUserIds = {};
  ConversationCrypto? _activeCrypto;

  bool _disposed = false;

  ShellNavSection get navSection => _navSection;
  ShellRosterFilter get rosterFilter => _rosterFilter;
  String? get selectedId => _selectedId;
  bool get loadingLists => _loadingLists;
  bool get loadingMessages => _loadingMessages;
  bool get loadingOlderMessages => _loadingOlderMessages;
  bool get hasMoreMessages => _hasMoreMessages;
  bool get sending => _sending;
  String? get statusError => _statusError;

  List<ChatConversation> get directs => _directs;
  List<ChatConversation> get rooms => _rooms;
  List<FavoriteItem> get favorites => _favorites;
  List<ChatMessage> get messages => _messages;
  List<RoomMember> get roomMembers => _roomMembers;
  Set<String> get onlineUserIds => _onlineUserIds;
  ConversationCrypto? get activeCrypto => _activeCrypto;

  ChatConversation? get activeConversation => findById(_selectedId);

  List<ChatConversation> get onlineDirects {
    final selfId = user.id.trim();
    return _directs.where((d) {
      final pid = (d.partnerId ?? '').trim();
      return pid.isNotEmpty &&
          pid != selfId &&
          _onlineUserIds.contains(pid) &&
          d.presence == UserPresence.online;
    }).toList();
  }

  int get totalUnreadMessagesCount =>
      _directs.fold<int>(0, (sum, item) => sum + item.unread) +
      _rooms.fold<int>(0, (sum, item) => sum + item.unread);

  bool get isCurrentUserRoomOwner =>
      _roomMembers.any((m) => m.id == user.id && m.role == 'Dono');

  bool get isCurrentUserRoomMod =>
      _roomMembers.any((m) => m.id == user.id && m.role == 'Mod');

  List<ChatConversation> get visibleItems {
    final query = _searchQuery.trim().toLowerCase();
    final List<ChatConversation> source;
    switch (_rosterFilter) {
      case ShellRosterFilter.all:
        source = [..._directs, ..._rooms];
        break;
      case ShellRosterFilter.directs:
        source = _directs;
        break;
      case ShellRosterFilter.rooms:
        source = _rooms;
        break;
    }
    if (query.isEmpty) {
      return source;
    }
    return source
        .where(
          (item) =>
              item.title.toLowerCase().contains(query) ||
              item.preview.toLowerCase().contains(query),
        )
        .toList();
  }

  void _safeNotify() {
    if (!_disposed) {
      notifyListeners();
    }
  }

  void init() {
    e2eeService.initIdentity(
      userId: user.id,
      chatClient: chatClient,
      apiUrl: apiUrl,
      token: token,
    );
    loadInitialData();
  }

  ChatConversation? findById(String? id) {
    if (id == null) return null;
    for (final item in [..._directs, ..._rooms]) {
      if (item.id == id) return item;
    }
    return null;
  }

  void setSearchQuery(String query) {
    if (_searchQuery == query) return;
    _searchQuery = query;
    _safeNotify();
  }

  void setNavSection(ShellNavSection section) {
    _navSection = section;
    _safeNotify();
  }

  void setRosterFilter(ShellRosterFilter filter) {
    _rosterFilter = filter;
    if (filter == ShellRosterFilter.directs) {
      _navSection = ShellNavSection.directs;
      _safeNotify();
      if (_directs.isNotEmpty) {
        selectConversation(_directs.first);
      }
      return;
    }
    if (filter == ShellRosterFilter.rooms) {
      _navSection = ShellNavSection.rooms;
      _safeNotify();
      if (_rooms.isNotEmpty) {
        selectConversation(_rooms.first);
      }
      return;
    }
    _safeNotify();
  }

  void selectDirectsTab() {
    _navSection = ShellNavSection.directs;
    _rosterFilter = ShellRosterFilter.directs;
    _safeNotify();
    if (_directs.isNotEmpty) {
      selectConversation(_directs.first);
    }
  }

  void selectRoomsTab() {
    _navSection = ShellNavSection.rooms;
    _rosterFilter = ShellRosterFilter.rooms;
    _safeNotify();
    if (_rooms.isNotEmpty) {
      selectConversation(_rooms.first);
    }
  }

  Future<List<ChatMessage>> _decryptDirectMessages(
    List<ChatMessage> list,
    ChatConversation conv,
  ) async {
    final peerId = conv.partnerId ?? '';
    if (conv.isRoom || peerId.isEmpty) {
      return list;
    }
    return Future.wait(
      list.map(
        (m) => E2eeService.isEncryptedContent(m.text)
            ? e2eeService.decryptMessage(
                message: m,
                userId: user.id,
                peerId: peerId,
                conversationId: conv.id,
                chatClient: chatClient,
                apiUrl: apiUrl,
                token: token,
              )
            : Future.value(m),
      ),
    );
  }

  Future<void> loadInitialData() async {
    _loadingLists = true;
    _statusError = null;
    _safeNotify();
    try {
      final results = await Future.wait([
        chatClient.listDirectConversations(apiUrl: apiUrl, token: token),
        chatClient.listRooms(apiUrl: apiUrl, token: token),
        chatClient.listFavorites(apiUrl: apiUrl, token: token),
        chatClient.listNotifications(apiUrl: apiUrl, token: token),
      ]);
      if (_disposed) return;

      final loadedDirects = results[0] as List<ChatConversation>;
      final loadedRooms = results[1] as List<ChatConversation>;
      final loadedFavorites = results[2] as List<FavoriteItem>;
      final loadedNotifications = results[3] as List<AppNotification>;

      String? initialSelected = _selectedId;
      if (initialSelected == null) {
        if (loadedDirects.isNotEmpty) {
          initialSelected = loadedDirects.first.id;
          _rosterFilter = ShellRosterFilter.directs;
          _navSection = ShellNavSection.directs;
        } else if (loadedRooms.isNotEmpty) {
          initialSelected = loadedRooms.first.id;
          _rosterFilter = ShellRosterFilter.rooms;
          _navSection = ShellNavSection.rooms;
        }
      }

      notificationsController.setNotifications(loadedNotifications);
      final selfId = user.id.trim();
      _directs = loadedDirects.map((d) {
        final pid = (d.partnerId ?? '').trim();
        final isOnline =
            pid.isNotEmpty && pid != selfId && _onlineUserIds.contains(pid);
        return d.copyWith(
          presence: isOnline ? UserPresence.online : UserPresence.offline,
          subtitle: isOnline ? 'Online agora' : 'Offline',
          isE2ee: false,
        );
      }).toList();
      _rooms = loadedRooms;
      _favorites = loadedFavorites;
      _selectedId = initialSelected;
      _loadingLists = false;
      _safeNotify();

      if (initialSelected != null) {
        await loadConversationDetails(initialSelected);
      }
      refreshAllDirectsE2ee(loadedDirects);
    } on AuthApiException catch (err) {
      if (_disposed) return;
      _loadingLists = false;
      _statusError = err.message;
      _safeNotify();
    } catch (_) {
      if (_disposed) return;
      _loadingLists = false;
      _statusError = 'Não foi possível carregar conversas.';
      _safeNotify();
    }
  }

  Future<void> refreshPeerE2ee(String peerId) async {
    if (peerId.isEmpty) return;
    final crypto = await e2eeService.getConversationCrypto(
      userId: user.id,
      peerId: peerId,
      chatClient: chatClient,
      apiUrl: apiUrl,
      token: token,
      refresh: true,
    );
    if (_disposed) return;
    _directs = _directs.map((d) {
      if (d.partnerId == peerId) {
        return d.copyWith(isE2ee: crypto != null);
      }
      return d;
    }).toList();
    final active = activeConversation;
    if (active != null && !active.isRoom && active.partnerId == peerId) {
      _activeCrypto = crypto;
    }
    _safeNotify();
  }

  Future<void> refreshAllDirectsE2ee(List<ChatConversation> directsList) async {
    for (final d in directsList) {
      final peerId = (d.partnerId ?? '').trim();
      ConversationCrypto? crypto;
      if (peerId.isNotEmpty) {
        crypto = await e2eeService.getConversationCrypto(
          userId: user.id,
          peerId: peerId,
          chatClient: chatClient,
          apiUrl: apiUrl,
          token: token,
          refresh: true,
        );
        if (_disposed) return;
      }
      final hasKey = crypto != null;
      _directs = _directs.map((item) {
        if (item.id == d.id) {
          return item.copyWith(isE2ee: hasKey);
        }
        return item;
      }).toList();
      if (_selectedId == d.id) {
        _activeCrypto = crypto;
      }
      _safeNotify();
    }
  }

  Future<void> loadConversationDetails(String conversationId) async {
    final active = findById(conversationId);
    if (active == null) return;

    if (active.isRoom) {
      realtimeClient.joinRoom(active.id, user.id);
    }

    _loadingMessages = true;
    _loadingOlderMessages = false;
    _hasMoreMessages = false;
    _nextCursor = null;
    _messages = [];
    _roomMembers = [];
    _roomOnlineUserIds = {};
    _activeCrypto = null;
    _safeNotify();

    try {
      if (active.isRoom) {
        final pageFuture = chatClient.listRoomMessagesPage(
          apiUrl: apiUrl,
          token: token,
          roomId: active.id,
          currentUserId: user.id,
        );
        final membersFuture = chatClient.listRoomMembers(
          apiUrl: apiUrl,
          token: token,
          roomId: active.id,
        );
        final results = await Future.wait([pageFuture, membersFuture]);
        if (_disposed || _selectedId != conversationId) return;
        final page = results[0] as MessageHistoryPage;
        _messages = page.messages;
        _hasMoreMessages = page.hasMore;
        _nextCursor = page.nextCursor;
        _roomMembers = _reconcileRoomMembers(results[1] as List<RoomMember>);
        _loadingMessages = false;
        _safeNotify();
      } else {
        final peerId = active.partnerId ?? '';
        final pageFuture = chatClient.listDirectMessagesPage(
          apiUrl: apiUrl,
          token: token,
          conversationId: active.id,
          currentUserId: user.id,
        );
        final cryptoFuture = peerId.isNotEmpty
            ? e2eeService.getConversationCrypto(
                userId: user.id,
                peerId: peerId,
                chatClient: chatClient,
                apiUrl: apiUrl,
                token: token,
              )
            : Future<ConversationCrypto?>.value(null);
        final results = await Future.wait([pageFuture, cryptoFuture]);
        final page = results[0] as MessageHistoryPage;
        final crypto = results[1] as ConversationCrypto?;
        final decryptedMessages = await _decryptDirectMessages(
          page.messages,
          active,
        );
        if (_disposed || _selectedId != conversationId) return;
        _activeCrypto = crypto;
        _messages = decryptedMessages;
        _hasMoreMessages = page.hasMore;
        _nextCursor = page.nextCursor;
        _loadingMessages = false;
        _directs = _directs.map((d) {
          if (d.id == conversationId) {
            return d.copyWith(isE2ee: crypto != null);
          }
          return d;
        }).toList();
        if (decryptedMessages.isNotEmpty) {
          final lastMsg = decryptedMessages.last;
          final nextTs = formatConversationRosterTimestamp(
            lastMsg.createdAt,
            active.timestamp,
          );
          _directs = _directs.map((d) {
            if (d.id == active.id) {
              return d.copyWith(timestamp: nextTs);
            }
            return d;
          }).toList();
        }
        _safeNotify();
      }
    } catch (_) {
      if (_disposed) return;
      _loadingMessages = false;
      _safeNotify();
    }
  }

  Future<void> loadOlderMessages() async {
    final active = activeConversation;
    if (active == null ||
        _loadingOlderMessages ||
        !_hasMoreMessages ||
        _nextCursor == null ||
        _nextCursor!.isEmpty) {
      return;
    }

    final targetId = active.id;
    _loadingOlderMessages = true;
    _safeNotify();
    try {
      final page = active.isRoom
          ? await chatClient.listRoomMessagesPage(
              apiUrl: apiUrl,
              token: token,
              roomId: active.id,
              currentUserId: user.id,
              before: _nextCursor,
            )
          : await chatClient.listDirectMessagesPage(
              apiUrl: apiUrl,
              token: token,
              conversationId: active.id,
              currentUserId: user.id,
              before: _nextCursor,
            );
      final decryptedOlder = active.isRoom
          ? page.messages
          : await _decryptDirectMessages(page.messages, active);
      if (_disposed || _selectedId != targetId) return;
      final existingIds =
          _messages.map((m) => m.id).where((id) => id.isNotEmpty).toSet();
      final older = decryptedOlder
          .where((m) => m.id.isEmpty || !existingIds.contains(m.id))
          .toList();
      _messages = [...older, ..._messages];
      _hasMoreMessages = page.hasMore;
      _nextCursor = page.nextCursor;
      _loadingOlderMessages = false;
      _safeNotify();
    } catch (_) {
      if (_disposed) return;
      _loadingOlderMessages = false;
      _safeNotify();
    }
  }

  Future<void> selectConversation(ChatConversation item) async {
    final prev = activeConversation;
    if (prev != null && prev.isRoom && prev.id != item.id) {
      realtimeClient.leaveRoom(prev.id, user.id);
    }
    _selectedId = item.id;
    _navSection =
        item.isRoom ? ShellNavSection.rooms : ShellNavSection.directs;
    if (item.isRoom) {
      _rooms = _rooms
          .map((r) => r.id == item.id ? r.copyWith(unread: 0) : r)
          .toList();
    } else {
      _directs = _directs
          .map((d) => d.id == item.id ? d.copyWith(unread: 0) : d)
          .toList();
    }
    _safeNotify();
    await loadConversationDetails(item.id);
  }

  Future<bool> sendMessage({
    required String text,
    String? imageUrl,
    Map<String, dynamic>? attachment,
  }) async {
    final active = activeConversation;
    if (active == null ||
        (text.isEmpty && imageUrl == null && attachment == null) ||
        _sending) {
      return false;
    }
    _sending = true;
    _safeNotify();
    try {
      final ChatMessage displaySent;
      if (active.isRoom) {
        displaySent = await chatClient.sendRoomMessage(
          apiUrl: apiUrl,
          token: token,
          roomId: active.id,
          currentUserId: user.id,
          content: text,
          imageUrl: imageUrl,
          attachment: attachment,
        );
      } else {
        final peerId = active.partnerId ?? '';
        final crypto = _activeCrypto ??
            (peerId.isNotEmpty
                ? await e2eeService.getConversationCrypto(
                    userId: user.id,
                    peerId: peerId,
                    chatClient: chatClient,
                    apiUrl: apiUrl,
                    token: token,
                  )
                : null);
        if (crypto != null) {
          final envelope = await e2eeService.encryptMessage(
            crypto: crypto,
            conversationId: active.id,
            text: text,
            imageUrl: imageUrl,
            attachment: attachment,
          );
          final sent = await chatClient.sendDirectMessage(
            apiUrl: apiUrl,
            token: token,
            conversationId: active.id,
            currentUserId: user.id,
            content: envelope,
          );
          if (_disposed) return true;
          _activeCrypto = crypto;
          displaySent = sent.copyWith(
            text: text,
            imageUrl: imageUrl,
            attachmentUrl: attachment?['url']?.toString(),
            fileName: attachment?['name']?.toString(),
            kind: imageUrl != null
                ? ChatBubbleKind.image
                : (attachment != null
                    ? ((attachment['type']?.toString() ?? '')
                            .startsWith('audio/')
                        ? ChatBubbleKind.audio
                        : ChatBubbleKind.attachment)
                    : ChatBubbleKind.text),
            isEncrypted: true,
            decryptFailed: false,
          );
        } else {
          displaySent = await chatClient.sendDirectMessage(
            apiUrl: apiUrl,
            token: token,
            conversationId: active.id,
            currentUserId: user.id,
            content: text,
            imageUrl: imageUrl,
            attachment: attachment,
          );
        }
      }
      if (_disposed) return true;
      final exists =
          _messages.any((m) => m.id.isNotEmpty && m.id == displaySent.id);
      if (!exists) {
        _messages = [..._messages, displaySent];
      }
      _sending = false;
      _safeNotify();
      return true;
    } catch (_) {
      if (_disposed) return false;
      _sending = false;
      _safeNotify();
      return false;
    }
  }

  void toggleMessageLike(ChatMessage msg) {
    final active = activeConversation;
    if (active == null || !active.isRoom || msg.id.isEmpty) return;
    final uid = user.id;
    _messages = _messages.map((m) {
      if (m.id != msg.id) return m;
      final next = List<String>.from(m.likes);
      if (next.contains(uid)) {
        next.remove(uid);
      } else {
        next.add(uid);
      }
      return m.copyWith(likes: next);
    }).toList();
    _safeNotify();
    realtimeClient.toggleLike(
      roomId: active.id,
      messageId: msg.id,
      userId: uid,
    );
  }

  void editMessage(ChatMessage msg, String newText) {
    final active = activeConversation;
    if (active == null || !active.isRoom || msg.id.isEmpty) return;
    _messages = _messages.map((m) {
      if (m.id == msg.id) {
        return m.copyWith(text: newText, isEdited: true);
      }
      return m;
    }).toList();
    _safeNotify();
    realtimeClient.editMessage(
      roomId: active.id,
      messageId: msg.id,
      content: newText,
    );
  }

  Future<String?> deleteRoomMessage(ChatMessage msg) async {
    try {
      await chatClient.deleteRoomMessage(
        apiUrl: apiUrl,
        token: token,
        messageId: msg.id,
      );
      if (_disposed) return null;
      _messages = _messages.where((m) => m.id != msg.id).toList();
      _safeNotify();
      return null;
    } on AuthApiException catch (err) {
      return err.message;
    } catch (_) {
      return 'Não foi possível excluir a mensagem.';
    }
  }

  Future<void> openDirectWithUser(String targetUserId) async {
    final conv = await chatClient.getOrCreateDirect(
      apiUrl: apiUrl,
      token: token,
      targetUserId: targetUserId,
    );
    if (_disposed) return;
    final exists = _directs.any((d) => d.id == conv.id);
    if (!exists) {
      _directs = [conv, ..._directs];
    }
    _rosterFilter = ShellRosterFilter.directs;
    _safeNotify();
    await selectConversation(conv);
  }

  Future<void> createRoom({
    required String name,
    required String description,
    required String category,
  }) async {
    final room = await chatClient.createRoom(
      apiUrl: apiUrl,
      token: token,
      name: name,
      description: description,
      category: category,
    );
    if (_disposed) return;
    _rooms = [room, ..._rooms];
    _rosterFilter = ShellRosterFilter.rooms;
    _navSection = ShellNavSection.rooms;
    _safeNotify();
    await selectConversation(room);
  }

  Future<String?> updateRoom(
    ChatConversation room, {
    required String name,
    String? description,
    String? category,
  }) async {
    try {
      final updated = await chatClient.updateRoom(
        apiUrl: apiUrl,
        token: token,
        roomId: room.id,
        name: name,
        description: description,
        category: category,
      );
      if (_disposed) return null;
      _rooms = _rooms.map((r) => r.id == room.id ? updated : r).toList();
      _safeNotify();
      return null;
    } catch (err) {
      return err.toString();
    }
  }

  Future<String?> deleteRoom(ChatConversation room) async {
    try {
      await chatClient.deleteRoom(
        apiUrl: apiUrl,
        token: token,
        roomId: room.id,
      );
      if (_disposed) return null;
      _rooms = _rooms.where((r) => r.id != room.id).toList();
      if (_selectedId == room.id) {
        _selectedId = _rooms.isNotEmpty
            ? _rooms.first.id
            : (_directs.isNotEmpty ? _directs.first.id : null);
      }
      _safeNotify();
      if (_selectedId != null) {
        await loadConversationDetails(_selectedId!);
      }
      return null;
    } catch (err) {
      return err.toString();
    }
  }

  Future<String?> toggleMemberModerator(RoomMember member) async {
    final active = activeConversation;
    if (active == null || !active.isRoom) return null;
    final nextRole = member.role == 'Mod' ? 'user' : 'moderator';
    try {
      await chatClient.updateMemberRole(
        apiUrl: apiUrl,
        token: token,
        roomId: active.id,
        userId: member.id,
        role: nextRole,
      );
      if (_disposed) return null;
      _roomMembers = _roomMembers.map((m) {
        if (m.id != member.id) return m;
        return RoomMember(
          id: m.id,
          name: m.name,
          presence: m.presence,
          avatarUrl: m.avatarUrl,
          role: nextRole == 'moderator' ? 'Mod' : null,
        );
      }).toList();
      _safeNotify();
      return null;
    } catch (err) {
      return err.toString();
    }
  }

  Future<String?> kickRoomMember(RoomMember member) async {
    final active = activeConversation;
    if (active == null || !active.isRoom) return null;
    try {
      await chatClient.kickMember(
        apiUrl: apiUrl,
        token: token,
        roomId: active.id,
        userId: member.id,
      );
      if (_disposed) return null;
      _roomMembers = _roomMembers.where((m) => m.id != member.id).toList();
      _safeNotify();
      return null;
    } catch (err) {
      return err.toString();
    }
  }

  bool isFavorited(ChatConversation conv) {
    final targetType = conv.isRoom ? 'room' : 'conversation';
    return _favorites.any(
      (f) => f.id == conv.id && f.itemType == targetType,
    );
  }

  Future<void> toggleFavorite(ChatConversation conv) async {
    final itemType = conv.isRoom ? 'room' : 'conversation';
    final already = isFavorited(conv);
    if (already) {
      _favorites = _favorites
          .where((f) => !(f.id == conv.id && f.itemType == itemType))
          .toList();
      _safeNotify();
      try {
        await chatClient.removeFavorite(
          apiUrl: apiUrl,
          token: token,
          itemType: itemType,
          itemId: conv.id,
        );
      } catch (_) {}
      return;
    }

    try {
      final created = await chatClient.addFavorite(
        apiUrl: apiUrl,
        token: token,
        itemType: itemType,
        itemId: conv.id,
        title: conv.title,
        content: conv.subtitle,
      );
      if (_disposed) return;
      _favorites = [created, ..._favorites];
      _safeNotify();
    } catch (_) {}
  }

  Future<void> removeFavoriteItem(FavoriteItem fav) async {
    _favorites = _favorites
        .where((f) => !(f.id == fav.id && f.itemType == fav.itemType))
        .toList();
    _safeNotify();
    try {
      await chatClient.removeFavorite(
        apiUrl: apiUrl,
        token: token,
        itemType: fav.itemType,
        itemId: fav.id,
      );
    } catch (_) {}
  }

  Future<void> openFavorite(FavoriteItem fav) async {
    final list = fav.isRoom ? _rooms : _directs;
    ChatConversation? match;
    for (final item in list) {
      if (item.id == fav.id) {
        match = item;
        break;
      }
    }
    if (match != null) {
      _rosterFilter =
          fav.isRoom ? ShellRosterFilter.rooms : ShellRosterFilter.directs;
      _safeNotify();
      await selectConversation(match);
    }
  }

  Future<void> openNotificationTarget(NotificationTarget target) async {
    if (target.kind == NotificationTargetKind.direct) {
      for (final d in _directs) {
        if (d.id == target.id) {
          _navSection = ShellNavSection.directs;
          _rosterFilter = ShellRosterFilter.directs;
          _safeNotify();
          await selectConversation(d);
          return;
        }
      }
    } else {
      for (final r in _rooms) {
        if (r.id == target.id) {
          _navSection = ShellNavSection.rooms;
          _rosterFilter = ShellRosterFilter.rooms;
          _safeNotify();
          await selectConversation(r);
          return;
        }
      }
    }
  }

  bool canDeleteMessage(ChatMessage msg, ChatConversation active) {
    if (!active.isRoom || msg.id.isEmpty) return false;
    if (msg.isSent) return true;
    for (final m in _roomMembers) {
      if (m.id == user.id && (m.role == 'Dono' || m.role == 'Mod')) {
        return true;
      }
    }
    return false;
  }

  bool canEditMessage(ChatMessage msg, ChatConversation active) {
    return msg.isSent &&
        active.isRoom &&
        msg.id.isNotEmpty &&
        msg.kind == ChatBubbleKind.text;
  }

  String resolveMessageSenderName(ChatMessage msg) {
    if (msg.isSent) {
      return 'Você';
    }
    if (msg.senderName.isNotEmpty && msg.senderName != 'Usuário') {
      return msg.senderName;
    }
    for (final m in _roomMembers) {
      if (m.id.isNotEmpty && m.id == msg.senderId) {
        return m.name;
      }
    }
    for (final d in _directs) {
      if (d.partnerId != null && d.partnerId == msg.senderId) {
        return d.title;
      }
    }
    final active = activeConversation;
    if (active != null && !active.isRoom) {
      return active.title;
    }
    return msg.senderName;
  }

  String? resolveMessageAvatarUrl(ChatMessage msg) {
    if (msg.isSent) {
      return user.avatarUrl;
    }
    if (msg.senderAvatarUrl != null && msg.senderAvatarUrl!.isNotEmpty) {
      return msg.senderAvatarUrl;
    }
    for (final m in _roomMembers) {
      if (m.id.isNotEmpty && m.id == msg.senderId && m.avatarUrl != null) {
        return m.avatarUrl;
      }
    }
    for (final d in _directs) {
      if (d.partnerId != null &&
          d.partnerId == msg.senderId &&
          d.avatarUrl != null) {
        return d.avatarUrl;
      }
    }
    final active = activeConversation;
    if (active != null && !active.isRoom) {
      return active.avatarUrl;
    }
    return null;
  }

  UserPresence resolveMessagePresence(
    ChatMessage msg,
    UserPresence myPresence,
  ) {
    if (msg.isSent) return myPresence;
    if (msg.senderId.isNotEmpty && _onlineUserIds.contains(msg.senderId)) {
      return UserPresence.online;
    }
    for (final m in _roomMembers) {
      if (m.id == msg.senderId) return m.presence;
    }
    final active = activeConversation;
    if (active != null && !active.isRoom) {
      return active.presence ?? UserPresence.offline;
    }
    return UserPresence.offline;
  }

  List<RoomMember> _reconcileRoomMembers(List<RoomMember> members) {
    final selfId = user.id.trim();
    final avatarByUserId = <String, String>{};
    if (selfId.isNotEmpty &&
        user.avatarUrl != null &&
        user.avatarUrl!.trim().isNotEmpty) {
      avatarByUserId[selfId] = user.avatarUrl!.trim();
    }
    for (final d in _directs) {
      final pid = (d.partnerId ?? '').trim();
      final avatar = d.avatarUrl?.trim();
      if (pid.isNotEmpty && avatar != null && avatar.isNotEmpty) {
        avatarByUserId.putIfAbsent(pid, () => avatar);
      }
    }
    for (final msg in _messages) {
      final sid = msg.senderId.trim();
      final avatar = msg.senderAvatarUrl?.trim();
      if (sid.isNotEmpty && avatar != null && avatar.isNotEmpty) {
        avatarByUserId.putIfAbsent(sid, () => avatar);
      }
    }
    return members.map((m) {
      final mid = m.id.trim();
      final isOnline = (mid.isNotEmpty && mid == selfId) ||
          _onlineUserIds.contains(mid) ||
          _roomOnlineUserIds.contains(mid);
      final currentAvatar = m.avatarUrl?.trim();
      final resolvedAvatar =
          (currentAvatar != null && currentAvatar.isNotEmpty)
              ? currentAvatar
              : avatarByUserId[mid];
      return m.copyWith(
        presence: isOnline ? UserPresence.online : UserPresence.offline,
        avatarUrl: resolvedAvatar,
      );
    }).toList();
  }

  void handleOnlineUsers(List<String> ids) {
    if (_disposed) return;
    final selfId = user.id.trim();
    _onlineUserIds = ids
        .map((e) => e.toString().trim())
        .where((e) => e.isNotEmpty)
        .toSet();
    _directs = _directs.map((d) {
      final pid = (d.partnerId ?? '').trim();
      final isOnline =
          pid.isNotEmpty && pid != selfId && _onlineUserIds.contains(pid);
      return d.copyWith(
        presence: isOnline ? UserPresence.online : UserPresence.offline,
        subtitle: isOnline ? 'Online agora' : 'Offline',
      );
    }).toList();
    if (_roomMembers.isNotEmpty) {
      _roomMembers = _reconcileRoomMembers(_roomMembers);
    }
    _safeNotify();
  }

  void handleIncomingMessage(Map<String, dynamic> payload) {
    if (_disposed) return;
    final roomId = (payload['room'] ?? payload['roomId'] ?? '').toString();
    final convId = (payload['conversationId'] ?? '').toString();
    final incoming = ChatMessage.fromJson(
      payload,
      currentUserId: user.id,
    );
    final active = activeConversation;
    final isForActive = active != null &&
        ((active.isRoom && roomId == active.id) ||
            (!active.isRoom && convId == active.id));
    if (isForActive) {
      final alreadyExists = _messages.any(
        (m) => m.id.isNotEmpty && m.id == incoming.id,
      );
      if (!alreadyExists) {
        if (!active.isRoom &&
            E2eeService.isEncryptedContent(incoming.text) &&
            (active.partnerId ?? '').isNotEmpty) {
          e2eeService
              .decryptMessage(
                message: incoming,
                userId: user.id,
                peerId: active.partnerId!,
                conversationId: active.id,
                chatClient: chatClient,
                apiUrl: apiUrl,
                token: token,
              )
              .then((decrypted) {
            if (_disposed || _selectedId != active.id) return;
            final existsAfter = _messages.any(
              (m) => m.id.isNotEmpty && m.id == decrypted.id,
            );
            if (!existsAfter) {
              _messages = [..._messages, decrypted];
              _safeNotify();
            }
            if (!decrypted.decryptFailed) {
              refreshPeerE2ee(active.partnerId!);
            }
          });
        } else {
          _messages = [..._messages, incoming];
          _safeNotify();
        }
      }
      return;
    }
    if (incoming.isSent) return;
    final previewText = E2eeService.isEncryptedContent(incoming.text)
        ? '🔒 Mensagem criptografada'
        : (incoming.text.isNotEmpty
            ? incoming.text
            : (incoming.imageUrl != null
                ? 'Enviou uma imagem'
                : 'Enviou um anexo'));
    final timeText = incoming.formattedTime.isNotEmpty
        ? incoming.formattedTime
        : 'Agora';
    if (roomId.isNotEmpty) {
      _rooms = _rooms.map((r) {
        if (r.id == roomId) {
          return r.copyWith(
            unread: r.unread + 1,
            preview: previewText,
            timestamp: timeText,
          );
        }
        return r;
      }).toList();
    } else if (convId.isNotEmpty) {
      _directs = _directs.map((d) {
        if (d.id == convId) {
          return d.copyWith(
            unread: d.unread + 1,
            preview: previewText,
            timestamp: timeText,
          );
        }
        return d;
      }).toList();
    }
    _safeNotify();
  }

  void handleMessageDeleted(String messageId) {
    if (_disposed) return;
    _messages = _messages.where((m) => m.id != messageId).toList();
    _safeNotify();
  }

  void handleMessageEdited(String messageId, String newContent) {
    if (_disposed) return;
    _messages = _messages.map((m) {
      if (m.id == messageId) {
        return m.copyWith(text: newContent, isEdited: true);
      }
      return m;
    }).toList();
    _safeNotify();
  }

  void handleLikeToggled(String messageId, String likerId) {
    if (_disposed) return;
    _messages = _messages.map((m) {
      if (m.id != messageId) return m;
      final updatedLikes = List<String>.from(m.likes);
      if (updatedLikes.contains(likerId)) {
        updatedLikes.remove(likerId);
      } else {
        updatedLikes.add(likerId);
      }
      return m.copyWith(likes: updatedLikes);
    }).toList();
    _safeNotify();
  }

  void handleRoomPresenceUpdated(
    String roomId,
    List<String> onlineIds,
    int onlineCount,
  ) {
    if (_disposed) return;
    final active = activeConversation;
    if (active == null || !active.isRoom || active.id != roomId) return;
    _roomOnlineUserIds = onlineIds
        .map((e) => e.toString().trim())
        .where((e) => e.isNotEmpty)
        .toSet();
    _roomMembers = _reconcileRoomMembers(_roomMembers);
    _safeNotify();
  }

  void handleUserPresenceChanged(String uid, bool isOnline) {
    if (_disposed) return;
    final cleanUid = uid.trim();
    final selfId = user.id.trim();
    if (cleanUid.isEmpty || cleanUid == selfId) return;
    if (isOnline) {
      _onlineUserIds.add(cleanUid);
    } else {
      _onlineUserIds.remove(cleanUid);
      _roomOnlineUserIds.remove(cleanUid);
    }
    _directs = _directs.map((d) {
      if ((d.partnerId ?? '').trim() == cleanUid) {
        return d.copyWith(
          presence: isOnline ? UserPresence.online : UserPresence.offline,
          subtitle: isOnline ? 'Online agora' : 'Offline',
        );
      }
      return d;
    }).toList();
    if (_roomMembers.isNotEmpty) {
      _roomMembers = _reconcileRoomMembers(_roomMembers);
    }
    _safeNotify();
    if (isOnline) {
      refreshPeerE2ee(cleanUid);
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
