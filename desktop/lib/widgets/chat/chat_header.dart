import 'package:material_ui/material_ui.dart';

import '../../models/chat_models.dart';
import '../../services/e2ee_service.dart';
import '../../theme/skyripple_theme.dart';
import '../user_avatar.dart';

class ChatHeader extends StatelessWidget {
  const ChatHeader({
    super.key,
    required this.conversation,
    required this.activeCrypto,
    required this.isRoomOwner,
    required this.isFavorited,
    required this.showInspector,
    required this.onManageRoom,
    required this.onToggleFavorite,
    required this.onToggleInspector,
  });

  final ChatConversation conversation;
  final ConversationCrypto? activeCrypto;
  final bool isRoomOwner;
  final bool isFavorited;
  final bool showInspector;
  final VoidCallback onManageRoom;
  final VoidCallback onToggleFavorite;
  final VoidCallback onToggleInspector;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);

    return Container(
      height: 68,
      padding: const EdgeInsets.symmetric(horizontal: 20),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: theme.borderSubtle)),
      ),
      child: Row(
        children: [
          UserAvatar(
            label: conversation.title,
            avatarUrl: conversation.avatarUrl,
            size: 38,
            isRoom: conversation.isRoom,
            presence: conversation.isRoom ? null : conversation.presence,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  conversation.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: theme.textPrimary,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  conversation.subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: conversation.presence == UserPresence.offline
                        ? theme.textMuted
                        : theme.onlineGreen,
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
          if (!conversation.isRoom && conversation.isE2ee)
            Tooltip(
              message: activeCrypto != null
                  ? 'Criptografia ponta a ponta ativa\nCódigo de segurança: ${activeCrypto!.safetyNumber}'
                  : 'Aguardando chave pública do contato para ativar E2EE',
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 9,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: (activeCrypto != null
                          ? theme.onlineGreen
                          : theme.awayAmber)
                      .withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      activeCrypto != null
                          ? Icons.verified_user_outlined
                          : Icons.lock_clock_outlined,
                      size: 13,
                      color: activeCrypto != null
                          ? theme.onlineGreen
                          : theme.awayAmber,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      activeCrypto != null ? 'E2EE' : 'E2EE pendente',
                      style: TextStyle(
                        color: activeCrypto != null
                            ? theme.onlineGreen
                            : theme.awayAmber,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(width: 8),
          if (conversation.isRoom && isRoomOwner)
            IconButton(
              onPressed: onManageRoom,
              icon: Icon(
                Icons.tune_rounded,
                color: theme.textMuted,
              ),
              tooltip: 'Gerenciar sala',
            ),
          IconButton(
            onPressed: onToggleFavorite,
            icon: Icon(
              isFavorited ? Icons.star_rounded : Icons.star_border_rounded,
              color: isFavorited ? theme.awayAmber : theme.textMuted,
            ),
            tooltip: isFavorited
                ? 'Remover dos favoritos'
                : 'Adicionar aos favoritos',
          ),
          IconButton(
            onPressed: onToggleInspector,
            icon: Icon(
              Icons.view_sidebar_outlined,
              color: showInspector ? theme.palette.main : theme.textMuted,
            ),
            tooltip: 'Painel lateral',
          ),
        ],
      ),
    );
  }
}
