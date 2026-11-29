/**
 * Browser-side audio → WAV helpers.
 *
 * Chrome/Firefox MediaRecorder only emits webm/ogg (opus), which Sarvam's
 * Indian-ASR endpoint refuses ("Invalid file type"). Decoding the recording
 * and re-encoding it as mono 16 kHz PCM WAV lets Step A reach Sarvam first,
 * with the raw blob still usable as the Groq fallback.
 */

/** Encode float samples as 16-bit mono PCM WAV. Pure — unit tested. */
export function encodeWavPcm16(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // format = PCM
  view.setUint16(22, 1, true); // channels = mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Decode any recorded blob to mono 16 kHz WAV, or `null` when the browser
 * cannot decode it (the caller then ships the original blob to Groq).
 */
export async function convertToWav(blob: Blob, sampleRate = 16_000): Promise<Blob | null> {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioCtx || !blob.size) return null;

  const context = new AudioCtx();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const length = decoded.length;
    if (!length) return null;

    // Mix every channel down to one.
    const mono = new Float32Array(length);
    const channelCount = decoded.numberOfChannels || 1;
    for (let channel = 0; channel < channelCount; channel += 1) {
      const data = decoded.getChannelData(channel);
      for (let index = 0; index < length; index += 1) {
        mono[index] = (mono[index] ?? 0) + (data[index] ?? 0) / channelCount;
      }
    }

    const ratio = decoded.sampleRate / sampleRate;
    if (ratio <= 1) return encodeWavPcm16(mono, decoded.sampleRate);

    // Box-filtered decimation — cheap anti-aliasing before throwing samples away.
    const outLength = Math.floor(length / ratio);
    const out = new Float32Array(outLength);
    for (let index = 0; index < outLength; index += 1) {
      const start = Math.floor(index * ratio);
      const end = Math.max(start + 1, Math.floor((index + 1) * ratio));
      let sum = 0;
      for (let cursor = start; cursor < end && cursor < length; cursor += 1) {
        sum += mono[cursor] ?? 0;
      }
      out[index] = sum / (end - start);
    }

    return encodeWavPcm16(out, sampleRate);
  } catch {
    return null;
  } finally {
    void context.close().catch(() => undefined);
  }
}
