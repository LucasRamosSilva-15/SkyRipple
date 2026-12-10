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

  test(
    'RoomMember.fromJson extracts avatarUrl from nested user, User, and member',
    () {
      final fromUser = RoomMember.fromJson({
        'role': 'owner',
        'user': {
          'id': 'u-1',
          'displayName': 'Gustavo Lobão',
          'profilePhoto': 'https://cdn.example.com/gustavo.png',
        },
      });
      final fromMember = RoomMember.fromJson({
        'role': 'moderator',
        'member': {
          'id': 'u-2',
          'name': 'Lucas Ramos Silva',
          'avatar_url': 'https://cdn.example.com/lucas.png',
        },
      });

      expect(fromUser.id, 'u-1');
      expect(fromUser.role, 'Dono');
      expect(fromUser.avatarUrl, 'https://cdn.example.com/gustavo.png');

      expect(fromMember.id, 'u-2');
      expect(fromMember.role, 'Mod');
      expect(fromMember.avatarUrl, 'https://cdn.example.com/lucas.png');
    },
  );
}
