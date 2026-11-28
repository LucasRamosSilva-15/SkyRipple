import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../roster_item.dart';
import '../user_avatar.dart';
import '../well_input.dart';

enum RosterFilterTab {
  all,
  directs,
  rooms,
}

class RosterPanel extends StatelessWidget {
  const RosterPanel({
    super.key,
    required this.searchController,
    required this.activeFilter,
    required this.items,
    required this.onlineDirects,
    required this.selectedId,
    required this.loading,
    required this.statusError,
    required this.onSearchChanged,
    required this.onFilterChanged,
    required this.onSelectConversation,
    required this.onCreateRoom,
    required this.onNewDirect,
    required this.onRetry,
  });

  final TextEditingController searchController;
  final RosterFilterTab activeFilter;
  final List<ChatConversation> items;
  final List<ChatConversation> onlineDirects;
  final String? selectedId;
  final bool loading;
  final String? statusError;
  final ValueChanged<String> onSearchChanged;
  final ValueChanged<RosterFilterTab> onFilterChanged;
  final ValueChanged<ChatConversation> onSelectConversation;
  final VoidCallback onCreateRoom;
  final VoidCallback onNewDirect;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Container(
      width: 296,
      decoration: BoxDecoration(
        color: theme.rosterBackground,
        border: Border(right: BorderSide(color: theme.borderSubtle)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        'Conversas',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: theme.textPrimary,
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.4,
                        ),
                      ),
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          onPressed: onCreateRoom,
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(
                            minWidth: 34,
                            minHeight: 34,
                          ),
                          visualDensity: VisualDensity.compact,
                          icon: Icon(
                            Icons.group_add_outlined,
                            size: 20,
                            color: theme.palette.main,
                          ),
                          tooltip: 'Criar sala',
                        ),
                        IconButton(
                          onPressed: onNewDirect,
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(
                            minWidth: 34,
                            minHeight: 34,
                          ),
                          visualDensity: VisualDensity.compact,
                          icon: Icon(
                            Icons.add_rounded,
                            size: 22,
                            color: theme.palette.main,
                          ),
                          tooltip: 'Nova conversa',
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                WellInput(
                  controller: searchController,
                  hintText: 'Buscar pessoas ou salas...',
                  leadingIcon: Icons.search_rounded,
                  height: 38,
                  borderRadius: 19,
                  onChanged: onSearchChanged,
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(
                    color: theme.wellTop,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: theme.borderSubtle),
                  ),
                  child: Row(
                    children: [
                      _SegmentTab(
                        label: 'Todos',
                        active: activeFilter == RosterFilterTab.all,
                        onTap: () => onFilterChanged(RosterFilterTab.all),
                      ),
                      _SegmentTab(
                        label: 'Directs',
                        active: activeFilter == RosterFilterTab.directs,
                        onTap: () => onFilterChanged(RosterFilterTab.directs),
                      ),
                      _SegmentTab(
                        label: 'Salas',
                        active: activeFilter == RosterFilterTab.rooms,
                        onTap: () => onFilterChanged(RosterFilterTab.rooms),
                      ),
                    ],
                  ),
                ),
                if (onlineDirects.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Text(
                    'ONLINE AGORA',
                    style: TextStyle(
                      color: theme.textMuted,
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                    ),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 40,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: onlineDirects.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                      itemBuilder: (context, index) {
                        final contact = onlineDirects[index];
                        return UserAvatar(
                          label: contact.title,
                          avatarUrl: contact.avatarUrl,
                          size: 38,
                          presence: contact.presence,
                          onTap: () => onSelectConversation(contact),
                        );
                      },
                    ),
                  ),
                ],
                const SizedBox(height: 14),
                Text(
                  activeFilter == RosterFilterTab.rooms
                      ? 'SUAS SALAS'
                      : 'MENSAGENS RECENTES',
                  style: TextStyle(
                    color: theme.textMuted,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: loading
                ? Center(
                    child: CircularProgressIndicator(color: theme.palette.main),
                  )
                : (statusError != null
                    ? Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              statusError!,
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: theme.textMuted,
                                fontSize: 12.5,
                              ),
                            ),
                            const SizedBox(height: 10),
                            AeroButton(
                              label: 'Tentar novamente',
                              variant: AeroButtonVariant.secondary,
                              height: 34,
                              onPressed: onRetry,
                            ),
                          ],
                        ),
                      )
                    : (items.isEmpty
                        ? Center(
                            child: Text(
                              'Nenhuma conversa encontrada.',
                              style: TextStyle(
                                color: theme.textMuted,
                                fontSize: 12.5,
                              ),
                            ),
                          )
                        : ListView.separated(
                            padding: const EdgeInsets.fromLTRB(10, 0, 10, 14),
                            itemCount: items.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: 4),
                            itemBuilder: (context, index) {
                              final item = items[index];
                              return RosterItem(
                                title: item.title,
                                preview: item.preview,
                                timestamp: item.timestamp,
                                presence: item.presence,
                                avatarUrl: item.avatarUrl,
                                isRoom: item.isRoom,
                                isE2ee: item.isE2ee,
                                unreadCount:
                                    item.id == selectedId ? 0 : item.unread,
                                selected: item.id == selectedId,
                                onTap: () => onSelectConversation(item),
                              );
                            },
                          ))),
          ),
        ],
      ),
    );
  }
}

class _SegmentTab extends StatelessWidget {
  const _SegmentTab({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: MouseRegion(
          cursor: SystemMouseCursors.click,
          child: Container(
            height: 30,
            decoration: BoxDecoration(
              color: active ? theme.panelSurface : Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              boxShadow: active
                  ? [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.06),
                        blurRadius: 3,
                        offset: const Offset(0, 1),
                      ),
                    ]
                  : null,
            ),
            alignment: Alignment.center,
            child: Text(
              label,
              style: TextStyle(
                color: active ? theme.textPrimary : theme.textMuted,
                fontSize: 12,
                fontWeight: active ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
