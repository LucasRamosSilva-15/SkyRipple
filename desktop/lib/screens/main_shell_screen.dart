import 'package:material_ui/material_ui.dart';
import '../controllers/media_controller.dart';
import '../controllers/notifications_controller.dart';
import '../models/chat_models.dart';
import '../models/user_session.dart';
import '../services/audio_service.dart';
import '../services/auth_service.dart';
import '../services/chat_service.dart';
import '../services/e2ee_service.dart';
import '../services/realtime_service.dart';
import '../theme/skyripple_theme.dart';
import '../widgets/aero_button.dart';
import '../widgets/chat/chat_composer.dart';
import '../widgets/chat/chat_header.dart';
import '../widgets/chat/message_row.dart';
import '../widgets/chat_bubble.dart';
import '../widgets/modals/create_room_dialog.dart';
import '../widgets/modals/edit_message_dialog.dart';
import '../widgets/modals/manage_room_dialog.dart';
import '../widgets/modals/new_direct_dialog.dart';
import '../widgets/modals/notifications_dialog.dart';
import '../widgets/modals/report_message_dialog.dart';
import '../widgets/modals/sender_profile_dialog.dart';
import '../widgets/modals/settings_profile_dialog.dart';
import '../widgets/shell/context_inspector.dart';
import '../widgets/shell/favorites_stage.dart';
import '../widgets/shell/left_rail.dart';
import '../widgets/shell/roster_panel.dart';
import '../widgets/user_avatar.dart';

enum _NavSection {
  directs,
  rooms,
  favorites,
}

enum _RosterFilter {
  all,
  directs,
  rooms,
}

class MainShellScreen extends StatefulWidget {
  const MainShellScreen({
    super.key,
    required this.user,
    required this.token,
    required this.apiUrl,
    required this.chatClient,
    required this.realtimeClient,
    required this.isDark,
    required this.accent,
    required this.initialPresence,
    this.initialBio = DesktopPreferences.defaultBio,
    required this.onThemeChanged,
    required this.onAccentChanged,
    required this.onPresenceChanged,
    this.onProfileSaved,
    required this.onSignOut,
    this.e2eeService,
    this.audioService,
  });

  final SkyRippleUser user;
  final String token;
  final String apiUrl;
  final ChatApiClient chatClient;
  final RealtimeClient realtimeClient;
  final bool isDark;
  final SkyRippleAccent accent;
  final UserPresence initialPresence;
  final String initialBio;
  final ValueChanged<bool> onThemeChanged;
  final ValueChanged<SkyRippleAccent> onAccentChanged;
  final ValueChanged<UserPresence> onPresenceChanged;
  final Future<void> Function({
    required String name,
    required String bio,
    String? avatarUrl,
  })? onProfileSaved;
  final VoidCallback onSignOut;
  final E2eeService? e2eeService;
  final AudioService? audioService;

  @override
  State<MainShellScreen> createState() => _MainShellScreenState();
}

class _MainShellScreenState extends State<MainShellScreen> {
  _NavSection _navSection = _NavSection.directs;
  _RosterFilter _rosterFilter = _RosterFilter.directs;
  String? _selectedId;
  bool _showInspector = true;
  bool _loadingLists = true;
  bool _loadingMessages = false;
  bool _loadingOlderMessages = false;
  bool _hasMoreMessages = false;
  String? _nextCursor;
  bool _sending = false;
  String? _statusError;

  late UserPresence _myPresence;
  late String _displayName;
  String _bio = 'Construindo ideias para conectar pessoas';

