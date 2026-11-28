import '../widgets/user_avatar.dart';
import 'date_formatters.dart';

class ChatConversation {
  const ChatConversation({
    required this.id,
    required this.title,
    required this.preview,
    required this.timestamp,
    required this.isRoom,
    this.presence,
    this.avatarUrl,
    this.isE2ee = false,
    this.unread = 0,
    this.subtitle = '',
    this.partnerId,
    this.membersCount = 0,
  });

  final String id;
  final String title;
  final String preview;
  final String timestamp;
  final bool isRoom;
  final UserPresence? presence;
  final String? avatarUrl;
  final bool isE2ee;
  final int unread;
  final String subtitle;
  final String? partnerId;
  final int membersCount;

  ChatConversation copyWith({
    String? preview,
    String? timestamp,
    UserPresence? presence,
    String? avatarUrl,
    bool? isE2ee,
    int? unread,
    String? subtitle,
  }) {
    return ChatConversation(
      id: id,
      title: title,
      preview: preview ?? this.preview,
      timestamp: timestamp ?? this.timestamp,
      isRoom: isRoom,
      presence: presence ?? this.presence,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      isE2ee: isE2ee ?? this.isE2ee,
      unread: unread ?? this.unread,
      subtitle: subtitle ?? this.subtitle,
      partnerId: partnerId,
      membersCount: membersCount,
    );
  }

  factory ChatConversation.fromDirectJson(Map<String, dynamic> json) {
    final partnerObj = json['partner'] is Map<String, dynamic>
        ? json['partner'] as Map<String, dynamic>
        : (json['otherUser'] is Map<String, dynamic>
            ? json['otherUser'] as Map<String, dynamic>
            : (json['user'] is Map<String, dynamic>
                ? json['user'] as Map<String, dynamic>
                : null));
    final name = firstNonEmpty([
      json['name'],
      json['displayName'],
      partnerObj?['displayName'],
      partnerObj?['name'],
      json['username'],
      emailLocalPart(json['email'] ?? partnerObj?['email']),
    ], 'Usuário');
    final avatar = extractAvatarUrl(json, [partnerObj]);
    final lastMsgAt = parseMessageDate(
      json['lastMessageAt'] ??
          json['last_message_at'] ??
          json['createdAt'] ??
          json['created_at'] ??
          json['updatedAt'] ??
          json['updated_at'],
    );
    final rawTime = (json['time'] ?? '').toString();
    final rawPreview = (json['lastMessage'] ?? 'Conversa iniciada').toString();
    final preview = rawPreview.startsWith('e2ee:')
        ? '🔒 Mensagem criptografada'
        : rawPreview;
    final resolvedTime = lastMsgAt != null
        ? formatConversationRosterTimestamp(lastMsgAt, rawTime)
        : (preview == 'Conversa iniciada' &&
                rawTime.contains(':') &&
                !rawTime.contains('/')
            ? ''
            : rawTime);
    return ChatConversation(
      id: (json['id'] ?? '').toString(),
      title: name,
      preview: preview,
      timestamp: resolvedTime,
      isRoom: false,
      presence: UserPresence.offline,
      avatarUrl: avatar,
      isE2ee: false,
      unread: (json['unread'] is num) ? (json['unread'] as num).toInt() : 0,
      subtitle: 'Offline',
      partnerId: (json['partnerId'] ?? partnerObj?['id'])?.toString(),
    );
  }

  factory ChatConversation.fromRoomJson(Map<String, dynamic> json) {
    final name = (json['name'] ?? 'Sala').toString();
    final members = (json['members_count'] is num)
        ? (json['members_count'] as num).toInt()
        : 0;
    final desc = (json['description'] ?? json['category'] ?? 'Sala temática')
        .toString();
    return ChatConversation(
      id: (json['id'] ?? '').toString(),
      title: name.startsWith('#') ? name : '# $name',
      preview: desc,
      timestamp: members > 0 ? '$members membros' : '',
      isRoom: true,
      avatarUrl: extractAvatarUrl(json),
      subtitle: members > 0 ? '$members membros • $desc' : desc,
      membersCount: members,
    );
  }
}

class RoomMember {
  const RoomMember({
    required this.id,
    required this.name,
    required this.presence,
    this.avatarUrl,
    this.role,
  });

  final String id;
  final String name;
  final UserPresence presence;
  final String? avatarUrl;
  final String? role;

  RoomMember copyWith({
    UserPresence? presence,
    String? avatarUrl,
  }) {
    return RoomMember(
      id: id,
      name: name,
      presence: presence ?? this.presence,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      role: role,
    );
  }

  factory RoomMember.fromJson(Map<String, dynamic> json) {
    final userObj = json['user'] is Map<String, dynamic>
        ? json['user'] as Map<String, dynamic>
        : (json['User'] is Map<String, dynamic>
            ? json['User'] as Map<String, dynamic>
            : (json['member'] is Map<String, dynamic>
                ? json['member'] as Map<String, dynamic>
                : json));
    final memberObj = json['member'] is Map<String, dynamic>
        ? json['member'] as Map<String, dynamic>
        : null;
    final rawRole = (json['role'] ?? '').toString();
    String? mappedRole;
    if (rawRole == 'owner') {
      mappedRole = 'Dono';
    } else if (rawRole == 'moderator' || rawRole == 'mod') {
      mappedRole = 'Mod';
    }
    final isOnline = json['online'] == true || json['isOnline'] == true;
    return RoomMember(
      id: firstNonEmpty([userObj['id'], json['user_id'], json['id']], ''),
      name: firstNonEmpty([
        userObj['displayName'],
        userObj['name'],
        json['displayName'],
        json['name'],
        emailLocalPart(userObj['email'] ?? json['email']),
      ], 'Membro'),
      presence: isOnline ? UserPresence.online : UserPresence.offline,
      avatarUrl: extractAvatarUrl(json, [userObj, memberObj]),
      role: mappedRole,
    );
  }
}

class DirectoryUser {
  const DirectoryUser({
    required this.id,
    required this.name,
    required this.email,
    required this.online,
    this.avatarUrl,
  });

  final String id;
  final String name;
  final String email;
  final bool online;
  final String? avatarUrl;

  factory DirectoryUser.fromJson(Map<String, dynamic> json) {
    return DirectoryUser(
      id: (json['id'] ?? '').toString(),
      name: firstNonEmpty([
        json['displayName'],
        json['name'],
        emailLocalPart(json['email']),
      ], 'Usuário'),
      email: (json['email'] ?? '').toString(),
      online: json['online'] == true || json['isOnline'] == true,
      avatarUrl: extractAvatarUrl(json),
    );
  }
}

class FavoriteItem {
  const FavoriteItem({
    required this.id,
    required this.title,
    required this.subtitle,
    this.itemType = 'room',
  });

  final String id;
  final String title;
  final String subtitle;
  final String itemType;

  bool get isRoom => itemType == 'room';

  factory FavoriteItem.fromJson(Map<String, dynamic> json) {
    final itemType = (json['item_type'] ?? json['itemType'] ?? 'room')
        .toString();
    final title = (json['title'] ??
            json['name'] ??
            json['label'] ??
            'Item favoritado')
        .toString();
    return FavoriteItem(
      id: (json['item_id'] ?? json['itemId'] ?? json['id'] ?? '').toString(),
      title: title,
      subtitle: itemType == 'room' ? 'Sala temática' : 'Conversa direta',
      itemType: itemType,
    );
  }
}
