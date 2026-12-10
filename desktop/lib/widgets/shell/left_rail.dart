import 'package:material_ui/material_ui.dart';
import '../../theme/skyripple_theme.dart';
import '../user_avatar.dart';

enum LeftNavTab {
  directs,
  rooms,
  favorites,
}

class LeftRail extends StatelessWidget {
  const LeftRail({
    super.key,
    required this.displayName,
    required this.avatarUrl,
    required this.myPresence,
    required this.activeTab,
    required this.unreadMessagesCount,
    required this.unreadNotificationsCount,
    required this.onPresenceChanged,
    required this.onSelectDirects,
    required this.onSelectRooms,
    required this.onSelectFavorites,
    required this.onOpenNotifications,
    required this.onRefresh,
    required this.onToggleTheme,
    required this.onOpenSettings,
  });

  final String displayName;
  final String? avatarUrl;
  final UserPresence myPresence;
  final LeftNavTab activeTab;
  final int unreadMessagesCount;
  final int unreadNotificationsCount;
  final ValueChanged<UserPresence> onPresenceChanged;
  final VoidCallback onSelectDirects;
  final VoidCallback onSelectRooms;
  final VoidCallback onSelectFavorites;
  final VoidCallback onOpenNotifications;
  final VoidCallback onRefresh;
  final VoidCallback onToggleTheme;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Container(
      width: 68,
      decoration: BoxDecoration(
        color: theme.railBackground,
        border: Border(right: BorderSide(color: theme.borderSubtle)),
      ),
      padding: const EdgeInsets.symmetric(vertical: 14),
      child: Column(
        children: [
          PopupMenuButton<UserPresence>(
            tooltip: 'Alterar status',
            onSelected: onPresenceChanged,
            itemBuilder: (context) => [
              _presenceMenuItem(
                UserPresence.online,
                'Online',
                theme.onlineGreen,
              ),
              _presenceMenuItem(
                UserPresence.busy,
                'Ocupado',
                theme.busyRed,
              ),
              _presenceMenuItem(
                UserPresence.away,
                'Ausente',
                theme.awayAmber,
              ),
              _presenceMenuItem(
                UserPresence.offline,
                'Invisível',
                theme.offlineSlate,
              ),
            ],
            child: UserAvatar(
              label: displayName,
              avatarUrl: avatarUrl,
              size: 40,
              presence: myPresence,
            ),
          ),
          const SizedBox(height: 18),
          _RailIconButton(
            icon: Icons.chat_bubble_rounded,
            tooltip: 'Directs',
            active: activeTab == LeftNavTab.directs,
            badgeCount: unreadMessagesCount,
            onTap: onSelectDirects,
          ),
          const SizedBox(height: 8),
          _RailIconButton(
            icon: Icons.forum_rounded,
            tooltip: 'Salas',
            active: activeTab == LeftNavTab.rooms,
            onTap: onSelectRooms,
          ),
          const SizedBox(height: 8),
          _RailIconButton(
            icon: Icons.star_rounded,
            tooltip: 'Favoritos',
            active: activeTab == LeftNavTab.favorites,
            onTap: onSelectFavorites,
          ),
          const SizedBox(height: 8),
          _RailIconButton(
            icon: Icons.notifications_rounded,
            tooltip: 'Notificações',
            badgeCount: unreadNotificationsCount,
            onTap: onOpenNotifications,
          ),
          const SizedBox(height: 8),
          _RailIconButton(
            icon: Icons.refresh_rounded,
            tooltip: 'Atualizar conversas',
            onTap: onRefresh,
          ),
          const Spacer(),
          _RailIconButton(
            icon: theme.isDark
                ? Icons.light_mode_rounded
                : Icons.dark_mode_rounded,
            tooltip: 'Alternar tema',
            onTap: onToggleTheme,
          ),
          const SizedBox(height: 8),
          _RailIconButton(
            icon: Icons.settings_rounded,
            tooltip: 'Configurações',
            onTap: onOpenSettings,
          ),
        ],
      ),
    );
  }

  PopupMenuItem<UserPresence> _presenceMenuItem(
    UserPresence value,
    String label,
    Color color,
  ) {
    return PopupMenuItem(
      value: value,
      child: Row(
        children: [
          Container(
            width: 10,
            height: 10,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 10),
          Text(label),
        ],
      ),
    );
  }
}

class _RailIconButton extends StatelessWidget {
  const _RailIconButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.active = false,
    this.badgeCount = 0,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool active;
  final int badgeCount;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: active
                    ? theme.palette.main.withValues(alpha: 0.14)
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                icon,
                size: 21,
                color: active ? theme.palette.main : theme.textMuted,
              ),
            ),
            if (badgeCount > 0)
              Positioned(
                top: 2,
                right: 2,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 5,
                    vertical: 1,
                  ),
                  constraints: const BoxConstraints(
                    minWidth: 16,
                    minHeight: 16,
                  ),
                  decoration: BoxDecoration(
                    color: theme.busyRed,
                    borderRadius: BorderRadius.circular(9),
                    border: Border.all(
                      color: theme.railBackground,
                      width: 1.5,
                    ),
                  ),
                  child: Center(
                    child: Text(
                      badgeCount > 99 ? '99+' : '$badgeCount',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        height: 1.1,
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
