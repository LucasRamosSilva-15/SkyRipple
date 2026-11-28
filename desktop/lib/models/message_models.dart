import '../widgets/chat_bubble.dart';
import 'date_formatters.dart';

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
    final senderId = firstNonEmpty([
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
        : firstNonEmpty([
            json['sender'] is String ? json['sender'] : null,
            json['sender_name'],
            json['senderName'],
            json['author'],
            json['displayName'],
            json['name'],
            userObj?['displayName'],
            userObj?['name'],
            userObj?['username'],
            emailLocalPart(userObj?['email'] ?? json['email']),
          ], 'Usuário');
    final senderAvatarUrl = extractAvatarUrl(json, [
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
    final resolvedImageUrl = firstNonEmptyOrNull([
      json['image'],
      json['image_url'],
      json['imageUrl'],
    ]);
    final resolvedAttachmentUrl =
        hasAttachment ? firstNonEmptyOrNull([attachment['url']]) : null;
    final parsedCreatedAt = parseMessageDate(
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
      createdAt: parsedCreatedAt ?? parseMessageDate(json['time']),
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
