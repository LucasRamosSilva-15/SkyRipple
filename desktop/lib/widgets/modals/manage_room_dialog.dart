import 'package:material_ui/material_ui.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../well_input.dart';

class ManageRoomDialog extends StatefulWidget {
  const ManageRoomDialog({
    super.key,
    required this.initialName,
    required this.initialDescription,
  });

  final String initialName;
  final String initialDescription;

  @override
  State<ManageRoomDialog> createState() => _ManageRoomDialogState();
}

class _ManageRoomDialogState extends State<ManageRoomDialog> {
  late final TextEditingController _nameCtrl;
  late final TextEditingController _descCtrl;
  late final TextEditingController _catCtrl;
  bool _confirmingDelete = false;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.initialName);
    _descCtrl = TextEditingController(text: widget.initialDescription);
    _catCtrl = TextEditingController(text: 'Geral');
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _catCtrl.dispose();
    super.dispose();
  }

  void _save() {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) return;
    Navigator.of(context).pop(<String, dynamic>{
      'action': 'save',
      'name': name,
      'description': _descCtrl.text.trim(),
      'category': _catCtrl.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    return Dialog(
      backgroundColor: theme.panelSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: theme.borderSubtle),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Gerenciar sala',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                'Nome da sala',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              WellInput(
                controller: _nameCtrl,
                hintText: 'Nome da sala',
              ),
              const SizedBox(height: 12),
              Text(
                'Descrição',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              WellInput(
                controller: _descCtrl,
                hintText: 'Descrição da sala',
              ),
              const SizedBox(height: 12),
              Text(
                'Categoria',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              WellInput(
                controller: _catCtrl,
                hintText: 'Geral',
                onSubmitted: (_) => _save(),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (_confirmingDelete)
                      AeroButton(
                        label: 'Confirmar exclusão',
                        variant: AeroButtonVariant.ghost,
                        height: 34,
                        onPressed: () => Navigator.of(context).pop(
                          <String, dynamic>{'action': 'delete'},
                        ),
                      )
                    else
                      TextButton(
                        onPressed: () =>
                            setState(() => _confirmingDelete = true),
                        child: Text(
                          'Excluir sala',
                          style: TextStyle(
                            color: theme.busyRed,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        AeroButton(
                          label: 'Cancelar',
                          variant: AeroButtonVariant.secondary,
                          height: 34,
                          onPressed: () => Navigator.of(context).pop(),
                        ),
                        const SizedBox(width: 8),
                        AeroButton(
                          label: 'Salvar',
                          height: 34,
                          onPressed: _save,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
