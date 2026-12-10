import { useRef, useState, useEffect, useCallback } from 'react';
import {
  MAX_RECORDING_SECONDS,
  audioBlobToAttachment,
  pickSupportedAudioMimeType
} from '../utils/attachments';

export const useAudioRecorder = ({ onRecorded, onError }) => {
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const cancelledRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    onRecordedRef.current = onRecorded;
  }, [onRecorded]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    setSeconds(0);
  }, []);

  useEffect(() => () => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    cleanup();
  }, [cleanup]);

  const stopAndSendRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    cleanup();
  }, [cleanup]);

  const startRecording = useCallback(async () => {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      onErrorRef.current?.('Gravação de áudio não suportada neste dispositivo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);

      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        const wasCancelled = cancelledRef.current;
        cleanup();
        if (wasCancelled || blob.size === 0) return;

        try {
          const attachment = await audioBlobToAttachment(blob);
          await onRecordedRef.current?.(attachment);
        } catch (err) {
          onErrorRef.current?.(err?.message || 'Falha ao processar áudio gravado.');
        }
      };

      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (prev + 1 >= MAX_RECORDING_SECONDS) {
            stopAndSendRecording();
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanup();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        onErrorRef.current?.('Permissão de microfone negada. Ative o acesso ao microfone nas configurações.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        onErrorRef.current?.('Nenhum microfone disponível neste dispositivo.');
      } else {
        onErrorRef.current?.('Não foi possível iniciar a gravação de áudio.');
      }
    }
  }, [recording, cleanup, stopAndSendRecording]);

  return {
    recording,
    seconds,
    startRecording,
    cancelRecording,
    stopAndSendRecording
  };
};
