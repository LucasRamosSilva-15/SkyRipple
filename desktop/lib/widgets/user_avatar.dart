import 'dart:convert';
import 'dart:typed_data';
import 'package:material_ui/material_ui.dart';
import '../models/user_session.dart';
import '../theme/skyripple_theme.dart';

enum UserPresence {
  online,
  busy,
  away,
  offline,
}

class UserAvatar extends StatelessWidget {
  const UserAvatar({
    super.key,
    required this.label,
    this.avatarUrl,
    this.baseUrl,
    this.size = 40,
    this.presence,
    this.isRoom = false,
    this.ringColor,
    this.onTap,
  });

  final String label;
  final String? avatarUrl;
  final String? baseUrl;
  final double size;
  final UserPresence? presence;
  final bool isRoom;
  final Color? ringColor;
  final VoidCallback? onTap;

  static Uint8List? _decodeDataUrl(String raw) {
    if (!raw.startsWith('data:image/')) return null;
    final comma = raw.indexOf(',');
    if (comma < 0 || comma >= raw.length - 1) return null;
    try {
      final payload = raw.substring(comma + 1).replaceAll(RegExp(r'\s+'), '');
      return base64Decode(payload);
    } catch (_) {
      return null;
    }
  }

  String? _resolveNetworkUrl(String raw) {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    if (raw.startsWith('/')) {
      final origin = (baseUrl ?? DesktopPreferences.defaultApiUrl)
          .trim()
          .replaceFirst(RegExp(r'/api/?$'), '')
          .replaceFirst(RegExp(r'/$'), '');
      return '$origin$raw';
    }
    return null;
  }

  Color _presenceColor(SkyRippleTheme theme) {
    switch (presence) {
      case UserPresence.online:
        return theme.onlineGreen;
      case UserPresence.busy:
        return theme.busyRed;
      case UserPresence.away:
        return theme.awayAmber;
      case UserPresence.offline:
      case null:
        return theme.offlineSlate;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final palette = theme.palette;
    final ledSize = (size * 0.28).clamp(8.0, 14.0);
    final displayChar =
        isRoom ? '#' : (label.isNotEmpty ? label.trim()[0].toUpperCase() : '?');

    final trimmedUrl = avatarUrl?.trim() ?? '';
    final dataBytes = trimmedUrl.isNotEmpty ? _decodeDataUrl(trimmedUrl) : null;
    final networkUrl = (trimmedUrl.isNotEmpty && dataBytes == null)
        ? _resolveNetworkUrl(trimmedUrl)
        : null;
    final hasPhoto = dataBytes != null || networkUrl != null;

    final fallbackContent = Stack(
      children: [
        Positioned(
          top: 2,
          left: size * 0.18,
          right: size * 0.18,
          height: size * 0.32,
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(size),
              gradient: const LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Color(0x66FFFFFF),
                  Color(0x00FFFFFF),
                ],
              ),
            ),
          ),
        ),
        Center(
          child: Text(
            displayChar,
            style: TextStyle(
              color: Colors.white,
              fontSize: size * 0.40,
              fontWeight: FontWeight.w700,
              height: 1,
            ),
          ),
        ),
      ],
    );

    final avatar = SizedBox(
      width: size,
      height: size,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  palette.light,
                  palette.main,
                ],
              ),
              border: Border.all(
                color: ringColor ??
                    (theme.isDark
                        ? const Color(0x33FFFFFF)
                        : const Color(0xCCFFFFFF)),
                width: 1.5,
              ),
              boxShadow: [
                BoxShadow(
                  color: palette.main.withValues(alpha: 0.28),
                  blurRadius: 6,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: hasPhoto
                ? ClipOval(
                    child: dataBytes != null
                        ? Image.memory(
                            dataBytes,
                            width: size,
                            height: size,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => fallbackContent,
                          )
                        : Image.network(
                            networkUrl!,
                            width: size,
                            height: size,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => fallbackContent,
                          ),
                  )
                : fallbackContent,
          ),
          if (presence != null)
            Positioned(
              right: -1,
              bottom: -1,
              child: Container(
                width: ledSize,
                height: ledSize,
                decoration: BoxDecoration(
                  color: _presenceColor(theme),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: theme.panelSurface,
                    width: 2,
                  ),
                ),
              ),
            ),
        ],
      ),
    );

    if (onTap == null) {
      return avatar;
    }

    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: onTap,
        child: avatar,
      ),
    );
  }
}
