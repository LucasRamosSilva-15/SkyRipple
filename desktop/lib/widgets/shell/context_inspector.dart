import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';
import '../user_avatar.dart';
import 'role_pill_badge.dart';

class ContextInspector extends StatelessWidget {
  const ContextInspector({
    super.key,
    required this.active,
    required this.safetyNumber,
    required this.roomMembers,
    required this.currentUserId,
    required this.isCurrentUserRoomOwner,
    required this.isCurrentUserRoomMod,
    required this.onToggleMemberMod,
    required this.onKickMember,
  });

  final ChatConversation? active;
  final String? safetyNumber;
  final List<RoomMember> roomMembers;
  final String currentUserId;
  final bool isCurrentUserRoomOwner;
  final bool isCurrentUserRoomMod;
  final ValueChanged<RoomMember> onToggleMemberMod;
  final ValueChanged<RoomMember> onKickMember;

  @override
  Widget build(BuildContext context) {
    final conv = active;
    if (conv == null) {
      return const SizedBox.shrink();
    }
    final theme = SkyRippleTheme.of(context);
    return Container(
      width: 276,
      decoration: BoxDecoration(
        color: theme.inspectorBackground,
        border: Border(left: BorderSide(color: theme.borderSubtle)),
      ),
      padding: const EdgeInsets.all(18),
      child: conv.isRoom
          ? _buildRoomMembersInspector(theme)
          : _buildDirectInspector(theme, conv),
    );
  }

