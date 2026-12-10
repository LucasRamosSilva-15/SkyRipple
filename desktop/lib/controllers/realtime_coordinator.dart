import '../services/realtime_service.dart';
import 'chat_shell_controller.dart';
import 'notifications_controller.dart';

class RealtimeCoordinator {
  RealtimeCoordinator({
    required this.realtimeClient,
    required this.chatController,
    required this.notificationsController,
    required this.apiUrl,
    required this.token,
    required this.userId,
  });

  final RealtimeClient realtimeClient;
  final ChatShellController chatController;
  final NotificationsController notificationsController;
  final String apiUrl;
  final String token;
  final String userId;

  bool _disposed = false;

  void connect() {
    if (_disposed) return;
    realtimeClient.connect(
      apiUrl: apiUrl,
      token: token,
      userId: userId,
      onOnlineUsers: (ids) {
        if (!_disposed) {
          chatController.handleOnlineUsers(ids);
        }
      },
      onMessage: (payload) {
        if (!_disposed) {
          chatController.handleIncomingMessage(payload);
        }
      },
      onMessageDeleted: (messageId) {
        if (!_disposed) {
          chatController.handleMessageDeleted(messageId);
        }
      },
      onMessageEdited: (messageId, newContent) {
        if (!_disposed) {
          chatController.handleMessageEdited(messageId, newContent);
        }
      },
      onLikeToggled: (messageId, likerId) {
        if (!_disposed) {
          chatController.handleLikeToggled(messageId, likerId);
        }
      },
      onRoomPresenceUpdated: (roomId, onlineUserIds, onlineCount) {
        if (!_disposed) {
          chatController.handleRoomPresenceUpdated(
            roomId,
            onlineUserIds,
            onlineCount,
          );
        }
      },
      onUserPresenceChanged: (uid, isOnline) {
        if (!_disposed) {
          chatController.handleUserPresenceChanged(uid, isOnline);
        }
      },
      onNotification: (payload) {
        if (!_disposed) {
          notificationsController.handleIncomingNotification(payload);
        }
      },
    );
  }

  void dispose() {
    _disposed = true;
    realtimeClient.dispose();
  }
}
