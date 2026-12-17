export interface AssemblyAITranscriptionResult {
  text: string;
  languageCode?: string;
  modelUsed: string;
}

export function isAssemblyAiConfigured(): boolean {
  const key = process.env.ASSEMBLYAI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_ASSEMBLYAI_API_KEY');
}

function getAssemblyAiKey(): string {
  const key = process.env.ASSEMBLYAI_API_KEY?.trim();
  if (!key || key === 'MY_ASSEMBLYAI_API_KEY') {
    throw new Error(
      'ASSEMBLYAI_API_KEY is not configured in server environment secrets.'
    );
  }
  return key;
}

export async function transcribeWithAssemblyAI(params: {
  audioBase64: string;
  audioMimeType?: string;
  speakerLabels?: boolean;
}): Promise<AssemblyAITranscriptionResult> {
  const apiKey = getAssemblyAiKey();

  const cleanBase64 = params.audioBase64.includes(',')
    ? params.audioBase64.split(',')[1] || ''
    : params.audioBase64;
  const audioBuffer = Buffer.from(cleanBase64, 'base64');

  if (audioBuffer.length === 0) {
    throw new Error('Uploaded audio payload is empty.');
  }

  // 1. Upload raw audio binary to AssemblyAI
  const uploadRes = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'content-type': 'application/octet-stream',
    },
    body: audioBuffer,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(
      `AssemblyAI audio upload failed (${uploadRes.status}): ${errText}`
    );
  }

  const { upload_url } = (await uploadRes.json()) as { upload_url?: string };
  if (!upload_url) {
    throw new Error('AssemblyAI did not return an upload_url.');
  }

  // 2. Submit bilingual (Arabic / English) transcription job with automatic language detection
  const createRes = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      audio_url: upload_url,
      language_detection: true,
      speech_models: ['assemblyai-stt-3-7', 'universal-2'],
      speaker_labels: Boolean(params.speakerLabels),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(
      `AssemblyAI transcription submission failed (${createRes.status}): ${errText}`
    );
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error('AssemblyAI did not return a transcript job id.');
  }

  // 3. Poll until completed or failed (max ~90 seconds)
  const pollUrl = `https://api.assemblyai.com/v2/transcript/${created.id}`;
  const deadline = Date.now() + 90_000;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    const pollRes = await fetch(pollUrl, {
      headers: { authorization: apiKey },
    });
    if (!pollRes.ok) {
      const errText = await pollRes.text();
      throw new Error(
        `AssemblyAI polling failed (${pollRes.status}): ${errText}`
      );
    }

    const result = (await pollRes.json()) as {
      status: 'queued' | 'processing' | 'completed' | 'error';
      text?: string;
      error?: string;
      language_code?: string;
      speech_model_used?: string;
      utterances?: Array<{ speaker: string; text: string }>;
    };

    if (result.status === 'error') {
      throw new Error(result.error || 'AssemblyAI transcription failed.');
    }

    if (result.status === 'completed') {
      const formattedUtterances =
        params.speakerLabels &&
        Array.isArray(result.utterances) &&
        result.utterances.length > 0
          ? result.utterances
              .map((u) => `Speaker ${u.speaker}: ${u.text}`)
              .join('\n')
          : '';

      const finalText = (formattedUtterances || result.text || '').trim();
      return {
        text: finalText,
        languageCode: result.language_code,
        modelUsed: result.speech_model_used || 'assemblyai',
      };
    }
  }

  throw new Error('AssemblyAI transcription timed out after 90 seconds.');
}
