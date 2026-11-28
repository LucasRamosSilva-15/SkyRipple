import '../theme/skyripple_theme.dart';
import '../widgets/user_avatar.dart';

class SkyRippleUser {
  const SkyRippleUser({
    required this.id,
    required this.name,
    required this.email,
    this.avatarUrl,
    this.hasPassword = true,
  });

  final String id;
  final String name;
  final String email;
  final String? avatarUrl;
  final bool hasPassword;

  factory SkyRippleUser.fromJson(Map<String, dynamic> json) {
    final metadata = json['user_metadata'] is Map<String, dynamic>
        ? json['user_metadata'] as Map<String, dynamic>
        : null;
    String? resolvedAvatar;
    for (final candidate in [
      json['profilePhoto'],
      json['profile_photo'],
      json['avatarUrl'],
      json['avatar_url'],
      json['avatar'],
      json['picture'],
      json['image_url'],
      json['imageUrl'],
      metadata?['avatar_url'],
      metadata?['picture'],
    ]) {
      if (candidate == null) continue;
      final text = candidate.toString().trim();
      if (text.isNotEmpty && text != 'null') {
        resolvedAvatar = text;
        break;
      }
    }
    return SkyRippleUser(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      name: (json['displayName'] ?? json['name'] ?? json['nome'] ?? 'Usuário')
          .toString(),
      email: (json['email'] ?? '').toString(),
      avatarUrl: resolvedAvatar,
      hasPassword: json['hasPassword'] != false,
    );
  }

  SkyRippleUser copyWith({
    String? name,
    String? email,
    String? avatarUrl,
    bool? hasPassword,
  }) {
    return SkyRippleUser(
      id: id,
      name: name ?? this.name,
      email: email ?? this.email,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      hasPassword: hasPassword ?? this.hasPassword,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'email': email,
      if (avatarUrl != null) 'avatar_url': avatarUrl,
      'hasPassword': hasPassword,
    };
  }
}

class AuthResult {
  AuthResult({
    required this.user,
    required this.token,
    bool? hasPassword,
  }) : hasPassword = hasPassword ?? user.hasPassword;

  final SkyRippleUser user;
  final String token;
  final bool hasPassword;
}

class DesktopPreferences {
  const DesktopPreferences({
    this.isDark = false,
    this.accent = SkyRippleAccent.blue,
    this.presence = UserPresence.online,
    this.apiUrl = defaultApiUrl,
    this.bio = defaultBio,
    this.notificationSoundEnabled = true,
  });

  static const String defaultApiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'https://webchat-9vqr.onrender.com/api',
  );
  static const String defaultBio = 'Construindo ideias para conectar pessoas';

  final bool isDark;
  final SkyRippleAccent accent;
  final UserPresence presence;
  final String apiUrl;
  final String bio;
  final bool notificationSoundEnabled;

  DesktopPreferences copyWith({
    bool? isDark,
    SkyRippleAccent? accent,
    UserPresence? presence,
    String? apiUrl,
    String? bio,
    bool? notificationSoundEnabled,
  }) {
    return DesktopPreferences(
      isDark: isDark ?? this.isDark,
      accent: accent ?? this.accent,
      presence: presence ?? this.presence,
      apiUrl: apiUrl ?? this.apiUrl,
      bio: bio ?? this.bio,
      notificationSoundEnabled:
          notificationSoundEnabled ?? this.notificationSoundEnabled,
    );
  }

  factory DesktopPreferences.fromJson(Map<String, dynamic> json) {
    final accentName = json['accent']?.toString();
    final presenceName = json['presence']?.toString();
    final rawBio = json['bio']?.toString().trim();
    return DesktopPreferences(
      isDark: json['isDark'] == true,
      accent: SkyRippleAccent.values.firstWhere(
        (e) => e.name == accentName,
        orElse: () => SkyRippleAccent.blue,
      ),
      presence: UserPresence.values.firstWhere(
        (e) => e.name == presenceName,
        orElse: () => UserPresence.online,
      ),
      apiUrl: (json['apiUrl']?.toString().trim().isNotEmpty ?? false)
          ? json['apiUrl'].toString().trim()
          : defaultApiUrl,
      bio: (rawBio != null && rawBio.isNotEmpty) ? rawBio : defaultBio,
      notificationSoundEnabled: json['notificationSoundEnabled'] != false,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'isDark': isDark,
      'accent': accent.name,
      'presence': presence.name,
      'apiUrl': apiUrl,
      'bio': bio,
      'notificationSoundEnabled': notificationSoundEnabled,
    };
  }
}

class StoredSession {
  const StoredSession({
    this.token,
    this.user,
    this.preferences = const DesktopPreferences(),
  });

  final String? token;
  final SkyRippleUser? user;
  final DesktopPreferences preferences;
}
