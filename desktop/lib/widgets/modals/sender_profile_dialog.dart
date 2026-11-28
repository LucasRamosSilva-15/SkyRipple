import 'package:material_ui/material_ui.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../shell/role_pill_badge.dart';
import '../user_avatar.dart';

class SenderProfileDialog extends StatelessWidget {
  const SenderProfileDialog({
    super.key,
    required this.name,
    required this.avatarUrl,
    required this.role,
    required this.presence,
    required this.canSendDirect,
    this.onSendDirect,
  });

  final String name;
  final String? avatarUrl;
  final String? role;
  final UserPresence presence;
  final bool canSendDirect;
  final Future<void> Function()? onSendDirect;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final statusLabel =
        presence == UserPresence.online ? 'Online agora' : 'Offline';

    return Dialog(
      backgroundColor: theme.panelSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: theme.borderSubtle),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 400),
        child: Padding(
          padding: const EdgeInsets.all(22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              UserAvatar(
                label: name,
                avatarUrl: avatarUrl,
                size: 64,
                presence: presence,
              ),
              const SizedBox(height: 12),
              Text(
                name,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                statusLabel,
                style: TextStyle(
                  color: presence == UserPresence.online
                      ? theme.onlineGreen
                      : theme.textMuted,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (role != null) ...[
                const SizedBox(height: 8),
                RolePillBadge(role: role!),
              ],
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  AeroButton(
                    label: 'Fechar',
                    variant: AeroButtonVariant.secondary,
                    height: 36,
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  if (canSendDirect && onSendDirect != null) ...[
                    const SizedBox(width: 8),
                    AeroButton(
                      label: 'Enviar Direct',
                      height: 36,
                      onPressed: () async {
                        final nav = Navigator.of(context);
                        await onSendDirect!();
                        if (nav.mounted) {
                          nav.pop();
                        }
                      },
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
