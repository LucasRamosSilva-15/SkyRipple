import 'package:material_ui/material_ui.dart';

import '../../controllers/media_controller.dart';
import '../../theme/skyripple_theme.dart';
import '../aero_button.dart';
import '../well_input.dart';

class ChatComposer extends StatelessWidget {
  const ChatComposer({
    super.key,
    required this.controller,
    required this.mediaController,
    required this.sending,
    required this.onPickAttachment,
    required this.onStartRecording,
    required this.onCancelRecording,
    required this.onStopAndSendRecording,
    required this.onSendMessage,
  });

  final TextEditingController controller;
  final MediaController mediaController;
  final bool sending;
  final VoidCallback onPickAttachment;
  final VoidCallback onStartRecording;
  final VoidCallback onCancelRecording;
  final VoidCallback onStopAndSendRecording;
  final VoidCallback onSendMessage;

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);

    return Container(
      padding: const EdgeInsets.fromLTRB(20, 10, 20, 16),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: theme.borderSubtle)),
      ),
      child: ListenableBuilder(
        listenable: mediaController,
        builder: (_, _) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (mediaController.pendingAttachmentLabel != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: theme.palette.main.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: theme.palette.main.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        mediaController.pendingImageUrl != null
                            ? Icons.image_outlined
                            : Icons.attach_file_rounded,
                        size: 14,
                        color: theme.palette.main,
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          mediaController.pendingAttachmentLabel!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: theme.textPrimary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      GestureDetector(
                        onTap: mediaController.clearPendingAttachment,
                        child: Icon(
                          Icons.close_rounded,
                          size: 15,
                          color: theme.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            if (mediaController.isRecordingAudio)
              Row(
                children: [
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: theme.busyRed,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Gravando áudio • ${mediaController.formattedRecordingDuration}',
                      style: TextStyle(
                        color: theme.textPrimary,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: onCancelRecording,
                    icon: Icon(
                      Icons.close_rounded,
                      color: theme.textMuted,
                    ),
                    tooltip: 'Cancelar gravação',
                  ),
                  const SizedBox(width: 6),
                  AeroButton(
                    label: 'Enviar áudio',
                    height: 42,
                    onPressed: onStopAndSendRecording,
                  ),
                ],
              )
            else
              Row(
                children: [
                  IconButton(
                    onPressed: sending ? null : onPickAttachment,
                    icon: Icon(
                      Icons.attach_file_rounded,
                      color: theme.palette.main,
                    ),
                    tooltip: 'Anexar imagem ou arquivo',
                  ),
                  IconButton(
                    onPressed: sending ? null : onStartRecording,
                    icon: Icon(
                      Icons.mic_none_rounded,
                      color: theme.palette.main,
                    ),
                    tooltip: 'Gravar áudio',
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: WellInput(
                      controller: controller,
                      hintText: 'Escreva uma mensagem...',
                      onSubmitted: (_) => onSendMessage(),
                    ),
                  ),
                  const SizedBox(width: 10),
                  AeroButton(
                    label: sending ? 'Enviando...' : 'Enviar',
                    height: 42,
                    onPressed: sending ? null : onSendMessage,
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
