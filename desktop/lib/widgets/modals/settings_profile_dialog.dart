import 'package:material_ui/material_ui.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../user_avatar.dart';
import '../well_input.dart';

class SettingsProfileDialog extends StatefulWidget {
  const SettingsProfileDialog({
    super.key,
    required this.initialName,
    required this.initialBio,
    required this.initialAvatarUrl,
    required this.initialDark,
    required this.initialAccent,
    required this.initialPresence,
    required this.onSave,
    required this.onSignOut,
  });

  final String initialName;
  final String initialBio;
  final String? initialAvatarUrl;
  final bool initialDark;
  final SkyRippleAccent initialAccent;
  final UserPresence initialPresence;
  final void Function({
    required String name,
    required String bio,
    required String avatarUrl,
    required bool isDark,
    required SkyRippleAccent accent,
    required UserPresence presence,
  }) onSave;
  final VoidCallback onSignOut;

  @override
  State<SettingsProfileDialog> createState() => _SettingsProfileDialogState();
}

class _SettingsProfileDialogState extends State<SettingsProfileDialog> {
  late String _draftName;
  late String _draftBio;
  late String _draftAvatar;
  bool _showAvatarInput = false;
  late bool _draftDark;
  late SkyRippleAccent _draftAccent;
  late UserPresence _draftPresence;

  late final TextEditingController _nameCtrl;
  late final TextEditingController _bioCtrl;
  late final TextEditingController _avatarCtrl;

