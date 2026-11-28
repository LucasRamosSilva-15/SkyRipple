import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/foundation.dart';

import '../models/chat_models.dart';
import '../services/audio_service.dart';
import '../widgets/chat_bubble.dart';

class MediaController extends ChangeNotifier {
  MediaController({
    required this.audioService,
  });

  final AudioService audioService;

  bool _isRecordingAudio = false;
  Timer? _recordingTimer;
  Duration _recordingDuration = Duration.zero;
  String? _playingMessageId;

  String? _pendingImageUrl;
  Map<String, dynamic>? _pendingAttachment;
  String? _pendingAttachmentLabel;

  bool _disposed = false;

  bool get isRecordingAudio => _isRecordingAudio;
  Duration get recordingDuration => _recordingDuration;
  String? get playingMessageId => _playingMessageId;
  bool get isAudioPlaying => _playingMessageId != null;

  String? get pendingImageUrl => _pendingImageUrl;
  Map<String, dynamic>? get pendingAttachment => _pendingAttachment;
  String? get pendingAttachmentLabel => _pendingAttachmentLabel;

  String get formattedRecordingDuration {
    final totalSeconds = _recordingDuration.inSeconds;
    final minutes = totalSeconds ~/ 60;
    final seconds = totalSeconds % 60;
    return '$minutes:${seconds.toString().padLeft(2, '0')}';
  }

  void _safeNotify() {
    if (!_disposed) {
      notifyListeners();
    }
  }

