import 'package:material_ui/material_ui.dart';
import '../../models/chat_models.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../user_avatar.dart';
import '../well_input.dart';

class NewDirectDialog extends StatefulWidget {
  const NewDirectDialog({
    super.key,
    required this.onSearchUsers,
    required this.onSelectUser,
  });

  final Future<List<DirectoryUser>> Function(String query) onSearchUsers;
  final Future<void> Function(String targetUserId) onSelectUser;

  @override
  State<NewDirectDialog> createState() => _NewDirectDialogState();
}

class _NewDirectDialogState extends State<NewDirectDialog> {
  final _queryCtrl = TextEditingController();
  List<DirectoryUser> _users = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _search('');
  }

  @override
  void dispose() {
    _queryCtrl.dispose();
    super.dispose();
  }

  Future<void> _search(String q) async {
    setState(() => _loading = true);
    try {
      final list = await widget.onSearchUsers(q);
      if (!mounted) return;
      setState(() {
        _users = list;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Dialog(
      backgroundColor: theme.panelSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: theme.borderSubtle),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420, maxHeight: 480),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Nova conversa direta',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              WellInput(
                controller: _queryCtrl,
                hintText: 'Buscar usuário...',
                leadingIcon: Icons.search_rounded,
                onChanged: _search,
              ),
              const SizedBox(height: 12),
              Expanded(
                child: _loading
                    ? Center(
                        child: CircularProgressIndicator(
                          color: theme.palette.main,
                        ),
                      )
                    : (_users.isEmpty
                        ? Center(
                            child: Text(
                              'Nenhum usuário encontrado.',
                              style: TextStyle(color: theme.textMuted),
                            ),
                          )
                        : ListView.separated(
                            itemCount: _users.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: 6),
                            itemBuilder: (context, index) {
                              final u = _users[index];
                              return ListTile(
                                leading: UserAvatar(
                                  label: u.name,
                                  avatarUrl: u.avatarUrl,
                                  size: 36,
                                  presence: u.online
                                      ? UserPresence.online
                                      : UserPresence.offline,
                                ),
                                title: Text(
                                  u.name,
                                  style: TextStyle(
                                    color: theme.textPrimary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                subtitle: Text(
                                  u.email,
                                  style: TextStyle(
                                    color: theme.textMuted,
                                    fontSize: 12,
                                  ),
                                ),
                                onTap: () async {
                                  final nav = Navigator.of(context);
                                  await widget.onSelectUser(u.id);
                                  nav.pop();
                                },
                              );
                            },
                          )),
              ),
              const SizedBox(height: 10),
              Align(
                alignment: Alignment.centerRight,
                child: AeroButton(
                  label: 'Fechar',
                  variant: AeroButtonVariant.secondary,
                  height: 36,
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
