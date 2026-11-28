import '../widgets/chat_bubble.dart';
import '../widgets/user_avatar.dart';

String _firstNonEmpty(List<dynamic> candidates, String fallback) {
  for (final value in candidates) {
    if (value == null) continue;
    final text = value.toString().trim();
    if (text.isNotEmpty && text != 'null') {
      return text;
    }
  }
  return fallback;
}

String? _firstNonEmptyOrNull(List<dynamic> candidates) {
  for (final value in candidates) {
    if (value == null) continue;
    final text = value.toString().trim();
    if (text.isNotEmpty && text != 'null') {
      return text;
    }
  }
  return null;
}

String? _emailLocalPart(dynamic email) {
  if (email == null) return null;
  final text = email.toString().trim();
  if (text.isEmpty || text == 'null') return null;
  final at = text.indexOf('@');
  return at > 0 ? text.substring(0, at) : text;
}

String? _extractAvatarUrl(
  Map<String, dynamic> json, [
  List<Map<String, dynamic>?> nested = const [],
]) {
  final candidates = <dynamic>[
    json['profilePhoto'],
    json['profile_photo'],
    json['avatarUrl'],
    json['avatar_url'],
    json['avatar'],
    json['image_url'],
    json['imageUrl'],
    json['picture'],
  ];
  for (final obj in nested) {
    if (obj == null) continue;
    candidates.addAll([
      obj['profilePhoto'],
      obj['profile_photo'],
      obj['avatarUrl'],
      obj['avatar_url'],
      obj['avatar'],
      obj['image_url'],
      obj['imageUrl'],
      obj['picture'],
    ]);
  }
  return _firstNonEmptyOrNull(candidates);
}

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
    final isOnline = json['online'] == true;
    final partnerObj = json['partner'] is Map<String, dynamic>
        ? json['partner'] as Map<String, dynamic>
        : (json['otherUser'] is Map<String, dynamic>
            ? json['otherUser'] as Map<String, dynamic>
            : (json['user'] is Map<String, dynamic>
                ? json['user'] as Map<String, dynamic>
                : null));
    final name = _firstNonEmpty([
      json['name'],
      json['displayName'],
      partnerObj?['displayName'],
      partnerObj?['name'],
      json['username'],
      _emailLocalPart(json['email'] ?? partnerObj?['email']),
    ], 'Usuário');
    final avatar = _extractAvatarUrl(json, [partnerObj]);
    final lastMsgAt = _parseMessageDate(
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
      presence: isOnline ? UserPresence.online : UserPresence.offline,
      avatarUrl: avatar,
      isE2ee: json['isE2ee'] == true,
      unread: (json['unread'] is num) ? (json['unread'] as num).toInt() : 0,
      subtitle: isOnline ? 'Online agora' : 'Offline',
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
      avatarUrl: _extractAvatarUrl(json),
      subtitle: members > 0 ? '$members membros • $desc' : desc,
      membersCount: members,
    );
  }
}

DateTime? _parseMessageDate(dynamic raw) {
  if (raw == null) return null;
  if (raw is DateTime) return raw.toLocal();
  final text = raw.toString().trim();
  if (text.isEmpty || text == 'null') return null;
  final normalized = text.contains(' ') && !text.contains('T')
      ? '${text.replaceFirst(' ', 'T')}Z'
      : text;
  final parsed = DateTime.tryParse(normalized);
  return parsed?.toLocal();
}

String _twoDigits(int n) => n.toString().padLeft(2, '0');

const _ptMonths = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

String formatMessageDateDivider(DateTime? dt, {DateTime? now}) {
  if (dt == null) return 'Hoje';
  final ref = now ?? DateTime.now();
  final targetDay = DateTime(dt.year, dt.month, dt.day);
  final today = DateTime(ref.year, ref.month, ref.day);
  final diff = today.difference(targetDay).inDays;
  if (diff == 0) return 'Hoje';
  if (diff == 1) return 'Ontem';
  final monthName = _ptMonths[dt.month - 1];
  if (dt.year == ref.year) {
    return '${_twoDigits(dt.day)} de $monthName';
  }
  return '${_twoDigits(dt.day)} de $monthName de ${dt.year}';
}

String formatMessageHourMinute(DateTime? dt, String fallbackTime) {
  if (dt != null) {
    return '${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  return fallbackTime.isNotEmpty ? fallbackTime : '';
}

String formatMessageFullDateTime(DateTime? dt, String fallbackTime) {
  if (dt != null) {
    return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}/${dt.year} às ${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  return fallbackTime;
}

String formatConversationRosterTimestamp(
  DateTime? dt,
  String fallbackTime, {
  DateTime? now,
}) {
  if (dt == null) return fallbackTime;
  final ref = now ?? DateTime.now();
  final targetDay = DateTime(dt.year, dt.month, dt.day);
  final today = DateTime(ref.year, ref.month, ref.day);
  final diff = today.difference(targetDay).inDays;
  if (diff == 0) {
    return '${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  if (diff == 1) {
    return 'Ontem';
  }
  if (dt.year == ref.year) {
    return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}';
  }
  final shortYear = (dt.year % 100).toString().padLeft(2, '0');
  return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}/$shortYear';
}

