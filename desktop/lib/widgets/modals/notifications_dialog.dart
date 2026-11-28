import 'package:material_ui/material_ui.dart';
import '../../controllers/notifications_controller.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';

class NotificationsDialog extends StatefulWidget {
  const NotificationsDialog({
    super.key,
    required this.getNotifications,
    required this.onMarkAllRead,
    required this.onClearAll,
    required this.onTapItem,
    this.filterTab,
    this.onFilterChanged,
    this.soundEnabled = true,
    this.onToggleSound,
    this.onMarkRead,
    this.onDeleteItem,
  });

  final List<AppNotification> Function() getNotifications;
  final Future<void> Function() onMarkAllRead;
  final Future<void> Function() onClearAll;
  final Future<void> Function(AppNotification item) onTapItem;
  final NotificationFilterTab? filterTab;
  final ValueChanged<NotificationFilterTab>? onFilterChanged;
  final bool soundEnabled;
  final VoidCallback? onToggleSound;
  final Future<void> Function(AppNotification item)? onMarkRead;
  final Future<void> Function(AppNotification item)? onDeleteItem;

  @override
  State<NotificationsDialog> createState() => _NotificationsDialogState();
}

class _NotificationsDialogState extends State<NotificationsDialog> {
  NotificationFilterTab _localTab = NotificationFilterTab.all;
  bool _localSoundEnabled = true;

  NotificationFilterTab get _activeTab => widget.filterTab ?? _localTab;
  bool get _soundEnabled =>
      widget.onToggleSound != null ? widget.soundEnabled : _localSoundEnabled;

  void _selectTab(NotificationFilterTab tab) {
    if (widget.onFilterChanged != null) {
      widget.onFilterChanged!(tab);
    } else {
      setState(() => _localTab = tab);
    }
  }

  void _toggleSound() {
    if (widget.onToggleSound != null) {
      widget.onToggleSound!();
    } else {
      setState(() => _localSoundEnabled = !_localSoundEnabled);
    }
  }