  @override
  void initState() {
    super.initState();
    _draftName = widget.initialName;
    _draftBio = widget.initialBio;
    _draftAvatar = widget.initialAvatarUrl ?? '';
    _draftDark = widget.initialDark;
    _draftAccent = widget.initialAccent;
    _draftPresence = widget.initialPresence;
    _nameCtrl = TextEditingController(text: _draftName);
    _bioCtrl = TextEditingController(text: _draftBio);
    _avatarCtrl = TextEditingController(text: _draftAvatar);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _bioCtrl.dispose();
    _avatarCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Dialog(
      backgroundColor: theme.panelSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: theme.borderSubtle),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 500),
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Configurações & Perfil',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  UserAvatar(
                    label: _draftName,
                    avatarUrl: _draftAvatar.trim().isNotEmpty
                        ? _draftAvatar.trim()
                        : widget.initialAvatarUrl,
                    size: 56,
                    presence: _draftPresence,
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        onPressed: () => setState(
                          () => _showAvatarInput = !_showAvatarInput,
                        ),
                        child: Text(
                          _showAvatarInput
                              ? 'Ocultar URL da foto'
                              : 'Alterar foto de perfil',
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: theme.palette.main,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ),
                  AeroButton(
                    label: 'Sair',
                    variant: AeroButtonVariant.ghost,
                    height: 34,
                    onPressed: () {
                      Navigator.of(context).pop();
                      widget.onSignOut();
                    },
                  ),
                ],
              ),
              if (_showAvatarInput) ...[
                const SizedBox(height: 12),
                Text(
                  'URL da foto de perfil',
                  style: TextStyle(
                    color: theme.textPrimary,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 6),
                WellInput(
                  controller: _avatarCtrl,
                  hintText: 'https://exemplo.com/sua-foto.png',
                  leadingIcon: Icons.link_rounded,
                  onChanged: (v) => setState(() => _draftAvatar = v),
                ),
              ],
              const SizedBox(height: 16),
              Text(
                'Nome de exibição',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              WellInput(
                controller: _nameCtrl,
                onChanged: (v) => _draftName = v,
              ),
              const SizedBox(height: 12),
              Text(
                'Recado / Bio',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              WellInput(
                controller: _bioCtrl,
                onChanged: (v) => _draftBio = v,
              ),
              const SizedBox(height: 16),
              Text(
                'Tema',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: _ThemeChoiceCard(
                      label: 'Claro — Aero Sky',
                      icon: Icons.light_mode_rounded,
                      darkCard: false,
                      selected: !_draftDark,
                      accentColor: AccentPalette.of(_draftAccent).main,
                      onTap: () => setState(() => _draftDark = false),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _ThemeChoiceCard(
                      label: 'Escuro — Midnight',
                      icon: Icons.dark_mode_rounded,
                      darkCard: true,
                      selected: _draftDark,
                      accentColor: AccentPalette.of(_draftAccent).main,
                      onTap: () => setState(() => _draftDark = true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Cor de destaque',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  for (final accent in SkyRippleAccent.values) ...[
                    _AccentSphere(
                      palette: AccentPalette.of(accent),
                      selected: _draftAccent == accent,
                      onTap: () => setState(() => _draftAccent = accent),
                    ),
                    const SizedBox(width: 10),
                  ],
                ],
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 12,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    'Status:',
                    style: TextStyle(
                      color: theme.textPrimary,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  _PresenceChip(
                    label: 'Online',
                    color: theme.onlineGreen,
                    selected: _draftPresence == UserPresence.online,
                    onTap: () =>
                        setState(() => _draftPresence = UserPresence.online),
                  ),
                  _PresenceChip(
                    label: 'Ocupado',
                    color: theme.busyRed,
                    selected: _draftPresence == UserPresence.busy,
                    onTap: () =>
                        setState(() => _draftPresence = UserPresence.busy),
                  ),
                  _PresenceChip(
                    label: 'Ausente',
                    color: theme.awayAmber,
                    selected: _draftPresence == UserPresence.away,
                    onTap: () =>
                        setState(() => _draftPresence = UserPresence.away),
                  ),
                  _PresenceChip(
                    label: 'Invisível',
                    color: theme.offlineSlate,
                    selected: _draftPresence == UserPresence.offline,
                    onTap: () =>
                        setState(() => _draftPresence = UserPresence.offline),
                  ),
                ],
              ),
              const SizedBox(height: 22),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  AeroButton(
                    label: 'Cancelar',
                    variant: AeroButtonVariant.secondary,
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 10),
                  AeroButton(
                    label: 'Salvar Alterações',
                    onPressed: () {
                      widget.onSave(
                        name: _draftName.trim(),
                        bio: _draftBio.trim(),
                        avatarUrl: _draftAvatar.trim(),
                        isDark: _draftDark,
                        accent: _draftAccent,
                        presence: _draftPresence,
                      );
                      Navigator.of(context).pop();
                    },
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ThemeChoiceCard extends StatelessWidget {
  const _ThemeChoiceCard({
    required this.label,
    required this.icon,
    required this.darkCard,
    required this.selected,
    required this.accentColor,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool darkCard;
  final bool selected;
  final Color accentColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          decoration: BoxDecoration(
            color: darkCard ? const Color(0xFF0F172A) : const Color(0xFFF8FAFC),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: selected ? accentColor : const Color(0xFFCBD5E1),
              width: selected ? 1.8 : 1,
            ),
          ),
          child: Row(
            children: [
              Icon(
                icon,
                size: 16,
                color: darkCard ? Colors.white : accentColor,
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: darkCard ? Colors.white : const Color(0xFF1D1D1F),
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AccentSphere extends StatelessWidget {
  const _AccentSphere({
    required this.palette,
    required this.selected,
    required this.onTap,
  });

  final AccentPalette palette;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [palette.light, palette.main, palette.darker],
            ),
            border: Border.all(
              color: selected ? Colors.white : Colors.transparent,
              width: 2.5,
            ),
            boxShadow: [
              if (selected)
                BoxShadow(
                  color: palette.main.withValues(alpha: 0.55),
                  blurRadius: 6,
                  spreadRadius: 1,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PresenceChip extends StatelessWidget {
  const _PresenceChip({
    required this.label,
    required this.color,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return GestureDetector(
      onTap: onTap,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(
            color: selected ? color.withValues(alpha: 0.14) : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? color : Colors.transparent,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: color, shape: BoxShape.circle),
              ),
              const SizedBox(width: 5),
              Text(
                label,
                style: TextStyle(
                  color: selected ? color : theme.textMuted,
                  fontSize: 12,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
