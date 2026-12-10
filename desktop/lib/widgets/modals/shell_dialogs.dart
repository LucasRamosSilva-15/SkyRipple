import 'package:material_ui/material_ui.dart';

import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../chat_bubble.dart';

Future<void> showShellNoticeDialog(
  BuildContext context,
  String message,
) async {
  await showDialog<void>(
    context: context,
    barrierColor: const Color(0x730F172A),
    builder: (ctx) {
      final theme = SkyRippleTheme.of(ctx);
      return Dialog(
        backgroundColor: theme.panelSurface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: theme.borderSubtle),
        ),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  message,
                  style: TextStyle(color: theme.textPrimary, fontSize: 13.5),
                ),
                const SizedBox(height: 14),
                Align(
                  alignment: Alignment.centerRight,
                  child: AeroButton(
                    label: 'OK',
                    height: 34,
                    onPressed: () => Navigator.of(ctx).pop(),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

Future<bool> showDeleteMessageConfirmDialog(BuildContext context) async {
  final confirmed = await showDialog<bool>(
    context: context,
    barrierColor: const Color(0x730F172A),
    builder: (ctx) {
      final theme = SkyRippleTheme.of(ctx);
      return Dialog(
        backgroundColor: theme.panelSurface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: theme.borderSubtle),
        ),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 380),
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Excluir mensagem',
                  style: TextStyle(
                    color: theme.textPrimary,
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Tem certeza que deseja apagar esta mensagem?',
                  style: TextStyle(color: theme.textSecondary, fontSize: 13.5),
                ),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    AeroButton(
                      label: 'Cancelar',
                      variant: AeroButtonVariant.secondary,
                      height: 34,
                      onPressed: () => Navigator.of(ctx).pop(false),
                    ),
                    const SizedBox(width: 8),
                    AeroButton(
                      label: 'Excluir',
                      height: 34,
                      onPressed: () => Navigator.of(ctx).pop(true),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
  return confirmed == true;
}

void showImagePreviewDialog(BuildContext context, String imageUrl) {
  final bytes = decodeDataUrlBytes(imageUrl);
  showDialog<void>(
    context: context,
    barrierColor: const Color(0xBF0F172A),
    builder: (ctx) => Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.all(24),
      child: Stack(
        alignment: Alignment.topRight,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: bytes != null
                ? Image.memory(bytes, fit: BoxFit.contain)
                : Image.network(imageUrl, fit: BoxFit.contain),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: IconButton(
              onPressed: () => Navigator.of(ctx).pop(),
              style: IconButton.styleFrom(
                backgroundColor: const Color(0x990F172A),
              ),
              icon: const Icon(Icons.close_rounded, color: Colors.white),
            ),
          ),
        ],
      ),
    ),
  );
}
