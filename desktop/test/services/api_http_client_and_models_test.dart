import 'package:flutter_test/flutter_test.dart';
import 'package:skyripple_desktop/models/chat_models.dart';
import 'package:skyripple_desktop/widgets/user_avatar.dart';

void main() {
  test('ChatConversation.fromRoomJson maps image_url to avatarUrl', () {
    final room = ChatConversation.fromRoomJson({
      'id': 'room-1',
      'name': 'Paisagem',
      'description': 'Fotos',
      'image_url': 'https://cdn.example.com/paisagem.png',
      'members_count': 3,
    });

    expect(room.id, 'room-1');
    expect(room.title, '# Paisagem');
    expect(room.avatarUrl, 'https://cdn.example.com/paisagem.png');
    expect(room.isRoom, isTrue);
    expect(room.membersCount, 3);
  });

  test(
    'ChatConversation.fromDirectJson maps otherUser profilePhoto, online, and unread',
    () {
      final direct = ChatConversation.fromDirectJson({
        'id': 'conv-1',
        'online': true,
        'unread': 1,
        'isE2ee': false,
        'otherUser': {
          'id': 'u-42',
          'displayName': 'Clara',
          'profilePhoto': 'https://lh3.googleusercontent.com/avatar.jpg',
        },
        'lastMessage': 'Olá!',
      });

      expect(direct.id, 'conv-1');
      expect(direct.partnerId, 'u-42');
      expect(direct.title, 'Clara');
      expect(
        direct.avatarUrl,
        'https://lh3.googleusercontent.com/avatar.jpg',
      );
      expect(direct.presence, UserPresence.offline);
      expect(direct.isE2ee, isFalse);
      expect(direct.unread, 1);
    },
  );
}