class MessageHistoryPage {
  const MessageHistoryPage({
    required this.messages,
    this.hasMore = false,
    this.nextCursor,
  });

  final List<ChatMessage> messages;
  final bool hasMore;
  final String? nextCursor;
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.text,
    required this.timestamp,
    required this.isSent,
    this.createdAt,
    this.senderAvatarUrl,
    this.imageUrl,
    this.attachmentUrl,
    this.role,
    this.kind = ChatBubbleKind.text,
    this.fileName,
    this.fileSize,
    this.isEncrypted = false,
    this.decryptFailed = false,
    this.likes = const [],
    this.isEdited = false,
  });

  final String id;
  final String senderId;
  final String senderName;
  final String text;
  final String timestamp;
  final bool isSent;
  final DateTime? createdAt;
  final String? senderAvatarUrl;
  final String? imageUrl;
  final String? attachmentUrl;
  final String? role;
  final ChatBubbleKind kind;
  final String? fileName;
  final String? fileSize;
  final bool isEncrypted;
  final bool decryptFailed;
  final List<String> likes;
  final bool isEdited;

  ChatMessage copyWith({
    String? text,
    String? imageUrl,
    String? attachmentUrl,
    ChatBubbleKind? kind,
    String? fileName,
    String? fileSize,
    bool? isEncrypted,
    bool? decryptFailed,
    List<String>? likes,
    bool? isEdited,
  }) {
    return ChatMessage(
      id: id,
      senderId: senderId,
      senderName: senderName,
      text: text ?? this.text,
      timestamp: timestamp,
      isSent: isSent,
      createdAt: createdAt,
      senderAvatarUrl: senderAvatarUrl,
      imageUrl: imageUrl ?? this.imageUrl,
      attachmentUrl: attachmentUrl ?? this.attachmentUrl,
      role: role,
      kind: kind ?? this.kind,
      fileName: fileName ?? this.fileName,
      fileSize: fileSize ?? this.fileSize,
      isEncrypted: isEncrypted ?? this.isEncrypted,
      decryptFailed: decryptFailed ?? this.decryptFailed,
      likes: likes ?? this.likes,
      isEdited: isEdited ?? this.isEdited,
    );
  }

  String get formattedTime => formatMessageHourMinute(createdAt, timestamp);
  String get fullDateTime => formatMessageFullDateTime(createdAt, timestamp);
  String dateDividerLabel({DateTime? now}) =>
      formatMessageDateDivider(createdAt, now: now);

  factory ChatMessage.fromJson(
    Map<String, dynamic> json, {
    required String currentUserId,
  }) {
    final userObj = json['user'] is Map<String, dynamic>
        ? json['user'] as Map<String, dynamic>
        : (json['User'] is Map<String, dynamic>
            ? json['User'] as Map<String, dynamic>
            : (json['sender'] is Map<String, dynamic>
                ? json['sender'] as Map<String, dynamic>
                : null));
    final senderId = _firstNonEmpty([
      json['user_id'],
      json['userId'],
      json['sender_id'],
      json['senderId'],
      userObj?['id'],
    ], '');
    final isMe = json['isMe'] == true ||
        (currentUserId.isNotEmpty && senderId == currentUserId);
    final senderName = isMe
        ? 'Você'
        : _firstNonEmpty([
            json['sender'] is String ? json['sender'] : null,
            json['sender_name'],
            json['senderName'],
            json['author'],
            json['displayName'],
            json['name'],
            userObj?['displayName'],
            userObj?['name'],
            userObj?['username'],
            _emailLocalPart(userObj?['email'] ?? json['email']),
          ], 'Usuário');
    final senderAvatarUrl = _extractAvatarUrl(json, [
      userObj,
      json['sender'] is Map<String, dynamic>
          ? json['sender'] as Map<String, dynamic>
          : null,
      json['otherUser'] is Map<String, dynamic>
          ? json['otherUser'] as Map<String, dynamic>
          : null,
    ]);
    final attachment = json['attachment'];
    final hasAttachment = attachment is Map<String, dynamic>;
    final mime = hasAttachment
        ? (attachment['mimeType'] ?? attachment['type'] ?? '').toString()
        : '';
    final isAudio = mime.startsWith('audio/');
    final resolvedImageUrl = _firstNonEmptyOrNull([
      json['image'],
      json['image_url'],
      json['imageUrl'],
    ]);
    final resolvedAttachmentUrl =
        hasAttachment ? _firstNonEmptyOrNull([attachment['url']]) : null;
    final parsedCreatedAt = _parseMessageDate(
      json['created_at'] ?? json['createdAt'] ?? json['timestamp'],
    );
    final rawTime = (json['time'] ?? '').toString();
    final timeFallback = rawTime.isNotEmpty && rawTime != 'null'
        ? rawTime
        : formatMessageHourMinute(parsedCreatedAt, '');
    return ChatMessage(
      id: (json['messageId'] ?? json['id'] ?? '').toString(),
      senderId: senderId,
      senderName: senderName,
      senderAvatarUrl: senderAvatarUrl,
      imageUrl: resolvedImageUrl,
      attachmentUrl: resolvedAttachmentUrl,
      text: (json['text'] ?? json['content'] ?? json['message'] ?? '')
          .toString(),
      timestamp: timeFallback,
      isSent: isMe,
      createdAt: parsedCreatedAt ?? _parseMessageDate(json['time']),
      role: _mapRole(json['role']?.toString()),
      kind: resolvedImageUrl != null
          ? ChatBubbleKind.image
          : (isAudio
              ? ChatBubbleKind.audio
              : (hasAttachment
                  ? ChatBubbleKind.attachment
                  : ChatBubbleKind.text)),
      fileName: hasAttachment ? attachment['name']?.toString() : null,
      fileSize: hasAttachment && attachment['size'] is num
          ? '${((attachment['size'] as num) / (1024 * 1024)).toStringAsFixed(1)} MB'
          : null,
      likes: json['likes'] is List
          ? (json['likes'] as List<dynamic>).map((e) => e.toString()).toList()
          : const [],
      isEdited: json['edited'] == true || json['isEdited'] == true,
    );
  }

  static String? _mapRole(String? raw) {
    if (raw == 'owner') return 'Dono';
    if (raw == 'moderator' || raw == 'mod') return 'Mod';
    return null;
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
  }) {
    return RoomMember(
      id: id,
      name: name,
      presence: presence ?? this.presence,
      avatarUrl: avatarUrl,
      role: role,
    );
  }

  factory RoomMember.fromJson(Map<String, dynamic> json) {
    final userObj = json['user'] is Map<String, dynamic>
        ? json['user'] as Map<String, dynamic>
        : (json['User'] is Map<String, dynamic>
            ? json['User'] as Map<String, dynamic>
            : json);
    final rawRole = (json['role'] ?? '').toString();
    String? mappedRole;
    if (rawRole == 'owner') {
      mappedRole = 'Dono';
    } else if (rawRole == 'moderator' || rawRole == 'mod') {
      mappedRole = 'Mod';
    }
    final isOnline = json['online'] == true || json['isOnline'] == true;
    return RoomMember(
      id: _firstNonEmpty([userObj['id'], json['user_id'], json['id']], ''),
      name: _firstNonEmpty([
        userObj['displayName'],
        userObj['name'],
        json['displayName'],
        json['name'],
        _emailLocalPart(userObj['email'] ?? json['email']),
      ], 'Membro'),
      presence: isOnline ? UserPresence.online : UserPresence.offline,
      avatarUrl: _extractAvatarUrl(json, [userObj]),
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
      name: _firstNonEmpty([
        json['displayName'],
        json['name'],
        _emailLocalPart(json['email']),
      ], 'Usuário'),
      email: (json['email'] ?? '').toString(),
      online: json['online'] == true || json['isOnline'] == true,
      avatarUrl: _extractAvatarUrl(json),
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

class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.content,
    required this.read,
    this.link,
    this.createdAt,
  });

  final String id;
  final String type;
  final String title;
  final String content;
  final bool read;
  final String? link;
  final DateTime? createdAt;

  String get formattedTime {
    if (createdAt == null) return '';
    return formatMessageFullDateTime(createdAt, '');
  }

  AppNotification copyWith({bool? read}) {
    return AppNotification(
      id: id,
      type: type,
      title: title,
      content: content,
      read: read ?? this.read,
      link: link,
      createdAt: createdAt,
    );
  }

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? 'system').toString(),
      title: (json['title'] ?? 'Notificação').toString(),
      content: (json['content'] ?? '').toString(),
      read: json['read'] == true || json['is_read'] == true,
      link: _firstNonEmptyOrNull([json['link']]),
      createdAt: _parseMessageDate(
        json['time'] ?? json['created_at'] ?? json['createdAt'],
      ),
    );
  }
}
