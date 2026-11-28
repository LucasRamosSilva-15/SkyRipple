import 'package:flutter/foundation.dart';

import '../models/chat_models.dart';
import '../services/chat_service.dart';

enum NotificationTargetKind { direct, room }

enum NotificationFilterTab { all, unread, system }

class NotificationTarget {
  const NotificationTarget({
    required this.kind,
    required this.id,
  });

  final NotificationTargetKind kind;
  final String id;
}

class NotificationsController extends ChangeNotifier {
  NotificationsController({
    required this.chatClient,
    required this.apiUrl,
    required this.token,
  });

  final ChatApiClient chatClient;
  final String apiUrl;
  final String token;

  List<AppNotification> _items = const [];
  bool _isLoading = false;
  bool _disposed = false;
  NotificationFilterTab _filterTab = NotificationFilterTab.all;
  bool _soundEnabled = true;

  List<AppNotification> get items => _items;
  bool get isLoading => _isLoading;
  int get unreadCount => _items.where((n) => !n.read).length;
  int get systemCount => _items.where((n) => n.isSystem).length;
  NotificationFilterTab get filterTab => _filterTab;
  bool get soundEnabled => _soundEnabled;

  List<AppNotification> get filteredItems {
    switch (_filterTab) {
      case NotificationFilterTab.all:
        return _items;
      case NotificationFilterTab.unread:
        return _items.where((n) => !n.read).toList();
      case NotificationFilterTab.system:
        return _items.where((n) => n.isSystem).toList();
    }
  }

  void setFilterTab(NotificationFilterTab tab) {
    if (_filterTab == tab) return;
    _filterTab = tab;
    _safeNotify();
  }

  void setSoundEnabled(bool value) {
    if (_soundEnabled == value) return;
    _soundEnabled = value;
    _safeNotify();
  }

  void toggleSound() {
    _soundEnabled = !_soundEnabled;
    _safeNotify();
  }

  void removeItem(AppNotification notification) {
    _items = List.unmodifiable(
      _items.where((n) => n.id != notification.id).toList(),
    );
    _safeNotify();
  }

  void _safeNotify() {
    if (!_disposed) {
      notifyListeners();
    }
  }

  void setNotifications(List<AppNotification> notifications) {
    _items = List.unmodifiable(notifications);
    _safeNotify();
  }

  Future<void> loadNotifications() async {
    _isLoading = true;
    _safeNotify();
    try {
      final loaded = await chatClient.listNotifications(
        apiUrl: apiUrl,
        token: token,
      );
      _items = List.unmodifiable(loaded);
    } finally {
      _isLoading = false;
      _safeNotify();
    }
  }

  void handleIncomingNotification(Map<String, dynamic> payload) {
    final item = AppNotification.fromJson(payload);
    final exists =
        item.id.isNotEmpty && _items.any((existing) => existing.id == item.id);
    if (exists) return;
    _items = List.unmodifiable([item, ..._items]);
    _safeNotify();
  }

  Future<void> markRead(AppNotification notification) async {
    if (notification.read) return;
    _items = List.unmodifiable(
      _items
          .map((n) => n.id == notification.id ? n.copyWith(read: true) : n)
          .toList(),
    );
    _safeNotify();
    try {
      await chatClient.markNotificationRead(
        apiUrl: apiUrl,
        token: token,
        notificationId: notification.id,
      );
    } catch (_) {}
  }

  Future<void> markAllRead() async {
    if (unreadCount == 0) return;
    _items = List.unmodifiable(
      _items.map((n) => n.copyWith(read: true)).toList(),
    );
    _safeNotify();
    try {
      await chatClient.markAllNotificationsRead(
        apiUrl: apiUrl,
        token: token,
      );
    } catch (_) {}
  }

  Future<void> clearAll() async {
    if (_items.isEmpty) return;
    _items = const [];
    _safeNotify();
    try {
      await chatClient.clearNotifications(
        apiUrl: apiUrl,
        token: token,
      );
    } catch (_) {}
  }

  NotificationTarget? resolveNotificationTarget(String? link) {
    if (link == null || link.trim().isEmpty) return null;
    final parsed = Uri.tryParse(
      link.startsWith('http') ? link : 'http://local$link',
    );
    if (parsed == null) return null;

    final convId = parsed.queryParameters['conv'];
    if (convId != null && convId.isNotEmpty) {
      return NotificationTarget(
        kind: NotificationTargetKind.direct,
        id: convId,
      );
    }

    final roomId = parsed.queryParameters['room'];
    if (roomId != null && roomId.isNotEmpty) {
      return NotificationTarget(
        kind: NotificationTargetKind.room,
        id: roomId,
      );
    }

    return null;
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
