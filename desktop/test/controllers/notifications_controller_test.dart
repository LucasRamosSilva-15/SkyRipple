import 'package:flutter_test/flutter_test.dart';
import 'package:skyripple_desktop/controllers/notifications_controller.dart';
import 'package:skyripple_desktop/services/chat_service.dart';

class _StubNotificationsChatClient implements ChatApiClient {
  int markReadCalls = 0;
  int markAllReadCalls = 0;
  int clearCalls = 0;

  @override
  Future<void> markNotificationRead({
    required String apiUrl,
    required String token,
    required String notificationId,
  }) async {
    markReadCalls++;
  }

  @override
  Future<void> markAllNotificationsRead({
    required String apiUrl,
    required String token,
  }) async {
    markAllReadCalls++;
  }

  @override
  Future<void> clearNotifications({
    required String apiUrl,
    required String token,
  }) async {
    clearCalls++;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test(
    'deduplicates incoming notifications, updates unreadCount, and marks/clears',
    () async {
      final client = _StubNotificationsChatClient();
      final controller = NotificationsController(
        chatClient: client,
        apiUrl: 'http://localhost:3000',
        token: 'tok',
      );

      controller.handleIncomingNotification({
        'id': 'n1',
        'title': 'Nova mensagem',
        'content': 'Oi',
        'read': false,
        'link': '/directs?conv=d1',
      });
      controller.handleIncomingNotification({
        'id': 'n1',
        'title': 'Duplicada',
        'content': 'Oi',
        'read': false,
      });
      controller.handleIncomingNotification({
        'id': 'n2',
        'title': 'Menção',
        'content': '@Lucas',
        'read': false,
        'link': '/rooms?room=r1',
      });

      expect(controller.items.length, 2);
      expect(controller.unreadCount, 2);

      await controller.markRead(controller.items.first);
      expect(controller.unreadCount, 1);
      expect(client.markReadCalls, 1);

      await controller.markAllRead();
      expect(controller.unreadCount, 0);
      expect(client.markAllReadCalls, 1);

      await controller.clearAll();
      expect(controller.items, isEmpty);
      expect(client.clearCalls, 1);

      controller.dispose();
    },
  );

  test('resolveNotificationTarget parses direct and room links cleanly', () {
    final client = _StubNotificationsChatClient();
    final controller = NotificationsController(
      chatClient: client,
      apiUrl: 'http://localhost:3000',
      token: 'tok',
    );

    final directTarget =
        controller.resolveNotificationTarget('/directs?conv=conv-123');
    expect(directTarget?.kind, NotificationTargetKind.direct);
    expect(directTarget?.id, 'conv-123');

    final roomTarget =
        controller.resolveNotificationTarget('https://app.local/rooms?room=r9');
    expect(roomTarget?.kind, NotificationTargetKind.room);
    expect(roomTarget?.id, 'r9');

    expect(controller.resolveNotificationTarget(null), isNull);
    expect(controller.resolveNotificationTarget(''), isNull);
    expect(controller.resolveNotificationTarget('/settings'), isNull);

    controller.dispose();
  });

  test('filters by Todas, Não Lidas, and Sistema and toggles sound preference',
      () async {
    final client = _StubNotificationsChatClient();
    final controller = NotificationsController(
      chatClient: client,
      apiUrl: 'http://localhost:3000',
      token: 'tok',
    );

    controller.handleIncomingNotification({
      'id': 'n-msg',
      'type': 'message',
      'title': 'Mensagem direta',
      'content': 'Oi!',
      'read': false,
    });
    controller.handleIncomingNotification({
      'id': 'n-sys',
      'type': 'system',
      'title': 'Atualização do sistema',
      'content': 'Versão nova disponível',
      'read': true,
    });
    controller.handleIncomingNotification({
      'id': 'n-info',
      'type': 'info',
      'title': 'Aviso',
      'content': 'Manutenção programada',
      'read': false,
    });

    expect(controller.items.length, 3);
    expect(controller.unreadCount, 2);
    expect(controller.systemCount, 2);
    expect(controller.filteredItems.length, 3);

    controller.setFilterTab(NotificationFilterTab.unread);
    expect(controller.filteredItems.map((e) => e.id).toList(), [
      'n-info',
      'n-msg',
    ]);

    controller.setFilterTab(NotificationFilterTab.system);
    expect(controller.filteredItems.map((e) => e.id).toList(), [
      'n-info',
      'n-sys',
    ]);

    controller.setFilterTab(NotificationFilterTab.all);
    expect(controller.filteredItems.length, 3);

    expect(controller.soundEnabled, isTrue);
    controller.toggleSound();
    expect(controller.soundEnabled, isFalse);
    controller.setSoundEnabled(true);
    expect(controller.soundEnabled, isTrue);

    controller.dispose();
  });
}
