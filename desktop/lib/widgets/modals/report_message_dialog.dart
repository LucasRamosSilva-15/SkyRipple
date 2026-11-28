import 'package:material_ui/material_ui.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../well_input.dart';

class ReportMessageDialog extends StatefulWidget {
  const ReportMessageDialog({super.key});

  @override
  State<ReportMessageDialog> createState() => _ReportMessageDialogState();
}

class _ReportMessageDialogState extends State<ReportMessageDialog> {
  final TextEditingController _reasonCtrl = TextEditingController();
  static const List<String> _presets = [
    'Spam ou propaganda',
    'Assédio ou ofensa',
    'Conteúdo inadequado',
  ];

  @override
  void dispose() {
    _reasonCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    final reason = _reasonCtrl.text.trim();
    if (reason.isNotEmpty) {
      Navigator.of(context).pop(reason);
    }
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
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Denunciar mensagem',
                style: TextStyle(
                  color: theme.textPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Selecione ou descreva o motivo da denúncia:',
                style: TextStyle(
                  color: theme.textSecondary,
                  fontSize: 12.5,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  for (final preset in _presets)
                    ActionChip(
                      label: Text(
                        preset,
                        style: const TextStyle(fontSize: 12),
                      ),
                      onPressed: () {
                        setState(() => _reasonCtrl.text = preset);
                      },
                    ),
                ],
              ),
              const SizedBox(height: 12),
              WellInput(
                controller: _reasonCtrl,
                hintText: 'Descreva o motivo...',
                onSubmitted: (_) => _submit(),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: Wrap(
                  alignment: WrapAlignment.end,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    AeroButton(
                      label: 'Cancelar',
                      variant: AeroButtonVariant.secondary,
                      height: 34,
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                    AeroButton(
                      label: 'Enviar denúncia',
                      height: 34,
                      onPressed: _submit,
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