  String _emptyMessageFor(NotificationFilterTab tab) {
    switch (tab) {
      case NotificationFilterTab.all:
        return 'Nenhuma notificação';
      case NotificationFilterTab.unread:
        return 'Nenhuma notificação não lida';
      case NotificationFilterTab.system:
        return 'Nenhuma notificação do sistema';
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final notifications = widget.getNotifications();
    final unreadCount = notifications.where((n) => !n.read).length;
    final systemCount = notifications.where((n) => n.isSystem).length;

    final List<AppNotification> visible;
    switch (_activeTab) {
      case NotificationFilterTab.all:
        visible = notifications;
        break;
      case NotificationFilterTab.unread:
        visible = notifications.where((n) => !n.read).toList();
        break;
      case NotificationFilterTab.system:
        visible = notifications.where((n) => n.isSystem).toList();
        break;
    }

    return Dialog(
      backgroundColor: theme.panelSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: theme.borderSubtle),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 540, maxHeight: 540),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 8,
                      runSpacing: 4,
                      children: [
                        const Text(
                          'Notificações',
                          style: TextStyle(
                            fontSize: 16.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: unreadCount > 0
                                ? theme.palette.main
                                : theme.wellTop,
                            borderRadius: BorderRadius.circular(999),
                            border: unreadCount > 0
                                ? null
                                : Border.all(color: theme.borderSubtle),
                          ),
                          child: Text(
                            unreadCount > 0
                                ? '$unreadCount ${unreadCount == 1 ? 'nova' : 'novas'}'
                                : 'Em dia',
                            style: TextStyle(
                              color: unreadCount > 0
                                  ? Colors.white
                                  : theme.textMuted,
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (notifications.isNotEmpty)
                    TextButton.icon(
                      onPressed: unreadCount > 0
                          ? () async {
                              await widget.onMarkAllRead();
                              if (mounted) setState(() {});
                            }
                          : null,
                      icon: const Icon(Icons.done_all_rounded, size: 15),
                      label: const Text(
                        'Marcar todas como lidas',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded, size: 20),
                    tooltip: 'Fechar',
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: theme.wellTop,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: theme.borderSubtle),
                ),
                child: Row(
                  children: [
                    _FilterTabButton(
                      label: 'Todas',
                      count: notifications.length,
                      active: _activeTab == NotificationFilterTab.all,
                      onTap: () => _selectTab(NotificationFilterTab.all),
                    ),
                    _FilterTabButton(
                      label: 'Não Lidas',
                      count: unreadCount,
                      active: _activeTab == NotificationFilterTab.unread,
                      onTap: () => _selectTab(NotificationFilterTab.unread),
                    ),
                    _FilterTabButton(
                      label: 'Sistema',
                      count: systemCount,
                      active: _activeTab == NotificationFilterTab.system,
                      onTap: () => _selectTab(NotificationFilterTab.system),
                    ),
                  ],
                ),
              ),
            ),
            Divider(height: 1, color: theme.borderSubtle),
            Expanded(
              child: visible.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.notifications_none_rounded,
                              size: 40,
                              color: theme.textMuted,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _emptyMessageFor(_activeTab),
                              style: TextStyle(
                                color: theme.textMuted,
                                fontSize: 13,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                      itemCount: visible.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 6),
                      itemBuilder: (_, index) {
                        final item = visible[index];
                        return _NotificationCard(
                          item: item,
                          onTap: () async {
                            await widget.onTapItem(item);
                            if (mounted) setState(() {});
                          },
                          onMarkRead: !item.read && widget.onMarkRead != null
                              ? () async {
                                  await widget.onMarkRead!(item);
                                  if (mounted) setState(() {});
                                }
                              : null,
                          onDelete: widget.onDeleteItem != null
                              ? () async {
                                  await widget.onDeleteItem!(item);
                                  if (mounted) setState(() {});
                                }
                              : null,
                        );
                      },
                    ),
            ),
            Divider(height: 1, color: theme.borderSubtle),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                children: [
                  TextButton.icon(
                    onPressed: _toggleSound,
                    icon: Icon(
                      _soundEnabled
                          ? Icons.volume_up_rounded
                          : Icons.volume_off_rounded,
                      size: 16,
                      color: _soundEnabled
                          ? theme.palette.main
                          : theme.textMuted,
                    ),
                    label: Text(
                      'Ajustes de Som',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: _soundEnabled
                            ? theme.textPrimary
                            : theme.textMuted,
                      ),
                    ),
                  ),
                  const Spacer(),
                  TextButton.icon(
                    onPressed: notifications.isNotEmpty
                        ? () async {
                            await widget.onClearAll();
                            if (mounted) setState(() {});
                          }
                        : null,
                    icon: Icon(
                      Icons.delete_sweep_rounded,
                      size: 16,
                      color: notifications.isNotEmpty
                          ? theme.busyRed
                          : theme.textMuted,
                    ),
                    label: Text(
                      'Limpar Tudo',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: notifications.isNotEmpty
                            ? theme.busyRed
                            : theme.textMuted,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FilterTabButton extends StatelessWidget {
  const _FilterTabButton({
    required this.label,
    required this.count,
    required this.active,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: MouseRegion(
          cursor: SystemMouseCursors.click,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 120),
            padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 6),
            decoration: BoxDecoration(
              color: active ? theme.panelSurface : Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              border: active
                  ? Border.all(color: theme.borderSubtle)
                  : null,
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                    color: active ? theme.textPrimary : theme.textMuted,
                  ),
                ),
                const SizedBox(width: 5),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 5,
                    vertical: 1,
                  ),
                  decoration: BoxDecoration(
                    color: active
                        ? theme.palette.main.withValues(alpha: 0.14)
                        : theme.borderSubtle.withValues(alpha: 0.5),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '$count',
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      color: active ? theme.palette.main : theme.textMuted,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _NotificationCard extends StatefulWidget {
  const _NotificationCard({
    required this.item,
    required this.onTap,
    this.onMarkRead,
    this.onDelete,
  });

  final AppNotification item;
  final VoidCallback onTap;
  final VoidCallback? onMarkRead;
  final VoidCallback? onDelete;

  @override
  State<_NotificationCard> createState() => _NotificationCardState();
}

class _NotificationCardState extends State<_NotificationCard> {
  bool _hovered = false;

  (IconData, Color) _iconForType(String type, SkyRippleTheme theme) {
    switch (type.toLowerCase()) {
      case 'system':
      case 'announcement':
        return (Icons.auto_awesome_rounded, theme.awayAmber);
      case 'info':
      case 'update':
        return (Icons.info_outline_rounded, theme.palette.main);
      case 'room':
      case 'moderation':
        return (Icons.shield_outlined, theme.onlineGreen);
      default:
        return (Icons.chat_bubble_outline_rounded, theme.palette.main);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final item = widget.item;
    final (iconData, iconColor) = _iconForType(item.type, theme);
    final timeText = item.relativeTime.isNotEmpty
        ? item.relativeTime
        : item.formattedTime;

    return MouseRegion(
      cursor: SystemMouseCursors.click,
      onEnter: (_) => setState(() => _hovered = true),
      onExit: (_) => setState(() => _hovered = false),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: widget.onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: item.read
                ? (_hovered
                    ? theme.wellTop.withValues(alpha: 0.6)
                    : Colors.transparent)
                : theme.palette.main.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: item.read
                  ? (_hovered ? theme.borderSubtle : Colors.transparent)
                  : theme.palette.main.withValues(alpha: 0.24),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: iconColor.withValues(alpha: 0.14),
                ),
                child: Icon(iconData, size: 17, color: iconColor),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if (!item.read) ...[
                          Container(
                            width: 7,
                            height: 7,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: theme.palette.main,
                            ),
                          ),
                          const SizedBox(width: 6),
                        ],
                        Expanded(
                          child: Text(
                            item.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: item.read
                                  ? FontWeight.w500
                                  : FontWeight.w700,
                              color: theme.textPrimary,
                            ),
                          ),
                        ),
                        if (timeText.isNotEmpty) ...[
                          const SizedBox(width: 6),
                          Text(
                            timeText,
                            style: TextStyle(
                              fontSize: 11,
                              color: theme.textMuted,
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (item.content.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        item.content,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12,
                          color: theme.textSecondary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (_hovered && (widget.onMarkRead != null || widget.onDelete != null))
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (widget.onMarkRead != null)
                      IconButton(
                        onPressed: widget.onMarkRead,
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(
                          minWidth: 26,
                          minHeight: 26,
                        ),
                        icon: Icon(
                          Icons.check_rounded,
                          size: 15,
                          color: theme.palette.main,
                        ),
                        tooltip: 'Marcar como lida',
                      ),
                    if (widget.onDelete != null)
                      IconButton(
                        onPressed: widget.onDelete,
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(
                          minWidth: 26,
                          minHeight: 26,
                        ),
                        icon: Icon(
                          Icons.delete_outline_rounded,
                          size: 15,
                          color: theme.textMuted,
                        ),
                        tooltip: 'Remover',
                      ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}
