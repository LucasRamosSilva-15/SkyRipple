import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';

class NotificationsDialog extends StatefulWidget {
  const NotificationsDialog({
    super.key,
    required this.getNotifications,
    required this.onMarkAllRead,
    required this.onClearAll,
    required this.onTapItem,
  });

  final List<AppNotification> Function() getNotifications;
  final Future<void> Function() onMarkAllRead;
  final Future<void> Function() onClearAll;
  final Future<void> Function(AppNotification item) onTapItem;

  @override
  State<NotificationsDialog> createState() => _NotificationsDialogState();
}

class _NotificationsDialogState extends State<NotificationsDialog> {
  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final notifications = widget.getNotifications();
    final unreadCount = notifications.where((n) => !n.read).length;

    return AlertDialog(
      backgroundColor: theme.panelSurface,
      titlePadding: const EdgeInsets.fromLTRB(20, 16, 12, 8),
      contentPadding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
      title: Row(
        children: [
          const Text(
            'Notificações',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          if (unreadCount > 0) ...[
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
              decoration: BoxDecoration(
                color: theme.palette.main,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '$unreadCount',
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
          const Spacer(),
          if (notifications.isNotEmpty) ...[
            TextButton(
              onPressed: unreadCount > 0
                  ? () async {
                      await widget.onMarkAllRead();
                      if (mounted) setState(() {});
                    }
                  : null,
              child: const Text('Marcar todas como lidas'),
            ),
            TextButton(
              onPressed: () async {
                await widget.onClearAll();
                if (mounted) setState(() {});
              },
              child: Text(
                'Limpar',
                style: TextStyle(color: theme.busyRed),
              ),
            ),
          ],
          IconButton(
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(Icons.close_rounded, size: 20),
            tooltip: 'Fechar',
          ),
        ],
      ),
      content: SizedBox(
        width: 440,
        height: 360,
        child: notifications.isEmpty
            ? Center(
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
                      'Nenhuma notificação',
                      style: TextStyle(color: theme.textMuted),
                    ),
                  ],
                ),
              )
            : ListView.separated(
                itemCount: notifications.length,
                separatorBuilder: (_, _) => Divider(
                  height: 1,
                  color: theme.borderSubtle,
                ),
                itemBuilder: (_, index) {
                  final item = notifications[index];
                  return InkWell(
                    borderRadius: BorderRadius.circular(8),
                    onTap: () async {
                      await widget.onTapItem(item);
                      if (mounted) setState(() {});
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: item.read
                            ? Colors.transparent
                            : theme.palette.main.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(top: 5),
                            child: Container(
                              width: 8,
                              height: 8,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: item.read
                                    ? Colors.transparent
                                    : theme.palette.main,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        item.title,
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight: item.read
                                              ? FontWeight.w500
                                              : FontWeight.w700,
                                          color: theme.textPrimary,
                                        ),
                                      ),
                                    ),
                                    if (item.formattedTime.isNotEmpty)
                                      Text(
                                        item.formattedTime,
                                        style: TextStyle(
                                          fontSize: 11,
                                          color: theme.textMuted,
                                        ),
                                      ),
                                  ],
                                ),
                                if (item.content.isNotEmpty) ...[
                                  const SizedBox(height: 3),
                                  Text(
                                    item.content,
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: theme.textSecondary,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
      ),
    );
  }
}
