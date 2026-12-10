import 'package:material_ui/material_ui.dart';

import '../controllers/chat_shell_controller.dart';
import '../controllers/media_controller.dart';
import '../controllers/notifications_controller.dart';
import '../controllers/realtime_coordinator.dart';
import '../models/chat_models.dart';
import '../models/user_session.dart';
import '../services/audio_service.dart';
import '../services/chat_service.dart';
import '../services/e2ee_service.dart';
import '../services/realtime_service.dart';
import '../theme/skyripple_theme.dart';
import '../widgets/chat/chat_stage.dart';
import '../widgets/modals/create_room_dialog.dart';
import '../widgets/modals/edit_message_dialog.dart';
import '../widgets/modals/manage_room_dialog.dart';
import '../widgets/modals/new_direct_dialog.dart';
import '../widgets/modals/notifications_dialog.dart';
import '../widgets/modals/report_message_dialog.dart';
import '../widgets/modals/sender_profile_dialog.dart';
import '../widgets/modals/settings_profile_dialog.dart';
import '../widgets/modals/shell_dialogs.dart';
import '../widgets/shell/context_inspector.dart';
import '../widgets/shell/favorites_stage.dart';
import '../widgets/shell/left_rail.dart';
import '../widgets/shell/roster_panel.dart';
import '../widgets/user_avatar.dart';

class MainShellScreen extends StatefulWidget {
  const MainShellScreen({
    super.key,
    required this.apiUrl,
    required this.token,
    required this.user,
    required this.chatClient,
    required this.realtimeClient,
    this.e2eeService,
    this.audioService,
    required this.isDark,
    required this.accent,
    required this.onThemeChanged,
    required this.onAccentChanged,
    required this.onSignOut,
    this.initialPresence = UserPresence.online,
    this.notificationSoundEnabled = true,
    this.onToggleNotificationSound,
    this.initialBio = 'Construindo ideias para conectar pessoas',
    required this.onPresenceChanged,
    this.onProfileSaved,
  });

  final String apiUrl;
  final String token;
  final SkyRippleUser user;
  final ChatApiClient chatClient;
  final RealtimeClient realtimeClient;
  final E2eeService? e2eeService;
  final AudioService? audioService;
  final bool isDark;
  final SkyRippleAccent accent;
  final ValueChanged<bool> onThemeChanged;
  final ValueChanged<SkyRippleAccent> onAccentChanged;
  final VoidCallback onSignOut;
  final UserPresence initialPresence;
  final bool notificationSoundEnabled;
  final ValueChanged<bool>? onToggleNotificationSound;
  final String initialBio;
  final ValueChanged<UserPresence> onPresenceChanged;
  final Future<void> Function({
    required String name,
    required String bio,
    String? avatarUrl,
  })? onProfileSaved;

  @override
  State<MainShellScreen> createState() => _MainShellScreenState();
}

class _MainShellScreenState extends State<MainShellScreen> {
  bool _showInspector = true;
  late UserPresence _myPresence;
  late String _displayName;
  late String _bio;

  late final NotificationsController _notificationsController;
  late final MediaController _mediaController;
  late final ChatShellController _chatController;
  late final RealtimeCoordinator _realtimeCoordinator;

  final _searchController = TextEditingController();
  final _composerController = TextEditingController();
  final _messagesScrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _myPresence = widget.initialPresence;
    _displayName = widget.user.name;
    _bio = widget.initialBio;

    _notificationsController = NotificationsController(
      chatClient: widget.chatClient,
      apiUrl: widget.apiUrl,
      token: widget.token,
    );
    _mediaController = MediaController(
      audioService: widget.audioService ?? SystemAudioService(),
    );
    _chatController = ChatShellController(
      chatClient: widget.chatClient,
      realtimeClient: widget.realtimeClient,
      e2eeService: widget.e2eeService ?? E2eeService(),
      notificationsController: _notificationsController,
      user: widget.user,
      apiUrl: widget.apiUrl,
      token: widget.token,
    );
    _realtimeCoordinator = RealtimeCoordinator(
      realtimeClient: widget.realtimeClient,
      chatController: _chatController,
      notificationsController: _notificationsController,
      apiUrl: widget.apiUrl,
      token: widget.token,
      userId: widget.user.id,
    );