  Future<String?> startRecording() async {
    if (_isRecordingAudio) return null;
    try {
      final supported = await audioService.isRecordingSupported;
      if (!supported) {
        return 'Gravação de áudio indisponível neste dispositivo.';
      }
      await audioService.startRecording();
      if (_disposed) return null;
      _recordingTimer?.cancel();
      _isRecordingAudio = true;
      _recordingDuration = Duration.zero;
      _safeNotify();
      _recordingTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (_disposed || !_isRecordingAudio) return;
        _recordingDuration += const Duration(seconds: 1);
        _safeNotify();
      });
      return null;
    } catch (_) {
      _isRecordingAudio = false;
      _safeNotify();
      return 'Não foi possível iniciar a gravação.';
    }
  }

  Future<void> cancelRecording() async {
    _recordingTimer?.cancel();
    _recordingTimer = null;
    if (_isRecordingAudio) {
      _isRecordingAudio = false;
      _recordingDuration = Duration.zero;
      _safeNotify();
    }
    await audioService.cancelRecording();
  }

  Future<({Map<String, dynamic>? attachment, String? error})>
      stopAndBuildAudioAttachment() async {
    if (!_isRecordingAudio) {
      return (attachment: null, error: null);
    }
    _recordingTimer?.cancel();
    _recordingTimer = null;
    _isRecordingAudio = false;
    _recordingDuration = Duration.zero;
    _safeNotify();

    try {
      final recorded = await audioService.stopRecording();
      if (_disposed || recorded == null) {
        return (attachment: null, error: null);
      }
      if (recorded.bytes.length > 5 * 1024 * 1024) {
        return (
          attachment: null,
          error: 'O áudio gravado excede o limite de 5 MB.',
        );
      }
      final attachment = <String, dynamic>{
        'url': recorded.dataUrl,
        'type': recorded.mimeType,
        'name': recorded.fileName,
        'size': recorded.bytes.length,
      };
      _pendingImageUrl = null;
      _pendingAttachment = attachment;
      _pendingAttachmentLabel = recorded.fileName;
      _safeNotify();
      return (attachment: attachment, error: null);
    } catch (_) {
      return (
        attachment: null,
        error: 'Erro ao finalizar a gravação de áudio.',
      );
    }
  }

  Future<String?> togglePlayback(ChatMessage msg) async {
    final url = msg.attachmentUrl;
    if (url == null || url.isEmpty) return null;
    if (_playingMessageId == msg.id) {
      await audioService.stopPlayback();
      _playingMessageId = null;
      _safeNotify();
      return null;
    }
    try {
      final supported = await audioService.isPlaybackSupported;
      if (!supported) {
        return 'Reprodução de áudio indisponível neste dispositivo.';
      }
      _playingMessageId = msg.id;
      _safeNotify();
      await audioService.play(
        url,
        messageId: msg.id,
        onCompleted: () {
          if (!_disposed && _playingMessageId == msg.id) {
            _playingMessageId = null;
            _safeNotify();
          }
        },
      );
      return null;
    } catch (_) {
      _playingMessageId = null;
      _safeNotify();
      return 'Não foi possível reproduzir o áudio.';
    }
  }

  String? _mimeTypeForName(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.txt')) return 'text/plain';
    if (lower.endsWith('.csv')) return 'text/csv';
    if (lower.endsWith('.zip')) return 'application/zip';
    if (lower.endsWith('.doc')) return 'application/msword';
    if (lower.endsWith('.docx')) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
    if (lower.endsWith('.xlsx')) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    if (lower.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
    if (lower.endsWith('.pptx')) {
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    }
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.m4a')) return 'audio/mp4';
    if (lower.endsWith('.aac')) return 'audio/aac';
    return null;
  }

  Future<String?> pickAttachment() async {
    const typeGroup = XTypeGroup(
      label: 'Imagens e arquivos',
      extensions: [
        'png',
        'jpg',
        'jpeg',
        'gif',
        'webp',
        'pdf',
        'txt',
        'csv',
        'zip',
        'doc',
        'docx',
        'xls',
        'xlsx',
        'ppt',
        'pptx',
        'mp3',
        'wav',
        'ogg',
        'm4a',
        'aac',
      ],
    );
    final file = await openFile(acceptedTypeGroups: [typeGroup]);
    if (file == null || _disposed) return null;
    final bytes = await file.readAsBytes();
    if (_disposed) return null;
    if (bytes.length > 5 * 1024 * 1024) {
      return 'O arquivo excede o limite de 5 MB.';
    }
    final mime = _mimeTypeForName(file.name);
    if (mime == null) {
      return 'Formato de arquivo não suportado.';
    }
    final dataUrl = 'data:$mime;base64,${base64Encode(bytes)}';
    if (mime.startsWith('image/')) {
      _pendingImageUrl = dataUrl;
      _pendingAttachment = null;
      _pendingAttachmentLabel = 'Imagem: ${file.name}';
    } else {
      _pendingImageUrl = null;
      _pendingAttachment = {
        'url': dataUrl,
        'type': mime,
        'name': file.name,
        'size': bytes.length,
      };
      _pendingAttachmentLabel = 'Anexo: ${file.name}';
    }
    _safeNotify();
    return null;
  }

  void clearPendingAttachment() {
    _pendingImageUrl = null;
    _pendingAttachment = null;
    _pendingAttachmentLabel = null;
    _safeNotify();
  }

  void restorePendingAttachment({
    String? imageUrl,
    Map<String, dynamic>? attachment,
    String? label,
  }) {
    _pendingImageUrl = imageUrl;
    _pendingAttachment = attachment;
    _pendingAttachmentLabel = label;
    _safeNotify();
  }

  Future<String?> saveAttachment(ChatMessage msg) async {
    final bytes = decodeDataUrlBytes(msg.attachmentUrl);
    if (bytes == null) {
      return 'Anexo indisponível para download.';
    }
    final fileName = msg.fileName ?? 'anexo';
    final location = await getSaveLocation(suggestedName: fileName);
    if (location == null) return null;
    await File(location.path).writeAsBytes(bytes);
    return 'Arquivo salvo em ${location.path}';
  }

  @override
  void dispose() {
    _disposed = true;
    _recordingTimer?.cancel();
    _recordingTimer = null;
    audioService.dispose();
    super.dispose();
  }
}
