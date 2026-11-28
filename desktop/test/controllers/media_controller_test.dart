import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:skyripple_desktop/controllers/media_controller.dart';
import 'package:skyripple_desktop/models/chat_models.dart';
import 'package:skyripple_desktop/services/audio_service.dart';
import 'package:skyripple_desktop/widgets/chat_bubble.dart';

class _FakeAudioService implements AudioService {
  bool recordingSupported = true;
  bool playbackSupported = true;
  bool disposed = false;
  bool cancelled = false;
  bool stoppedPlayback = false;
  VoidCallback? lastOnCompleted;

  @override
  Future<bool> get isRecordingSupported async => recordingSupported;

  @override
  Future<bool> get isPlaybackSupported async => playbackSupported;

  @override
  Future<void> startRecording() async {}

  @override
  Future<RecordedAudio?> stopRecording() async {
    return RecordedAudio(
      bytes: Uint8List.fromList([1, 2, 3, 4]),
      mimeType: 'audio/wav',
      fileName: 'voz.wav',
      duration: const Duration(seconds: 2),
    );
  }

  @override
  Future<void> cancelRecording() async {
    cancelled = true;
  }

  @override
  Future<void> play(
    String url, {
    required String messageId,
    VoidCallback? onCompleted,
  }) async {
    lastOnCompleted = onCompleted;
  }

  @override
  Future<void> stopPlayback() async {
    stoppedPlayback = true;
  }

  @override
  void dispose() {
    disposed = true;
  }
}

void main() {
  test('recording lifecycle builds attachment and cancel resets state',
      () async {
    final audio = _FakeAudioService();
    final media = MediaController(audioService: audio);

    final err = await media.startRecording();
    expect(err, isNull);
    expect(media.isRecordingAudio, isTrue);

    final result = await media.stopAndBuildAudioAttachment();
    expect(result.error, isNull);
    expect(result.attachment?['name'], 'voz.wav');
    expect(media.isRecordingAudio, isFalse);
    expect(media.pendingAttachmentLabel, 'voz.wav');

    media.clearPendingAttachment();
    expect(media.pendingAttachmentLabel, isNull);

    await media.startRecording();
    expect(media.isRecordingAudio, isTrue);
    await media.cancelRecording();
    expect(media.isRecordingAudio, isFalse);
    expect(audio.cancelled, isTrue);

    media.dispose();
    expect(audio.disposed, isTrue);
  });

  test('togglePlayback tracks playingMessageId and clears on stop/complete',
      () async {
    final audio = _FakeAudioService();
    final media = MediaController(audioService: audio);
    final msg = ChatMessage(
      id: 'm-audio',
      senderId: 'u2',
      senderName: 'Ana',
      text: '',
      timestamp: '12:00',
      isSent: false,
      kind: ChatBubbleKind.audio,
      attachmentUrl: 'data:audio/wav;base64,AQID',
    );

    final err = await media.togglePlayback(msg);
    expect(err, isNull);
    expect(media.playingMessageId, 'm-audio');
    expect(media.isAudioPlaying, isTrue);

    audio.lastOnCompleted?.call();
    expect(media.playingMessageId, isNull);
    expect(media.isAudioPlaying, isFalse);

    await media.togglePlayback(msg);
    expect(media.playingMessageId, 'm-audio');
    await media.togglePlayback(msg);
    expect(audio.stoppedPlayback, isTrue);
    expect(media.playingMessageId, isNull);

    media.dispose();
  });
}