  Widget _buildDirectInspector(
    SkyRippleTheme theme,
    ChatConversation conv,
  ) {
    final isE2eeActive = safetyNumber != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(
          child: Column(
            children: [
              UserAvatar(
                label: conv.title,
                avatarUrl: conv.avatarUrl,
                size: 64,
                presence: conv.presence,
              ),
              const SizedBox(height: 12),
              Text(
                conv.title,
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                conv.subtitle,
                style: TextStyle(color: theme.textSecondary, fontSize: 12),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: theme.panelSurface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: theme.borderSubtle),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    isE2eeActive
                        ? Icons.verified_user_outlined
                        : Icons.lock_clock_outlined,
                    size: 15,
                    color: isE2eeActive ? theme.onlineGreen : theme.awayAmber,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'Segurança E2EE',
                    style: TextStyle(
                      color: theme.textPrimary,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                isE2eeActive
                    ? 'Criptografia ponta a ponta ativa'
                    : 'Aguardando chave pública do contato',
                style: TextStyle(
                  color: isE2eeActive ? theme.onlineGreen : theme.awayAmber,
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                ),
              ),
              if (safetyNumber != null) ...[
                const SizedBox(height: 8),
                Text(
                  'Código de segurança',
                  style: TextStyle(
                    color: theme.textMuted,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                SelectableText(
                  safetyNumber!,
                  style: TextStyle(
                    color: theme.textPrimary,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    fontFamily: 'monospace',
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildRoomMembersInspector(SkyRippleTheme theme) {
    int sortByOnline(RoomMember a, RoomMember b) {
      final aOn = a.presence == UserPresence.online ? 0 : 1;
      final bOn = b.presence == UserPresence.online ? 0 : 1;
      if (aOn != bOn) return aOn.compareTo(bOn);
      return a.name.toLowerCase().compareTo(b.name.toLowerCase());
    }

    final owners = roomMembers.where((m) => m.role == 'Dono').toList()
      ..sort(sortByOnline);
    final mods = roomMembers.where((m) => m.role == 'Mod').toList()
      ..sort(sortByOnline);
    final others = roomMembers.where((m) => m.role == null).toList()
      ..sort(sortByOnline);
    final onlineCount =
        roomMembers.where((m) => m.presence == UserPresence.online).length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Membros (${roomMembers.length})',
          style: TextStyle(
            color: theme.textPrimary,
            fontSize: 16,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          '$onlineCount online agora',
          style: TextStyle(
            color: theme.onlineGreen,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 14),
        Expanded(
          child: roomMembers.isEmpty
              ? Text(
                  'Nenhum membro listado.',
                  style: TextStyle(color: theme.textMuted, fontSize: 12.5),
                )
              : ListView(
                  children: [
                    if (owners.isNotEmpty) ...[
                      _MemberGroupHeader(
                        label: 'Dono (${owners.length})',
                        theme: theme,
                      ),
                      for (final m in owners)
                        _MemberRow(
                          name: m.name,
                          avatarUrl: m.avatarUrl,
                          presence: m.presence,
                          role: m.role,
                          theme: theme,
                        ),
                      const SizedBox(height: 12),
                    ],
                    if (mods.isNotEmpty) ...[
                      _MemberGroupHeader(
                        label: 'Moderadores (${mods.length})',
                        theme: theme,
                      ),
                      for (final m in mods)
                        _MemberRow(
                          name: m.name,
                          avatarUrl: m.avatarUrl,
                          presence: m.presence,
                          role: m.role,
                          theme: theme,
                          canModerate: (isCurrentUserRoomOwner ||
                                  isCurrentUserRoomMod) &&
                              m.id != currentUserId,
                          canChangeRole:
                              isCurrentUserRoomOwner && m.id != currentUserId,
                          onToggleMod: () => onToggleMemberMod(m),
                          onKick: () => onKickMember(m),
                        ),
                      const SizedBox(height: 12),
                    ],
                    if (others.isNotEmpty) ...[
                      _MemberGroupHeader(
                        label: 'Membros (${others.length})',
                        theme: theme,
                      ),
                      for (final m in others)
                        _MemberRow(
                          name: m.name,
                          avatarUrl: m.avatarUrl,
                          presence: m.presence,
                          theme: theme,
                          canModerate: (isCurrentUserRoomOwner ||
                                  isCurrentUserRoomMod) &&
                              m.id != currentUserId,
                          canChangeRole:
                              isCurrentUserRoomOwner && m.id != currentUserId,
                          onToggleMod: () => onToggleMemberMod(m),
                          onKick: () => onKickMember(m),
                        ),
                    ],
                  ],
                ),
        ),
      ],
    );
  }
}

class FavoritesInspector extends StatelessWidget {
  const FavoritesInspector({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Container(
      width: 276,
      decoration: BoxDecoration(
        color: theme.inspectorBackground,
        border: Border(left: BorderSide(color: theme.borderSubtle)),
      ),
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Itens salvos',
            style: TextStyle(
              color: theme.textPrimary,
              fontSize: 16,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Suas salas e conversas favoritas sincronizadas com a conta.',
            style: TextStyle(color: theme.textMuted, fontSize: 12.5),
          ),
        ],
      ),
    );
  }
}

class _MemberGroupHeader extends StatelessWidget {
  const _MemberGroupHeader({required this.label, required this.theme});

  final String label;
  final SkyRippleTheme theme;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        label,
        style: TextStyle(
          color: theme.textMuted,
          fontSize: 11,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _MemberRow extends StatelessWidget {
  const _MemberRow({
    required this.name,
    required this.presence,
    required this.theme,
    this.avatarUrl,
    this.role,
    this.canModerate = false,
    this.canChangeRole = false,
    this.onToggleMod,
    this.onKick,
  });

  final String name;
  final String? avatarUrl;
  final UserPresence presence;
  final SkyRippleTheme theme;
  final String? role;
  final bool canModerate;
  final bool canChangeRole;
  final VoidCallback? onToggleMod;
  final VoidCallback? onKick;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          UserAvatar(
            label: name,
            avatarUrl: avatarUrl,
            size: 28,
            presence: presence,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: theme.textPrimary,
                fontSize: 13,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          if (role != null) RolePillBadge(role: role!),
          if (canModerate)
            PopupMenuButton<String>(
              icon: Icon(
                Icons.more_vert_rounded,
                size: 16,
                color: theme.textMuted,
              ),
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
              onSelected: (value) {
                if (value == 'toggle_mod') {
                  onToggleMod?.call();
                } else if (value == 'kick') {
                  onKick?.call();
                }
              },
              itemBuilder: (_) => [
                if (canChangeRole)
                  PopupMenuItem<String>(
                    value: 'toggle_mod',
                    child: Text(
                      role == 'Mod'
                          ? 'Remover Moderador'
                          : 'Promover a Moderador',
                    ),
                  ),
                PopupMenuItem<String>(
                  value: 'kick',
                  child: Text(
                    'Expulsar da sala',
                    style: TextStyle(color: theme.busyRed),
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}
