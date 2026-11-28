import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';
import '../chat_bubble.dart';
import '../shell/role_pill_badge.dart';
import '../user_avatar.dart';

class MessageRow extends StatelessWidget {
  const MessageRow({
    super.key,
    required this.msg,
    required this.isRoom,
    required this.currentUserId,
    required this.myDisplayName,
    required this.myAvatarUrl,
    required this.myPresence,
    required this.senderName,
    required this.senderAvatarUrl,
    required this.senderPresence,
    required this.showHeader,
    required this.isPlaying,
    required this.canEdit,
    required this.canDelete,
    this.onTapSender,
    this.onReport,
    this.onEdit,
    this.onDelete,
    this.onToggleLike,
    this.onImageTap,
    this.onActionTap,
  });

  final ChatMessage msg;
  final bool isRoom;
  final String currentUserId;
  final String myDisplayName;
  final String? myAvatarUrl;
  final UserPresence myPresence;
  final String senderName;
  final String? senderAvatarUrl;
  final UserPresence senderPresence;
  final bool showHeader;
  final bool isPlaying;
  final bool canEdit;
  final bool canDelete;
  final VoidCallback? onTapSender;
  final VoidCallback? onReport;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;
  final VoidCallback? onToggleLike;
  final VoidCallback? onImageTap;
  final VoidCallback? onActionTap;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final timeLabel = msg.formattedTime;
    final fullTimeTooltip = msg.fullDateTime;

    return Padding(
      padding: EdgeInsets.only(top: showHeader ? 8 : 4),
      child: Column(
        crossAxisAlignment:
            msg.isSent ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          if (showHeader) ...[
            MouseRegion(
              cursor: msg.isSent
                  ? MouseCursor.defer
                  : SystemMouseCursors.click,
              child: GestureDetector(
                onTap: msg.isSent ? null : onTapSender,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (!msg.isSent) ...[
                      UserAvatar(
                        label: senderName,
                        avatarUrl: senderAvatarUrl,
                        size: 22,
                        presence: senderPresence,
                      ),
                      const SizedBox(width: 6),
                    ],
                    Text(
                      senderName,
                      style: TextStyle(
                        color: theme.textMuted,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (msg.role != null) ...[
                      const SizedBox(width: 6),
                      RolePillBadge(role: msg.role!),
                    ],
                    if (timeLabel.isNotEmpty) ...[
                      const SizedBox(width: 6),
                      Tooltip(
                        message: fullTimeTooltip,
                        child: Text(
                          timeLabel,
                          style: TextStyle(
                            color: theme.textMuted.withValues(alpha: 0.8),
                            fontSize: 10.5,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                    if (!msg.isSent && msg.id.isNotEmpty && onReport != null) ...[
                      const SizedBox(width: 4),
                      Tooltip(
                        message: 'Denunciar mensagem',
                        child: InkWell(
                          onTap: onReport,
                          borderRadius: BorderRadius.circular(6),
                          child: Padding(
                            padding: const EdgeInsets.all(2),
                            child: Icon(
                              Icons.flag_outlined,
                              size: 14,
                              color: theme.textMuted,
                            ),
                          ),
                        ),
                      ),
                    ],
                    if (canEdit && onEdit != null) ...[
                      const SizedBox(width: 4),
                      InkWell(
                        onTap: onEdit,
                        borderRadius: BorderRadius.circular(6),
                        child: Padding(
                          padding: const EdgeInsets.all(2),
                          child: Icon(
                            Icons.edit_outlined,
                            size: 14,
                            color: theme.textMuted,
                          ),
                        ),
                      ),
                    ],
                    if (canDelete && onDelete != null) ...[
                      const SizedBox(width: 4),
                      InkWell(
                        onTap: onDelete,
                        borderRadius: BorderRadius.circular(6),
                        child: Padding(
                          padding: const EdgeInsets.all(2),
                          child: Icon(
                            Icons.delete_outline_rounded,
                            size: 14,
                            color: theme.textMuted,
                          ),
                        ),
                      ),
                    ],
                    if (msg.isSent) ...[
                      const SizedBox(width: 6),
                      UserAvatar(
                        label: myDisplayName,
                        avatarUrl: myAvatarUrl,
                        size: 22,
                        presence: myPresence,
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 4),
          ],
          ChatBubble(
            isSent: msg.isSent,
            kind: msg.kind,
            text: msg.text,
            imageUrl: msg.imageUrl,
            audioDuration: msg.fileSize ?? 'Áudio',
            isPlaying: isPlaying,
            fileName: msg.fileName ?? 'Arquivo',
            fileSize: msg.fileSize ?? '',
            onImageTap: onImageTap,
            onActionTap: onActionTap,
          ),
          if ((!showHeader && timeLabel.isNotEmpty) ||
              msg.isEdited ||
              (isRoom && msg.id.isNotEmpty))
            Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (msg.isEncrypted) ...[
                    Icon(
                      Icons.lock_outline_rounded,
                      size: 11,
                      color:
                          msg.decryptFailed ? theme.busyRed : theme.onlineGreen,
                    ),
                    const SizedBox(width: 3),
                  ],
                  if (!showHeader && timeLabel.isNotEmpty)
                    Tooltip(
                      message: fullTimeTooltip,
                      child: Text(
                        timeLabel,
                        style: TextStyle(
                          color: theme.textMuted.withValues(alpha: 0.75),
                          fontSize: 10,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  if (msg.isEdited) ...[
                    if (!showHeader && timeLabel.isNotEmpty)
                      const SizedBox(width: 4),
                    Text(
                      '(editada)',
                      style: TextStyle(
                        color: theme.textMuted,
                        fontSize: 10,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ],
                  if (isRoom && msg.id.isNotEmpty) ...[
                    if ((!showHeader && timeLabel.isNotEmpty) || msg.isEdited)
                      const SizedBox(width: 6),
                    InkWell(
                      onTap: onToggleLike,
                      borderRadius: BorderRadius.circular(10),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 1,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              msg.likes.contains(currentUserId)
                                  ? Icons.favorite_rounded
                                  : Icons.favorite_border_rounded,
                              size: 12,
                              color: msg.likes.contains(currentUserId)
                                  ? theme.busyRed
                                  : theme.textMuted,
                            ),
                            if (msg.likes.isNotEmpty) ...[
                              const SizedBox(width: 3),
                              Text(
                                '${msg.likes.length}',
                                style: TextStyle(
                                  color: msg.likes.contains(currentUserId)
                                      ? theme.busyRed
                                      : theme.textMuted,
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}
