import 'package:material_ui/material_ui.dart';

import '../../controllers/chat_shell_controller.dart';
import '../../controllers/media_controller.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';
import '../chat_bubble.dart';
import '../user_avatar.dart';
import 'chat_composer.dart';
import 'chat_header.dart';
import 'message_row.dart';

class ChatStage extends StatelessWidget {
  const ChatStage({
    super.key,
    required this.chatController,
    required this.mediaController,
    required this.scrollController,
    required this.composerController,
    required this.currentUserId,
    required this.myDisplayName,
    required this.myAvatarUrl,
    required this.myPresence,
    required this.showInspector,
    required this.onManageRoom,
    required this.onToggleInspector,
    required this.onPickAttachment,
    required this.onStartRecording,
    required this.onStopAndSendRecording,
    required this.onSendMessage,
    required this.onToggleAudioPlayback,
    required this.onSaveAttachment,
    required this.onImageTap,
    required this.onTapSender,
    required this.onReportMessage,
    required this.onEditMessage,
    required this.onDeleteMessage,
  });

  final ChatShellController chatController;
  final MediaController mediaController;
  final ScrollController scrollController;
  final TextEditingController composerController;
  final String currentUserId;
  final String myDisplayName;
  final String? myAvatarUrl;
  final UserPresence myPresence;
  final bool showInspector;
  final ValueChanged<ChatConversation> onManageRoom;
  final VoidCallback onToggleInspector;
  final VoidCallback onPickAttachment;
  final VoidCallback onStartRecording;
  final VoidCallback onStopAndSendRecording;
  final VoidCallback onSendMessage;
  final ValueChanged<ChatMessage> onToggleAudioPlayback;
  final ValueChanged<ChatMessage> onSaveAttachment;
  final ValueChanged<String> onImageTap;
  final void Function({
    required String userId,
    required String name,
    required String? avatarUrl,
    required String? role,
    required UserPresence presence,
  }) onTapSender;
  final ValueChanged<ChatMessage> onReportMessage;
  final ValueChanged<ChatMessage> onEditMessage;
  final ValueChanged<ChatMessage> onDeleteMessage;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final active = chatController.activeConversation;
    if (active == null) {
      return Container(
        color: theme.stageBackground,
        alignment: Alignment.center,
        child: Text(
          chatController.loadingLists
              ? 'Carregando conversas...'
              : 'Selecione uma conversa ou sala para começar.',
          style: TextStyle(color: theme.textMuted, fontSize: 14),
        ),
      );
    }

    final messages = chatController.messages;
    return Container(
      color: theme.stageBackground,
      child: Column(
        children: [
          ChatHeader(
            conversation: active,
            activeCrypto: chatController.activeCrypto,
            isRoomOwner: chatController.isCurrentUserRoomOwner,
            isFavorited: chatController.isFavorited(active),
            showInspector: showInspector,
            onManageRoom: () => onManageRoom(active),
            onToggleFavorite: () => chatController.toggleFavorite(active),
            onToggleInspector: onToggleInspector,
          ),
          Expanded(
            child: chatController.loadingMessages
                ? Center(
                    child: CircularProgressIndicator(color: theme.palette.main),
                  )
                : (messages.isEmpty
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
                        controller: scrollController,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 24,
                          vertical: 20,
                        ),
                        itemCount: messages.length,
                        itemBuilder: (context, index) {
                          final msg = messages[index];
                          final prev = index > 0 ? messages[index - 1] : null;
                          final currentDateLabel = msg.dateDividerLabel();
                          final prevDateLabel = prev?.dateDividerLabel();
                          final showDateDivider =
                              index == 0 || currentDateLabel != prevDateLabel;
                          final showHeader = index == 0 ||
                              showDateDivider ||
                              prev!.senderId != msg.senderId;
                          final senderName =
                              chatController.resolveMessageSenderName(msg);
                          final senderAvatar =
                              chatController.resolveMessageAvatarUrl(msg);
                          final senderPresence =
                              chatController.resolveMessagePresence(
                            msg,
                            myPresence,
                          );

                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (index == 0)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 10),
                                  child: Center(
                                    child: chatController.loadingOlderMessages
                                        ? Text(
                                            'Carregando mensagens anteriores...',
                                            style: TextStyle(
                                              color: theme.textMuted,
                                              fontSize: 12,
                                            ),
                                          )
                                        : (chatController.hasMoreMessages
                                            ? TextButton(
                                                onPressed: chatController
                                                    .loadOlderMessages,
                                                child: const Text(
                                                  'Carregar mensagens anteriores',
                                                ),
                                              )
                                            : Text(
                                                '📌 Início do histórico da conversa alcançado',
                                                style: TextStyle(
                                                  color: theme.textMuted,
                                                  fontSize: 12,
                                                ),
                                              )),
                                  ),
                                ),
                              if (showDateDivider &&
                                  currentDateLabel.isNotEmpty)
                                Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 12),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Divider(
                                          color: theme.borderSubtle,
                                          thickness: 1,
                                        ),
                                      ),
                                      Padding(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 12,
                                        ),
                                        child: Text(
                                          currentDateLabel,
                                          style: TextStyle(
                                            color: theme.textMuted,
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                      Expanded(
                                        child: Divider(
                                          color: theme.borderSubtle,
                                          thickness: 1,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ListenableBuilder(
                                listenable: mediaController,
                                builder: (_, _) => MessageRow(
                                  msg: msg,
                                  isRoom: active.isRoom,
                                  currentUserId: currentUserId,
                                  myDisplayName: myDisplayName,
                                  myAvatarUrl: myAvatarUrl,
                                  myPresence: myPresence,
                                  senderName: senderName,
                                  senderAvatarUrl: senderAvatar,
                                  senderPresence: senderPresence,
                                  showHeader: showHeader,
                                  isPlaying:
                                      mediaController.playingMessageId ==
                                          msg.id,
                                  canEdit: chatController.canEditMessage(
                                    msg,
                                    active,
                                  ),
                                  canDelete: chatController.canDeleteMessage(
                                    msg,
                                    active,
                                  ),
                                  onTapSender: () => onTapSender(
                                    userId: msg.senderId,
                                    name: senderName,
                                    avatarUrl: senderAvatar,
                                    role: msg.role,
                                    presence: senderPresence,
                                  ),
                                  onReport: () => onReportMessage(msg),
                                  onEdit: () => onEditMessage(msg),
                                  onDelete: () => onDeleteMessage(msg),
                                  onToggleLike: () =>
                                      chatController.toggleMessageLike(msg),
                                  onImageTap: msg.imageUrl != null
                                      ? () => onImageTap(msg.imageUrl!)
                                      : null,
                                  onActionTap: msg.attachmentUrl != null
                                      ? (msg.kind == ChatBubbleKind.audio
                                          ? () => onToggleAudioPlayback(msg)
                                          : () => onSaveAttachment(msg))
                                      : null,
                                ),
                              ),
                            ],
                          );
                        },
                      )),
          ),
          ChatComposer(
            controller: composerController,
            mediaController: mediaController,
            sending: chatController.sending,
            onPickAttachment: onPickAttachment,
            onStartRecording: onStartRecording,
            onCancelRecording: mediaController.cancelRecording,
            onStopAndSendRecording: onStopAndSendRecording,
            onSendMessage: onSendMessage,
          ),
        ],
      ),
    );
  }
}
