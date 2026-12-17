import { useEffect, useRef, useState } from 'react';

export type SpeechLangCode = 'ar-EG' | 'en-US';

export interface UseBilingualVoiceOptions {
  speakerLabels?: boolean;
}

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB limit matching server JSON payload limit

export function useBilingualVoice(
  onTranscriptAppend: (text: string) => void,
  options?: UseBilingualVoiceOptions
) {
  const [speechLang, setSpeechLang] = useState<SpeechLangCode>('ar-EG');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [transcribedBy, setTranscribedBy] = useState<string | null>(null);
  const [assemblyAiMissing, setAssemblyAiMissing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const onTranscriptRef = useRef(onTranscriptAppend);
  onTranscriptRef.current = onTranscriptAppend;

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const transcribeAudio = async (
    useDemoFallback = false,
    overrideBase64?: string,
    overrideMimeType?: string
  ): Promise<boolean> => {
    const b64 = overrideBase64 ?? audioBase64;
    const mime = overrideMimeType ?? audioMimeType;

    if (!b64 && !useDemoFallback) {
      return false;
    }

    setIsTranscribing(true);
    setVoiceError(null);
    setAssemblyAiMissing(false);

    try {
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: useDemoFallback ? undefined : b64,
          audioMimeType: useDemoFallback ? undefined : mime,
          speakerLabels: Boolean(options?.speakerLabels),
          useDemoFallback,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.assemblyAiMissing) {
          setAssemblyAiMissing(true);
        }
        setVoiceError(data.error || 'AssemblyAI audio transcription failed.');
        return false;
      }

      if (data.transcript) {
        onTranscriptRef.current(String(data.transcript));
      }
      setTranscribedBy(String(data.modelUsed || 'assemblyai'));
      // Clear raw base64 once transcribed so SOAP extraction does not re-transcribe duplicate audio
      setAudioBase64(null);
      setAssemblyAiMissing(false);
      return true;
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : 'Network error during audio transcription.'
      );
      return false;
    } finally {
      setIsTranscribing(false);
    }
  };

  const startCapture = async () => {
    setVoiceError(null);
    setAssemblyAiMissing(false);
    setTranscribedBy(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError(
        'Microphone capture is unavailable in this browser context. You can upload an audio file for AssemblyAI transcription, type directly in Arabic/English, or load the bilingual sample.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const b64 = dataUrl.split(',')[1] || '';
          setAudioBase64(b64);
          setAudioMimeType(blob.type || mimeType);
          setAudioFileName(`voice_capture_${Date.now()}.webm`);
          if (b64) {
            void transcribeAudio(false, b64, blob.type || mimeType);
          }
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setVoiceError(
        'Microphone permission denied or unavailable. Upload an audio file for AssemblyAI transcription, type in Arabic/English, or load the bilingual sample.'
      );
    }
  };

  const stopCapture = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
  };

  const attachAudioFile = (file: File) => {
    setVoiceError(null);
    setAssemblyAiMissing(false);
    setTranscribedBy(null);

    if (file.size > MAX_AUDIO_BYTES) {
      setVoiceError(
        'Audio file exceeds 10 MB limit. Please upload a shorter or compressed audio clip.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const b64 = result.split(',')[1] || '';
      const mimeType = file.type || 'audio/mp3';
      setAudioBase64(b64);
      setAudioMimeType(mimeType);
      setAudioFileName(file.name);
      if (b64) {
        void transcribeAudio(false, b64, mimeType);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearAudio = () => {
    setAudioBase64(null);
    setAudioMimeType(null);
    setAudioFileName(null);
    setTranscribedBy(null);
    setAssemblyAiMissing(false);
    setVoiceError(null);
  };

  return {
    speechLang,
    setSpeechLang,
    isRecording,
    isTranscribing,
    recordingSeconds,
    audioBase64,
    audioMimeType,
    audioFileName,
    transcribedBy,
    assemblyAiMissing,
    voiceError,
    setVoiceError,
    startCapture,
    stopCapture,
    attachAudioFile,
    transcribeAudio,
    clearAudio,
  };
}