  List<ChatConversation> _directs = [];
  List<ChatConversation> _rooms = [];
  List<FavoriteItem> _favorites = [];
  List<ChatMessage> _messages = [];
  List<RoomMember> _roomMembers = [];
  Set<String> _onlineUserIds = {};
  late final E2eeService _e2ee;
  ConversationCrypto? _activeCrypto;
  late final NotificationsController _notificationsController;
  late final MediaController _mediaController;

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
            ? _e2ee.decryptMessage(
                message: m,
                userId: widget.user.id,
                peerId: peerId,
                conversationId: conv.id,
                chatClient: widget.chatClient,
                apiUrl: widget.apiUrl,
                token: widget.token,
              )
            : Future.value(m),
      ),
    );
  }

  int get _totalUnreadMessagesCount =>
      _directs.fold<int>(0, (sum, item) => sum + item.unread) +
      _rooms.fold<int>(0, (sum, item) => sum + item.unread);

  void _openNotificationLink(String? link) {
    final target = _notificationsController.resolveNotificationTarget(link);
    if (target == null) return;
    if (target.kind == NotificationTargetKind.direct) {
      for (final d in _directs) {
        if (d.id == target.id) {
          setState(() {
            _navSection = _NavSection.directs;
            _rosterFilter = _RosterFilter.directs;
          });
          _selectConversation(d);
          return;
        }
      }
    } else {
      for (final r in _rooms) {
        if (r.id == target.id) {
          setState(() {
            _navSection = _NavSection.rooms;
            _rosterFilter = _RosterFilter.rooms;
          });
          _selectConversation(r);
          return;
        }
      }
    }
  }

  Future<void> _openNotificationsDialog() async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => ListenableBuilder(
        listenable: _notificationsController,
        builder: (_, _) => NotificationsDialog(
          getNotifications: () => _notificationsController.items,
          onMarkAllRead: _notificationsController.markAllRead,
          onClearAll: _notificationsController.clearAll,
          onTapItem: (item) async {
            await _notificationsController.markRead(item);
            if (item.link != null &&
                item.link!.trim().isNotEmpty &&
                dialogContext.mounted) {
              Navigator.of(dialogContext).pop();
              _openNotificationLink(item.link);
            }
          },
        ),
      ),
    );
  }

  final _searchController = TextEditingController();
  final _composerController = TextEditingController();
  final _messagesScrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _e2ee = widget.e2eeService ?? E2eeService();
    _notificationsController = NotificationsController(
      chatClient: widget.chatClient,
      apiUrl: widget.apiUrl,
      token: widget.token,
    );
    _mediaController = MediaController(
      audioService: widget.audioService ?? SystemAudioService(),
    );
    _myPresence = widget.initialPresence;
    _displayName = widget.user.name;
    _bio = widget.initialBio;
    _messagesScrollController.addListener(_onMessagesScroll);
    _e2ee.initIdentity(
      userId: widget.user.id,
      chatClient: widget.chatClient,
      apiUrl: widget.apiUrl,
      token: widget.token,
    );
    _connectRealtime();
    _loadInitialData();
  }

  void _onMessagesScroll() {
    if (!_messagesScrollController.hasClients) return;
    if (_messagesScrollController.position.pixels <= 80) {
      _loadOlderMessages();
    }
  }

  void _connectRealtime() {
    widget.realtimeClient.connect(
      apiUrl: widget.apiUrl,
      token: widget.token,
      userId: widget.user.id,
      onOnlineUsers: (ids) {
        if (!mounted) return;
        setState(() {
          _onlineUserIds = ids.map((e) => e.toString()).toSet();
          _directs = _directs.map((d) {
            final isOnline =
                d.partnerId != null && _onlineUserIds.contains(d.partnerId);
            return d.copyWith(
              presence: isOnline ? UserPresence.online : UserPresence.offline,
              subtitle: isOnline ? 'Online agora' : 'Offline',
            );
          }).toList();
        });
      },
      onMessage: (payload) {
        if (!mounted) return;
        final roomId = (payload['room'] ?? payload['roomId'] ?? '').toString();
        final convId = (payload['conversationId'] ?? '').toString();
        final incoming = ChatMessage.fromJson(
          payload,
          currentUserId: widget.user.id,
        );
        final active = _activeConversation;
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
              _e2ee
                  .decryptMessage(
                    message: incoming,
                    userId: widget.user.id,
                    peerId: active.partnerId!,
                    conversationId: active.id,
                    chatClient: widget.chatClient,
                    apiUrl: widget.apiUrl,
                    token: widget.token,
                  )
                  .then((decrypted) {
                if (!mounted || _selectedId != active.id) return;
                final existsAfter = _messages.any(
                  (m) => m.id.isNotEmpty && m.id == decrypted.id,
                );
                if (!existsAfter) {
                  setState(() => _messages = [..._messages, decrypted]);
                }
                if (!decrypted.decryptFailed) {
                  _refreshPeerE2ee(active.partnerId!);
                }
              });
            } else {
              setState(() => _messages = [..._messages, incoming]);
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
        setState(() {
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
        });
      },
      onMessageDeleted: (messageId) {
        if (!mounted) return;
        setState(() {
          _messages = _messages.where((m) => m.id != messageId).toList();
        });
      },
      onMessageEdited: (messageId, newContent) {
        if (!mounted) return;
        setState(() {
          _messages = _messages.map((m) {
            if (m.id == messageId) {
              return m.copyWith(text: newContent, isEdited: true);
            }
            return m;
          }).toList();
        });
      },
      onLikeToggled: (messageId, likerId) {
        if (!mounted) return;
        setState(() {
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
        });
      },
      onRoomPresenceUpdated: (roomId, onlineUserIds, onlineCount) {
        if (!mounted) return;
        final active = _activeConversation;
        if (active == null || !active.isRoom || active.id != roomId) return;
        final onlineSet = onlineUserIds.toSet();
        setState(() {
          _roomMembers = _roomMembers.map((m) {
            final isOnline = onlineSet.contains(m.id);
            return m.copyWith(
              presence: isOnline ? UserPresence.online : UserPresence.offline,
            );
          }).toList();
        });
      },
      onUserPresenceChanged: (uid, isOnline) {
        if (!mounted) return;
        setState(() {
          if (isOnline) {
            _onlineUserIds.add(uid);
          } else {
            _onlineUserIds.remove(uid);
          }
          _directs = _directs.map((d) {
            if (d.partnerId == uid) {
              return d.copyWith(
                presence: isOnline ? UserPresence.online : UserPresence.offline,
                subtitle: isOnline ? 'Online agora' : 'Offline',
              );
            }
            return d;
          }).toList();
        });
        if (isOnline) {
          _refreshPeerE2ee(uid);
        }
      },
      onNotification: (payload) {
        if (!mounted) return;
        _notificationsController.handleIncomingNotification(payload);
      },
    );
  }

  Future<void> _loadInitialData() async {
    setState(() {
      _loadingLists = true;
      _statusError = null;
    });
    try {
      final results = await Future.wait([
        widget.chatClient.listDirectConversations(
          apiUrl: widget.apiUrl,
          token: widget.token,
        ),
        widget.chatClient.listRooms(
          apiUrl: widget.apiUrl,
          token: widget.token,
        ),
        widget.chatClient.listFavorites(
          apiUrl: widget.apiUrl,
          token: widget.token,
        ),
        widget.chatClient.listNotifications(
          apiUrl: widget.apiUrl,
          token: widget.token,
        ),
      ]);
      if (!mounted) return;
      final loadedDirects = results[0] as List<ChatConversation>;
      final loadedRooms = results[1] as List<ChatConversation>;
      final loadedFavorites = results[2] as List<FavoriteItem>;
      final loadedNotifications = results[3] as List<AppNotification>;

      String? initialSelected = _selectedId;
      if (initialSelected == null) {
        if (loadedDirects.isNotEmpty) {
          initialSelected = loadedDirects.first.id;
          _rosterFilter = _RosterFilter.directs;
          _navSection = _NavSection.directs;
        } else if (loadedRooms.isNotEmpty) {
          initialSelected = loadedRooms.first.id;
          _rosterFilter = _RosterFilter.rooms;
          _navSection = _NavSection.rooms;
        }
      }

      _notificationsController.setNotifications(loadedNotifications);
      setState(() {
        _directs = loadedDirects;
        _rooms = loadedRooms;
        _favorites = loadedFavorites;
        _selectedId = initialSelected;
        _loadingLists = false;
      });

      if (initialSelected != null) {
        await _loadConversationDetails(initialSelected);
      }
      _refreshAllDirectsE2ee(loadedDirects);
    } on AuthApiException catch (err) {
      if (!mounted) return;
      setState(() {
        _loadingLists = false;
        _statusError = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadingLists = false;
        _statusError = 'Não foi possível carregar conversas.';
      });
    }
  }

  Future<void> _refreshPeerE2ee(String peerId) async {
    if (peerId.isEmpty) return;
    final crypto = await _e2ee.getConversationCrypto(
      userId: widget.user.id,
      peerId: peerId,
      chatClient: widget.chatClient,
      apiUrl: widget.apiUrl,
      token: widget.token,
      refresh: true,
    );
    if (!mounted) return;
    setState(() {
      _directs = _directs.map((d) {
        if (d.partnerId == peerId) {
          return d.copyWith(isE2ee: crypto != null);
        }
        return d;
      }).toList();
      final active = _activeConversation;
      if (active != null && !active.isRoom && active.partnerId == peerId) {
        _activeCrypto = crypto;
      }
    });
  }

  Future<void> _refreshAllDirectsE2ee(List<ChatConversation> directs) async {
    for (final d in directs) {
      final peerId = d.partnerId ?? '';
      if (peerId.isEmpty) continue;
      final crypto = await _e2ee.getConversationCrypto(
        userId: widget.user.id,
        peerId: peerId,
        chatClient: widget.chatClient,
        apiUrl: widget.apiUrl,
        token: widget.token,
      );
      if (!mounted) return;
      final hasKey = crypto != null;
      setState(() {
        _directs = _directs.map((item) {
          if (item.id == d.id) {
            return item.copyWith(isE2ee: hasKey);
          }
          return item;
        }).toList();
        if (_selectedId == d.id) {
          _activeCrypto = crypto;
        }
      });
    }
  }

  Future<void> _loadConversationDetails(String conversationId) async {
    final active = _findById(conversationId);
    if (active == null) return;

    if (active.isRoom) {
      widget.realtimeClient.joinRoom(active.id, widget.user.id);
    }

    setState(() {
      _loadingMessages = true;
      _loadingOlderMessages = false;
      _hasMoreMessages = false;
      _nextCursor = null;
      _messages = [];
      _roomMembers = [];
      _activeCrypto = null;
    });

    try {
      if (active.isRoom) {
        final pageFuture = widget.chatClient.listRoomMessagesPage(
          apiUrl: widget.apiUrl,
          token: widget.token,
          roomId: active.id,
          currentUserId: widget.user.id,
        );
        final membersFuture = widget.chatClient.listRoomMembers(
          apiUrl: widget.apiUrl,
          token: widget.token,
          roomId: active.id,
        );
        final results = await Future.wait([pageFuture, membersFuture]);
        if (!mounted || _selectedId != conversationId) return;
        final page = results[0] as MessageHistoryPage;
        setState(() {
          _messages = page.messages;
          _hasMoreMessages = page.hasMore;
          _nextCursor = page.nextCursor;
          _roomMembers = results[1] as List<RoomMember>;
          _loadingMessages = false;
        });
      } else {
        final peerId = active.partnerId ?? '';
        final pageFuture = widget.chatClient.listDirectMessagesPage(
          apiUrl: widget.apiUrl,
          token: widget.token,
          conversationId: active.id,
          currentUserId: widget.user.id,
        );
        final cryptoFuture = peerId.isNotEmpty
            ? _e2ee.getConversationCrypto(
                userId: widget.user.id,
                peerId: peerId,
                chatClient: widget.chatClient,
                apiUrl: widget.apiUrl,
                token: widget.token,
              )
            : Future<ConversationCrypto?>.value(null);
        final results = await Future.wait([pageFuture, cryptoFuture]);
        final page = results[0] as MessageHistoryPage;
        final crypto = results[1] as ConversationCrypto?;
        final decryptedMessages = await _decryptDirectMessages(
          page.messages,
          active,
        );
        if (!mounted || _selectedId != conversationId) return;
        setState(() {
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
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingMessages = false);
    }
  }

  Future<void> _loadOlderMessages() async {
    final active = _activeConversation;
    if (active == null ||
        _loadingOlderMessages ||
        !_hasMoreMessages ||
        _nextCursor == null ||
        _nextCursor!.isEmpty) {
      return;
    }

    final targetId = active.id;
    setState(() => _loadingOlderMessages = true);
    try {
      final page = active.isRoom
          ? await widget.chatClient.listRoomMessagesPage(
              apiUrl: widget.apiUrl,
              token: widget.token,
              roomId: active.id,
              currentUserId: widget.user.id,
              before: _nextCursor,
            )
          : await widget.chatClient.listDirectMessagesPage(
              apiUrl: widget.apiUrl,
              token: widget.token,
              conversationId: active.id,
              currentUserId: widget.user.id,
              before: _nextCursor,
            );
      final decryptedOlder = active.isRoom
          ? page.messages
          : await _decryptDirectMessages(page.messages, active);
      if (!mounted || _selectedId != targetId) return;
      final existingIds =
          _messages.map((m) => m.id).where((id) => id.isNotEmpty).toSet();
      final older = decryptedOlder
          .where((m) => m.id.isEmpty || !existingIds.contains(m.id))
          .toList();
      setState(() {
        _messages = [...older, ..._messages];
        _hasMoreMessages = page.hasMore;
        _nextCursor = page.nextCursor;
        _loadingOlderMessages = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingOlderMessages = false);
    }
  }

  Future<void> _selectConversation(ChatConversation item) async {
    final prev = _activeConversation;
    if (prev != null && prev.isRoom && prev.id != item.id) {
      widget.realtimeClient.leaveRoom(prev.id, widget.user.id);
    }
    setState(() {
      _selectedId = item.id;
      _navSection = item.isRoom ? _NavSection.rooms : _NavSection.directs;
      if (item.isRoom) {
        _rooms = _rooms
            .map((r) => r.id == item.id ? r.copyWith(unread: 0) : r)
            .toList();
      } else {
        _directs = _directs
            .map((d) => d.id == item.id ? d.copyWith(unread: 0) : d)
            .toList();
      }
    });
    await _loadConversationDetails(item.id);
  }

  @override
  void dispose() {
    _notificationsController.dispose();
    _mediaController.dispose();
    widget.realtimeClient.dispose();
    _messagesScrollController.removeListener(_onMessagesScroll);
    _messagesScrollController.dispose();
    _searchController.dispose();
    _composerController.dispose();
    super.dispose();
  }

  Future<void> _startAudioRecording() async {
    if (_sending || _mediaController.isRecordingAudio) return;
    final error = await _mediaController.startRecording();
    if (error != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error)),
      );
    }
  }

  Future<void> _cancelAudioRecording() async {
    await _mediaController.cancelRecording();
  }

  Future<void> _stopAndSendAudioRecording() async {
    final result = await _mediaController.stopAndBuildAudioAttachment();
    if (!mounted) return;
    if (result.error != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(result.error!)),
      );
      return;
    }
    if (result.attachment != null) {
      await _sendMessage();
    }
  }

  Future<void> _toggleAudioPlayback(ChatMessage msg) async {
    final error = await _mediaController.togglePlayback(msg);
    if (error != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error)),
      );
    }
  }

  ChatConversation? _findById(String? id) {
    if (id == null) return null;
    for (final item in [..._directs, ..._rooms]) {
      if (item.id == id) return item;
    }
    return null;
  }

  ChatConversation? get _activeConversation => _findById(_selectedId);

  List<ChatConversation> get _visibleItems {
    final query = _searchController.text.trim().toLowerCase();
    final List<ChatConversation> source;
    switch (_rosterFilter) {
      case _RosterFilter.all:
        source = [..._directs, ..._rooms];
        break;
      case _RosterFilter.directs:
        source = _directs;
        break;
      case _RosterFilter.rooms:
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

  Future<void> _pickAttachment() async {
    final error = await _mediaController.pickAttachment();
    if (error != null && mounted) {
      _showNotice(error);
    }
  }

  void _showNotice(String message) {
    if (!mounted) return;
    showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (ctx) {
        final theme = SkyRippleTheme.of(ctx);
        return Dialog(
          backgroundColor: theme.panelSurface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: BorderSide(color: theme.borderSubtle),
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    message,
                    style: TextStyle(color: theme.textPrimary, fontSize: 13.5),
                  ),
                  const SizedBox(height: 14),
                  Align(
                    alignment: Alignment.centerRight,
                    child: AeroButton(
                      label: 'OK',
                      height: 34,
                      onPressed: () => Navigator.of(ctx).pop(),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  bool _canDeleteMessage(ChatMessage msg, ChatConversation active) {
    if (!active.isRoom || msg.id.isEmpty) return false;
    if (msg.isSent) return true;
    for (final m in _roomMembers) {
      if (m.id == widget.user.id && (m.role == 'Dono' || m.role == 'Mod')) {
        return true;
      }
    }
    return false;
  }

  bool _canEditMessage(ChatMessage msg, ChatConversation active) {
    return msg.isSent &&
        active.isRoom &&
        msg.id.isNotEmpty &&
        msg.kind == ChatBubbleKind.text;
  }

  bool get _isCurrentUserRoomOwner =>
      _roomMembers.any((m) => m.id == widget.user.id && m.role == 'Dono');

  bool get _isCurrentUserRoomMod =>
      _roomMembers.any((m) => m.id == widget.user.id && m.role == 'Mod');

  Future<void> _openManageRoomDialog(ChatConversation room) async {
    final cleanName =
        room.title.startsWith('# ') ? room.title.substring(2) : room.title;
    final parts = room.subtitle.split(' • ');
    final initialDesc = parts.length > 1 ? parts.sublist(1).join(' • ') : '';
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => ManageRoomDialog(
        initialName: cleanName,
        initialDescription: initialDesc,
      ),
    );
    if (result == null || !mounted) return;
    if (result['action'] == 'delete') {
      try {
        await widget.chatClient.deleteRoom(
          apiUrl: widget.apiUrl,
          token: widget.token,
          roomId: room.id,
        );
        if (!mounted) return;
        setState(() {
          _rooms = _rooms.where((r) => r.id != room.id).toList();
          if (_selectedId == room.id) {
            _selectedId = _rooms.isNotEmpty
                ? _rooms.first.id
                : (_directs.isNotEmpty ? _directs.first.id : null);
          }
        });
        if (_selectedId != null) {
          await _loadConversationDetails(_selectedId!);
        }
      } catch (err) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(err.toString())),
        );
      }
      return;
    }
    if (result['action'] == 'save') {
      try {
        final updated = await widget.chatClient.updateRoom(
          apiUrl: widget.apiUrl,
          token: widget.token,
          roomId: room.id,
          name: result['name'] as String,
          description: result['description'] as String?,
          category: result['category'] as String?,
        );
        if (!mounted) return;
        setState(() {
          _rooms = _rooms.map((r) => r.id == room.id ? updated : r).toList();
        });
      } catch (err) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(err.toString())),
        );
      }
    }
  }

  Future<void> _openReportMessageDialog(ChatMessage msg) async {
    final reason = await showDialog<String>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => const ReportMessageDialog(),
    );
    if (reason == null || reason.trim().isEmpty || !mounted) return;
    try {
      await widget.chatClient.reportMessage(
        apiUrl: widget.apiUrl,
        token: widget.token,
        messageId: msg.id,
        reason: reason.trim(),
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Denúncia enviada. Obrigado por ajudar a manter a comunidade segura.',
          ),
        ),
      );
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString())),
      );
    }
  }

  Future<void> _toggleMemberModerator(RoomMember member) async {
    final active = _activeConversation;
    if (active == null || !active.isRoom) return;
    final nextRole = member.role == 'Mod' ? 'user' : 'moderator';
    try {
      await widget.chatClient.updateMemberRole(
        apiUrl: widget.apiUrl,
        token: widget.token,
        roomId: active.id,
        userId: member.id,
        role: nextRole,
      );
      if (!mounted) return;
      setState(() {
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
      });
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString())),
      );
    }
  }

  Future<void> _kickRoomMember(RoomMember member) async {
    final active = _activeConversation;
    if (active == null || !active.isRoom) return;
    try {
      await widget.chatClient.kickMember(
        apiUrl: widget.apiUrl,
        token: widget.token,
        roomId: active.id,
        userId: member.id,
      );
      if (!mounted) return;
      setState(() {
        _roomMembers = _roomMembers.where((m) => m.id != member.id).toList();
      });
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString())),
      );
    }
  }

  void _toggleMessageLike(ChatMessage msg) {
    final active = _activeConversation;
    if (active == null || !active.isRoom || msg.id.isEmpty) return;
    final uid = widget.user.id;
    setState(() {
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
    });
    widget.realtimeClient.toggleLike(
      roomId: active.id,
      messageId: msg.id,
      userId: uid,
    );
  }

  Future<void> _editMessageDialog(ChatMessage msg) async {
    final active = _activeConversation;
    if (active == null || !active.isRoom || msg.id.isEmpty) return;
    final updated = await showDialog<String>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => EditMessageDialog(initialText: msg.text),
    );
    if (updated == null || updated.isEmpty || updated == msg.text || !mounted) {
      return;
    }
    setState(() {
      _messages = _messages.map((m) {
        if (m.id == msg.id) {
          return m.copyWith(text: updated, isEdited: true);
        }
        return m;
      }).toList();
    });
    widget.realtimeClient.editMessage(
      roomId: active.id,
      messageId: msg.id,
      content: updated,
    );
  }

  Future<void> _confirmDeleteMessage(ChatMessage msg) async {
    final confirmed = await showDialog<bool>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (ctx) {
        final theme = SkyRippleTheme.of(ctx);
        return Dialog(
          backgroundColor: theme.panelSurface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: BorderSide(color: theme.borderSubtle),
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 380),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Excluir mensagem',
                    style: TextStyle(
                      color: theme.textPrimary,
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Tem certeza que deseja apagar esta mensagem?',
                    style: TextStyle(color: theme.textSecondary, fontSize: 13.5),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      AeroButton(
                        label: 'Cancelar',
                        variant: AeroButtonVariant.secondary,
                        height: 34,
                        onPressed: () => Navigator.of(ctx).pop(false),
                      ),
                      const SizedBox(width: 8),
                      AeroButton(
                        label: 'Excluir',
                        height: 34,
                        onPressed: () => Navigator.of(ctx).pop(true),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
    if (confirmed != true || !mounted) return;
    try {
      await widget.chatClient.deleteRoomMessage(
        apiUrl: widget.apiUrl,
        token: widget.token,
        messageId: msg.id,
      );
      if (!mounted) return;
      setState(() {
        _messages = _messages.where((m) => m.id != msg.id).toList();
      });
    } on AuthApiException catch (err) {
      _showNotice(err.message);
    } catch (_) {
      _showNotice('Não foi possível excluir a mensagem.');
    }
  }

  void _openImagePreviewDialog(String imageUrl) {
    final bytes = decodeDataUrlBytes(imageUrl);
    showDialog<void>(
      context: context,
      barrierColor: const Color(0xBF0F172A),
      builder: (ctx) {
        return Dialog(
          backgroundColor: Colors.transparent,
          insetPadding: const EdgeInsets.all(24),
          child: Stack(
            alignment: Alignment.topRight,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: bytes != null
                    ? Image.memory(bytes, fit: BoxFit.contain)
                    : Image.network(imageUrl, fit: BoxFit.contain),
              ),
              Padding(
                padding: const EdgeInsets.all(8),
                child: IconButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  style: IconButton.styleFrom(
                    backgroundColor: const Color(0x990F172A),
                  ),
                  icon: const Icon(Icons.close_rounded, color: Colors.white),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _saveAttachment(ChatMessage msg) async {
    final notice = await _mediaController.saveAttachment(msg);
    if (notice != null && mounted) {
      _showNotice(notice);
    }
  }

  Future<void> _sendMessage() async {
    final active = _activeConversation;
    final text = _composerController.text.trim();
    final imageUrl = _mediaController.pendingImageUrl;
    final attachment = _mediaController.pendingAttachment;
    final attachmentLabel = _mediaController.pendingAttachmentLabel;
    if (active == null ||
        (text.isEmpty && imageUrl == null && attachment == null) ||
        _sending) {
      return;
    }
    setState(() => _sending = true);
    _composerController.clear();
    _mediaController.clearPendingAttachment();
    try {
      final ChatMessage displaySent;
      if (active.isRoom) {
        displaySent = await widget.chatClient.sendRoomMessage(
          apiUrl: widget.apiUrl,
          token: widget.token,
          roomId: active.id,
          currentUserId: widget.user.id,
          content: text,
          imageUrl: imageUrl,
          attachment: attachment,
        );
      } else {
        final peerId = active.partnerId ?? '';
        final crypto = _activeCrypto ??
            (peerId.isNotEmpty
                ? await _e2ee.getConversationCrypto(
                    userId: widget.user.id,
                    peerId: peerId,
                    chatClient: widget.chatClient,
                    apiUrl: widget.apiUrl,
                    token: widget.token,
                  )
                : null);
        if (crypto != null) {
          final envelope = await _e2ee.encryptMessage(
            crypto: crypto,
            conversationId: active.id,
            text: text,
            imageUrl: imageUrl,
            attachment: attachment,
          );
          final sent = await widget.chatClient.sendDirectMessage(
            apiUrl: widget.apiUrl,
            token: widget.token,
            conversationId: active.id,
            currentUserId: widget.user.id,
            content: envelope,
          );
          if (!mounted) return;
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
          displaySent = await widget.chatClient.sendDirectMessage(
            apiUrl: widget.apiUrl,
            token: widget.token,
            conversationId: active.id,
            currentUserId: widget.user.id,
            content: text,
            imageUrl: imageUrl,
            attachment: attachment,
          );
        }
      }
      if (!mounted) return;
      final exists =
          _messages.any((m) => m.id.isNotEmpty && m.id == displaySent.id);
      setState(() {
        if (!exists) {
          _messages = [..._messages, displaySent];
        }
        _sending = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _composerController.text = text;
      });
      _mediaController.restorePendingAttachment(
        imageUrl: imageUrl,
        attachment: attachment,
        label: attachmentLabel,
      );
    }
  }

  Future<void> _openNewDirectDialog() async {
    await showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => NewDirectDialog(
        onSearchUsers: (q) => widget.chatClient.listAvailableUsers(
          apiUrl: widget.apiUrl,
          token: widget.token,
          query: q,
        ),
        onSelectUser: (targetUserId) async {
          final conv = await widget.chatClient.getOrCreateDirect(
            apiUrl: widget.apiUrl,
            token: widget.token,
            targetUserId: targetUserId,
          );
          if (!mounted) return;
          final exists = _directs.any((d) => d.id == conv.id);
          setState(() {
            if (!exists) {
              _directs = [conv, ..._directs];
            }
            _rosterFilter = _RosterFilter.directs;
          });
          await _selectConversation(conv);
        },
      ),
    );
  }

  Future<void> _openCreateRoomDialog() async {
    await showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => CreateRoomDialog(
        onCreateRoom: ({
          required name,
          required description,
          required category,
        }) async {
          final room = await widget.chatClient.createRoom(
            apiUrl: widget.apiUrl,
            token: widget.token,
            name: name,
            description: description,
            category: category,
          );
          if (!mounted) return;
          setState(() {
            _rooms = [room, ..._rooms];
            _rosterFilter = _RosterFilter.rooms;
            _navSection = _NavSection.rooms;
          });
          await _selectConversation(room);
        },
      ),
    );
  }

  bool _isFavorited(ChatConversation conv) {
    final targetType = conv.isRoom ? 'room' : 'conversation';
    return _favorites.any(
      (f) => f.id == conv.id && f.itemType == targetType,
    );
  }

  Future<void> _toggleFavorite(ChatConversation conv) async {
    final itemType = conv.isRoom ? 'room' : 'conversation';
    final already = _isFavorited(conv);
    if (already) {
      setState(() {
        _favorites = _favorites
            .where((f) => !(f.id == conv.id && f.itemType == itemType))
            .toList();
      });
      try {
        await widget.chatClient.removeFavorite(
          apiUrl: widget.apiUrl,
          token: widget.token,
          itemType: itemType,
          itemId: conv.id,
        );
      } catch (_) {}
      return;
    }

    try {
      final created = await widget.chatClient.addFavorite(
        apiUrl: widget.apiUrl,
        token: widget.token,
        itemType: itemType,
        itemId: conv.id,
        title: conv.title,
        content: conv.subtitle,
      );
      if (!mounted) return;
      setState(() {
        _favorites = [created, ..._favorites];
      });
    } catch (_) {}
  }

  Future<void> _removeFavoriteItem(FavoriteItem fav) async {
    setState(() {
      _favorites = _favorites
          .where((f) => !(f.id == fav.id && f.itemType == fav.itemType))
          .toList();
    });
    try {
      await widget.chatClient.removeFavorite(
        apiUrl: widget.apiUrl,
        token: widget.token,
        itemType: fav.itemType,
        itemId: fav.id,
      );
    } catch (_) {}
  }

  Future<void> _openFavorite(FavoriteItem fav) async {
    final list = fav.isRoom ? _rooms : _directs;
    ChatConversation? match;
    for (final item in list) {
      if (item.id == fav.id) {
        match = item;
        break;
      }
    }
    if (match != null) {
      setState(() {
        _rosterFilter =
            fav.isRoom ? _RosterFilter.rooms : _RosterFilter.directs;
      });
      await _selectConversation(match);
    }
  }

  void _openSettingsModal() {
    showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => SettingsProfileDialog(
        initialName: _displayName,
        initialBio: _bio,
        initialAvatarUrl: widget.user.avatarUrl,
        initialDark: widget.isDark,
        initialAccent: widget.accent,
        initialPresence: _myPresence,
        onSignOut: widget.onSignOut,
        onSave: ({
          required name,
          required bio,
          required avatarUrl,
          required isDark,
          required accent,
          required presence,
        }) {
          final nextName = name.isNotEmpty ? name : _displayName;
          setState(() {
            _displayName = nextName;
            _bio = bio;
            _myPresence = presence;
          });
          widget.onThemeChanged(isDark);
          widget.onAccentChanged(accent);
          widget.onPresenceChanged(presence);
          widget.onProfileSaved?.call(
            name: nextName,
            bio: bio,
            avatarUrl: avatarUrl,
          );
        },
      ),
    );
  }

  String _resolveMessageSenderName(ChatMessage msg) {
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
    final active = _activeConversation;
    if (active != null && !active.isRoom) {
      return active.title;
    }
    return msg.senderName;
  }

  String? _resolveMessageAvatarUrl(ChatMessage msg) {
    if (msg.isSent) {
      return widget.user.avatarUrl;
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
    final active = _activeConversation;
    if (active != null && !active.isRoom) {
      return active.avatarUrl;
    }
    return null;
  }

  UserPresence _resolveMessagePresence(ChatMessage msg) {
    if (msg.isSent) {
      return _myPresence;
    }
    if (msg.senderId.isNotEmpty && _onlineUserIds.contains(msg.senderId)) {
      return UserPresence.online;
    }
    for (final m in _roomMembers) {
      if (m.id.isNotEmpty && m.id == msg.senderId) {
        return m.presence;
      }
    }
    for (final d in _directs) {
      if (d.partnerId != null &&
          d.partnerId == msg.senderId &&
          d.presence != null) {
        return d.presence!;
      }
    }
    return UserPresence.offline;
  }

  Future<void> _openSenderProfileDialog({
    required String userId,
    required String name,
    required String? avatarUrl,
    required String? role,
    required UserPresence presence,
  }) async {
    await showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => SenderProfileDialog(
        name: name,
        avatarUrl: avatarUrl,
        role: role,
        presence: presence,
        canSendDirect: userId.isNotEmpty && userId != widget.user.id,
        onSendDirect: () async {
          final conv = await widget.chatClient.getOrCreateDirect(
            apiUrl: widget.apiUrl,
            token: widget.token,
            targetUserId: userId,
          );
          if (!mounted) return;
          final exists = _directs.any((d) => d.id == conv.id);
          setState(() {
            if (!exists) {
              _directs = [conv, ..._directs];
            }
            _rosterFilter = _RosterFilter.directs;
          });
          await _selectConversation(conv);
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final showRightInspector = _showInspector && width >= 1060;

    return Scaffold(
      body: Row(
        children: [
          _buildLeftRail(theme),
          _buildRosterColumn(theme),
          Expanded(
            child: _navSection == _NavSection.favorites
                ? _buildFavoritesStage(theme)
                : _buildChatStage(theme),
          ),
          if (showRightInspector)
            _navSection == _NavSection.favorites
                ? _buildFavoritesInspector(theme)
                : _buildContextInspector(theme),
        ],
      ),
    );
  }

  Widget _buildLeftRail(SkyRippleTheme theme) {
    final activeTab = _navSection == _NavSection.directs
        ? LeftNavTab.directs
        : (_navSection == _NavSection.rooms
            ? LeftNavTab.rooms
            : LeftNavTab.favorites);
    return ListenableBuilder(
      listenable: _notificationsController,
      builder: (_, _) => LeftRail(
        displayName: _displayName,
        avatarUrl: widget.user.avatarUrl,
        myPresence: _myPresence,
        activeTab: activeTab,
        unreadMessagesCount: _totalUnreadMessagesCount,
        unreadNotificationsCount: _notificationsController.unreadCount,
      onPresenceChanged: (value) {
        setState(() => _myPresence = value);
        widget.onPresenceChanged(value);
      },
      onSelectDirects: () {
        setState(() {
          _navSection = _NavSection.directs;
          _rosterFilter = _RosterFilter.directs;
        });
        if (_directs.isNotEmpty) {
          _selectConversation(_directs.first);
        }
      },
      onSelectRooms: () {
        setState(() {
          _navSection = _NavSection.rooms;
          _rosterFilter = _RosterFilter.rooms;
        });
        if (_rooms.isNotEmpty) {
          _selectConversation(_rooms.first);
        }
      },
      onSelectFavorites: () =>
          setState(() => _navSection = _NavSection.favorites),
      onOpenNotifications: _openNotificationsDialog,
      onRefresh: _loadInitialData,
      onToggleTheme: () => widget.onThemeChanged(!theme.isDark),
      onOpenSettings: _openSettingsModal,
      ),
    );
  }

  Widget _buildRosterColumn(SkyRippleTheme theme) {
    final activeFilter = _rosterFilter == _RosterFilter.all
        ? RosterFilterTab.all
        : (_rosterFilter == _RosterFilter.directs
            ? RosterFilterTab.directs
            : RosterFilterTab.rooms);
    final onlineDirects =
        _directs.where((d) => d.presence == UserPresence.online).toList();
    return RosterPanel(
      searchController: _searchController,
      activeFilter: activeFilter,
      items: _visibleItems,
      onlineDirects: onlineDirects,
      selectedId: _selectedId,
      loading: _loadingLists,
      statusError: _statusError,
      onSearchChanged: (_) => setState(() {}),
      onFilterChanged: (tab) {
        if (tab == RosterFilterTab.all) {
          setState(() => _rosterFilter = _RosterFilter.all);
        } else if (tab == RosterFilterTab.directs) {
          setState(() {
            _rosterFilter = _RosterFilter.directs;
            _navSection = _NavSection.directs;
          });
          if (_directs.isNotEmpty) {
            _selectConversation(_directs.first);
          }
        } else {
          setState(() {
            _rosterFilter = _RosterFilter.rooms;
            _navSection = _NavSection.rooms;
          });
          if (_rooms.isNotEmpty) {
            _selectConversation(_rooms.first);
          }
        }
      },
      onSelectConversation: _selectConversation,
      onCreateRoom: _openCreateRoomDialog,
      onNewDirect: _openNewDirectDialog,
      onRetry: _loadInitialData,
    );
  }

  Widget _buildChatStage(SkyRippleTheme theme) {
    final active = _activeConversation;
    if (active == null) {
      return Container(
        color: theme.stageBackground,
        alignment: Alignment.center,
        child: Text(
          _loadingLists
              ? 'Carregando conversas...'
              : 'Selecione uma conversa ou sala para começar.',
          style: TextStyle(color: theme.textMuted, fontSize: 14),
        ),
      );
    }

    return Container(
      color: theme.stageBackground,
      child: Column(
        children: [
          ChatHeader(
            conversation: active,
            activeCrypto: _activeCrypto,
            isRoomOwner: _isCurrentUserRoomOwner,
            isFavorited: _isFavorited(active),
            showInspector: _showInspector,
            onManageRoom: () => _openManageRoomDialog(active),
            onToggleFavorite: () => _toggleFavorite(active),
            onToggleInspector: () =>
                setState(() => _showInspector = !_showInspector),
          ),
          Expanded(
            child: _loadingMessages
                ? Center(
                    child: CircularProgressIndicator(color: theme.palette.main),
                  )
                : (_messages.isEmpty
                    ? Center(
                        child: Text(
                          'Nenhuma mensagem ainda. Envie a primeira!',
                          style: TextStyle(
                            color: theme.textMuted,
                            fontSize: 13.5,
                          ),
                        ),
                      )
                    : ListView.builder(
                        controller: _messagesScrollController,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 24,
                          vertical: 20,
                        ),
                        itemCount: _messages.length,
                        itemBuilder: (context, index) {
                          final msg = _messages[index];
                          final prev = index > 0 ? _messages[index - 1] : null;
                          final currentDateLabel = msg.dateDividerLabel();
                          final prevDateLabel = prev?.dateDividerLabel();
                          final showDateDivider =
                              index == 0 || currentDateLabel != prevDateLabel;
                          final showHeader = index == 0 ||
                              showDateDivider ||
                              prev!.senderId != msg.senderId;
                          final senderName = _resolveMessageSenderName(msg);
                          final senderAvatar = _resolveMessageAvatarUrl(msg);
                          final senderPresence =
                              _resolveMessagePresence(msg);

                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (index == 0)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 10),
                                  child: Center(
                                    child: _loadingOlderMessages
                                        ? Text(
                                            'Carregando mensagens anteriores...',
                                            style: TextStyle(
                                              color: theme.textMuted,
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w500,
                                            ),
                                          )
                                        : (_hasMoreMessages
                                            ? InkWell(
                                                onTap: _loadOlderMessages,
                                                borderRadius:
                                                    BorderRadius.circular(999),
                                                child: Container(
                                                  padding: const EdgeInsets
                                                      .symmetric(
                                                    horizontal: 12,
                                                    vertical: 5,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: theme.panelSurface,
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                            999),
                                                    border: Border.all(
                                                      color: theme.borderSubtle,
                                                    ),
                                                  ),
                                                  child: Text(
                                                    'Carregar mensagens anteriores',
                                                    style: TextStyle(
                                                      color: theme.palette.main,
                                                      fontSize: 11.5,
                                                      fontWeight:
                                                          FontWeight.w600,
                                                    ),
                                                  ),
                                                ),
                                              )
                                            : Text(
                                                active.isRoom
                                                    ? '📌 Início do histórico da sala alcançado'
                                                    : '📌 Início do histórico da conversa alcançado',
                                                style: TextStyle(
                                                  color: theme.textMuted,
                                                  fontSize: 11.5,
                                                ),
                                              )),
                                  ),
                                ),
                              if (showDateDivider)
                                Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 10),
                                  child: Center(
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: theme.panelSurface,
                                        borderRadius:
                                            BorderRadius.circular(999),
                                        border: Border.all(
                                          color: theme.borderSubtle,
                                        ),
                                      ),
                                      child: Text(
                                        currentDateLabel,
                                        style: TextStyle(
                                          color: theme.textMuted,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ListenableBuilder(
                                listenable: _mediaController,
                                builder: (_, _) => MessageRow(
                                  msg: msg,
                                  isRoom: active.isRoom,
                                  currentUserId: widget.user.id,
                                  myDisplayName: _displayName,
                                  myAvatarUrl: widget.user.avatarUrl,
                                  myPresence: _myPresence,
                                  senderName: senderName,
                                  senderAvatarUrl: senderAvatar,
                                  senderPresence: senderPresence,
                                  showHeader: showHeader,
                                  isPlaying: _mediaController.playingMessageId ==
                                      msg.id,
                                  canEdit: _canEditMessage(msg, active),
                                  canDelete: _canDeleteMessage(msg, active),
                                  onTapSender: () => _openSenderProfileDialog(
                                    userId: msg.senderId,
                                    name: senderName,
                                    avatarUrl: senderAvatar,
                                    role: msg.role,
                                    presence: senderPresence,
                                  ),
                                  onReport: () => _openReportMessageDialog(msg),
                                  onEdit: () => _editMessageDialog(msg),
                                  onDelete: () => _confirmDeleteMessage(msg),
                                  onToggleLike: () => _toggleMessageLike(msg),
                                  onImageTap: msg.imageUrl != null
                                      ? () => _openImagePreviewDialog(
                                            msg.imageUrl!,
                                          )
                                      : null,
                                  onActionTap: msg.attachmentUrl != null
                                      ? (msg.kind == ChatBubbleKind.audio
                                          ? () => _toggleAudioPlayback(msg)
                                          : () => _saveAttachment(msg))
                                      : null,
                                ),
                              ),
                            ],
                          );
                        },
                      )),
          ),
          ChatComposer(
            controller: _composerController,
            mediaController: _mediaController,
            sending: _sending,
            onPickAttachment: _pickAttachment,
            onStartRecording: _startAudioRecording,
            onCancelRecording: _cancelAudioRecording,
            onStopAndSendRecording: _stopAndSendAudioRecording,
            onSendMessage: _sendMessage,
          ),
        ],
      ),
    );
  }

  Widget _buildFavoritesStage(SkyRippleTheme theme) {
    return FavoritesStage(
      favorites: _favorites,
      onOpenFavorite: _openFavorite,
      onRemoveFavorite: _removeFavoriteItem,
    );
  }

  Widget _buildContextInspector(SkyRippleTheme theme) {
    return ContextInspector(
      active: _activeConversation,
      safetyNumber: _activeCrypto?.safetyNumber,
      roomMembers: _roomMembers,
      currentUserId: widget.user.id,
      isCurrentUserRoomOwner: _isCurrentUserRoomOwner,
      isCurrentUserRoomMod: _isCurrentUserRoomMod,
      onToggleMemberMod: _toggleMemberModerator,
      onKickMember: _kickRoomMember,
    );
  }

  Widget _buildFavoritesInspector(SkyRippleTheme theme) {
    return const FavoritesInspector();
  }
}
