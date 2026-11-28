import 'package:material_ui/material_ui.dart';
import '../../services/api_http_client.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../well_input.dart';

class CreateRoomDialog extends StatefulWidget {
  const CreateRoomDialog({
    super.key,
    required this.onCreateRoom,
  });

  final Future<void> Function({
    required String name,
    required String description,
    required String category,
  }) onCreateRoom;

  @override
  State<CreateRoomDialog> createState() => _CreateRoomDialogState();
}

class _CreateRoomDialogState extends State<CreateRoomDialog> {
  final _nameCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _catCtrl = TextEditingController(text: 'Geral');
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _catCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) {
      setState(() => _error = 'Informe o nome da sala.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final nav = Navigator.of(context);
      await widget.onCreateRoom(
        name: name,
        description: _descCtrl.text.trim(),
        category: _catCtrl.text.trim(),
      );
      nav.pop();
    } on AuthApiException catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'Não foi possível criar a sala.';
      });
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
        constraints: const BoxConstraints(maxWidth: 440),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Criar nova sala',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 18,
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
                hintText: 'Ex.: Design & Aero',
                leadingIcon: Icons.tag_rounded,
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
                hintText: 'Sobre o que é esta sala?',
                leadingIcon: Icons.subject_rounded,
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
                leadingIcon: Icons.category_outlined,
                onSubmitted: (_) => _submit(),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(
                  _error!,
                  style: TextStyle(
                    color: theme.busyRed,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  AeroButton(
                    label: 'Cancelar',
                    variant: AeroButtonVariant.secondary,
                    height: 36,
                    onPressed: _submitting
                        ? null
                        : () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 8),
                  AeroButton(
                    label: _submitting ? 'Criando...' : 'Criar sala',
                    height: 36,
                    onPressed: _submitting ? null : _submit,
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