    _messagesScrollController.addListener(_onMessagesScroll);
    _realtimeCoordinator.connect();
    _chatController.init();
  }

  @override
  void dispose() {
    _realtimeCoordinator.dispose();
    _chatController.dispose();
    _notificationsController.dispose();
    _mediaController.dispose();
    _messagesScrollController.removeListener(_onMessagesScroll);
    _messagesScrollController.dispose();
    _searchController.dispose();
    _composerController.dispose();
    super.dispose();
  }

  void _onMessagesScroll() {
    if (!_messagesScrollController.hasClients) return;
    if (_messagesScrollController.position.pixels <= 80) {
      _chatController.loadOlderMessages();
    }
  }

  void _showSnack(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message)),
    );
  }

  void _showNotice(String message) {
    if (!mounted) return;
    showShellNoticeDialog(context, message);
  }

  Future<void> _openNotificationsDialog() async {
    _notificationsController.setSoundEnabled(widget.notificationSoundEnabled);
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => ListenableBuilder(
        listenable: _notificationsController,
        builder: (_, _) => NotificationsDialog(
          getNotifications: () => _notificationsController.items,
          filterTab: _notificationsController.filterTab,
          onFilterChanged: _notificationsController.setFilterTab,
          soundEnabled: _notificationsController.soundEnabled,
          onToggleSound: () {
            _notificationsController.toggleSound();
            widget.onToggleNotificationSound?.call(
              _notificationsController.soundEnabled,
            );
          },
          onMarkAllRead: _notificationsController.markAllRead,
          onMarkRead: _notificationsController.markRead,
          onDeleteItem: (item) async =>
              _notificationsController.removeItem(item),
          onClearAll: _notificationsController.clearAll,
          onTapItem: (item) async {
            await _notificationsController.markRead(item);
            if (item.link != null &&
                item.link!.trim().isNotEmpty &&
                dialogContext.mounted) {
              Navigator.of(dialogContext).pop();
              final target =
                  _notificationsController.resolveNotificationTarget(item.link);
              if (target != null) {
                await _chatController.openNotificationTarget(target);
              }
            }
          },
        ),
      ),
    );
  }

  Future<void> _startAudioRecording() async {
    if (_chatController.sending || _mediaController.isRecordingAudio) return;
    final error = await _mediaController.startRecording();
    if (error != null) _showSnack(error);
  }

  Future<void> _stopAndSendAudioRecording() async {
    final result = await _mediaController.stopAndBuildAudioAttachment();
    if (!mounted) return;
    if (result.error != null) {
      _showSnack(result.error!);
      return;
    }
    if (result.attachment != null) {
      await _sendMessage();
    }
  }

  Future<void> _toggleAudioPlayback(ChatMessage msg) async {
    final error = await _mediaController.togglePlayback(msg);
    if (error != null) _showSnack(error);
  }

  Future<void> _pickAttachment() async {
    final error = await _mediaController.pickAttachment();
    if (error != null) _showNotice(error);
  }

  Future<void> _saveAttachment(ChatMessage msg) async {
    final notice = await _mediaController.saveAttachment(msg);
    if (notice != null) _showNotice(notice);
  }

  Future<void> _sendMessage() async {
    final text = _composerController.text.trim();
    final imageUrl = _mediaController.pendingImageUrl;
    final attachment = _mediaController.pendingAttachment;
    final attachmentLabel = _mediaController.pendingAttachmentLabel;
    if (_chatController.activeConversation == null ||
        (text.isEmpty && imageUrl == null && attachment == null) ||
        _chatController.sending) {
      return;
    }
    _composerController.clear();
    _mediaController.clearPendingAttachment();
    final ok = await _chatController.sendMessage(
      text: text,
      imageUrl: imageUrl,
      attachment: attachment,
    );
    if (!ok && mounted) {
      _composerController.text = text;
      _mediaController.restorePendingAttachment(
        imageUrl: imageUrl,
        attachment: attachment,
        label: attachmentLabel,
      );
    }
  }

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
      final err = await _chatController.deleteRoom(room);
      if (err != null) _showSnack(err);
      return;
    }
    if (result['action'] == 'save') {
      final err = await _chatController.updateRoom(
        room,
        name: result['name'] as String,
        description: result['description'] as String?,
        category: result['category'] as String?,
      );
      if (err != null) _showSnack(err);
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
      _showSnack(
        'Denúncia enviada. Obrigado por ajudar a manter a comunidade segura.',
      );
    } catch (err) {
      _showSnack(err.toString());
    }
  }

  Future<void> _editMessageDialog(ChatMessage msg) async {
    final active = _chatController.activeConversation;
    if (active == null || !active.isRoom || msg.id.isEmpty) return;
    final updated = await showDialog<String>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => EditMessageDialog(initialText: msg.text),
    );
    if (updated == null || updated.isEmpty || updated == msg.text || !mounted) {
      return;
    }
    _chatController.editMessage(msg, updated);
  }

  Future<void> _confirmDeleteMessage(ChatMessage msg) async {
    final confirmed = await showDeleteMessageConfirmDialog(context);
    if (!confirmed || !mounted) return;
    final err = await _chatController.deleteRoomMessage(msg);
    if (err != null) _showNotice(err);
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
        onSelectUser: _chatController.openDirectWithUser,
      ),
    );
  }

  Future<void> _openCreateRoomDialog() async {
    await showDialog<void>(
      context: context,
      barrierColor: const Color(0x730F172A),
      builder: (_) => CreateRoomDialog(
        onCreateRoom: _chatController.createRoom,
      ),
    );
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
        onSendDirect: () => _chatController.openDirectWithUser(userId),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final showRightInspector = _showInspector && width >= 1060;

    return Scaffold(
      body: ListenableBuilder(
        listenable: _chatController,
        builder: (_, _) {
          final nav = _chatController.navSection;
          return Row(
            children: [
              _buildLeftRail(theme, nav),
              _buildRosterColumn(),
              Expanded(
                child: nav == ShellNavSection.favorites
                    ? FavoritesStage(
                        favorites: _chatController.favorites,
                        onOpenFavorite: _chatController.openFavorite,
                        onRemoveFavorite: _chatController.removeFavoriteItem,
                      )
                    : ChatStage(
                        chatController: _chatController,
                        mediaController: _mediaController,
                        scrollController: _messagesScrollController,
                        composerController: _composerController,
                        currentUserId: widget.user.id,
                        myDisplayName: _displayName,
                        myAvatarUrl: widget.user.avatarUrl,
                        myPresence: _myPresence,
                        showInspector: _showInspector,
                        onManageRoom: _openManageRoomDialog,
                        onToggleInspector: () =>
                            setState(() => _showInspector = !_showInspector),
                        onPickAttachment: _pickAttachment,
                        onStartRecording: _startAudioRecording,
                        onStopAndSendRecording: _stopAndSendAudioRecording,
                        onSendMessage: _sendMessage,
                        onToggleAudioPlayback: _toggleAudioPlayback,
                        onSaveAttachment: _saveAttachment,
                        onImageTap: (url) =>
                            showImagePreviewDialog(context, url),
                        onTapSender: _openSenderProfileDialog,
                        onReportMessage: _openReportMessageDialog,
                        onEditMessage: _editMessageDialog,
                        onDeleteMessage: _confirmDeleteMessage,
                      ),
              ),
              if (showRightInspector)
                nav == ShellNavSection.favorites
                    ? const FavoritesInspector()
                    : ContextInspector(
                        active: _chatController.activeConversation,
                        safetyNumber:
                            _chatController.activeCrypto?.safetyNumber,
                        roomMembers: _chatController.roomMembers,
                        currentUserId: widget.user.id,
                        isCurrentUserRoomOwner:
                            _chatController.isCurrentUserRoomOwner,
                        isCurrentUserRoomMod:
                            _chatController.isCurrentUserRoomMod,
                        onToggleMemberMod: (m) async {
                          final err =
                              await _chatController.toggleMemberModerator(m);
                          if (err != null) _showSnack(err);
                        },
                        onKickMember: (m) async {
                          final err = await _chatController.kickRoomMember(m);
                          if (err != null) _showSnack(err);
                        },
                      ),
            ],
          );
        },
      ),
    );
  }

  Widget _buildLeftRail(SkyRippleTheme theme, ShellNavSection nav) {
    final activeTab = nav == ShellNavSection.directs
        ? LeftNavTab.directs
        : (nav == ShellNavSection.rooms
            ? LeftNavTab.rooms
            : LeftNavTab.favorites);
    return ListenableBuilder(
      listenable: _notificationsController,
      builder: (_, _) => LeftRail(
        displayName: _displayName,
        avatarUrl: widget.user.avatarUrl,
        myPresence: _myPresence,
        activeTab: activeTab,
        unreadMessagesCount: _chatController.totalUnreadMessagesCount,
        unreadNotificationsCount: _notificationsController.unreadCount,
        onPresenceChanged: (value) {
          setState(() => _myPresence = value);
          widget.onPresenceChanged(value);
        },
        onSelectDirects: _chatController.selectDirectsTab,
        onSelectRooms: _chatController.selectRoomsTab,
        onSelectFavorites: () =>
            _chatController.setNavSection(ShellNavSection.favorites),
        onOpenNotifications: _openNotificationsDialog,
        onRefresh: _chatController.loadInitialData,
        onToggleTheme: () => widget.onThemeChanged(!theme.isDark),
        onOpenSettings: _openSettingsModal,
      ),
    );
  }

  Widget _buildRosterColumn() {
    final filter = _chatController.rosterFilter;
    final activeFilter = filter == ShellRosterFilter.all
        ? RosterFilterTab.all
        : (filter == ShellRosterFilter.directs
            ? RosterFilterTab.directs
            : RosterFilterTab.rooms);
    return RosterPanel(
      searchController: _searchController,
      activeFilter: activeFilter,
      items: _chatController.visibleItems,
      onlineDirects: _chatController.onlineDirects,
      selectedId: _chatController.selectedId,
      loading: _chatController.loadingLists,
      statusError: _chatController.statusError,
      onSearchChanged: _chatController.setSearchQuery,
      onFilterChanged: (tab) {
        if (tab == RosterFilterTab.all) {
          _chatController.setRosterFilter(ShellRosterFilter.all);
        } else if (tab == RosterFilterTab.directs) {
          _chatController.setRosterFilter(ShellRosterFilter.directs);
        } else {
          _chatController.setRosterFilter(ShellRosterFilter.rooms);
        }
      },
      onSelectConversation: _chatController.selectConversation,
      onCreateRoom: _openCreateRoomDialog,
      onNewDirect: _openNewDirectDialog,
      onRetry: _chatController.loadInitialData,
    );
  }
}
