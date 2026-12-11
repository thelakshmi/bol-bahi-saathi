import { describe, expect, it } from "vitest";

import { encodeWavPcm16, wavPeak } from "@/lib/wav";

/** jsdom's Blob predates `.arrayBuffer()`, so fall back to FileReader there. */
function blobBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("encodeWavPcm16", () => {
  it("writes a valid RIFF/WAVE header with the right sizes", async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const blob = encodeWavPcm16(samples, 16_000);

    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + samples.length * 2);

    const bytes = new Uint8Array(await blobBytes(blob));
    const ascii = (start: number, length: number) =>
      String.fromCharCode(...bytes.slice(start, start + length));
    const view = new DataView(bytes.buffer);

    expect(ascii(0, 4)).toBe("RIFF");
    expect(ascii(8, 4)).toBe("WAVE");
    expect(ascii(12, 4)).toBe("fmt ");
    expect(ascii(36, 4)).toBe("data");
    expect(view.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint16(34, true)).toBe(16); // bit depth
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
  });

  it("clamps and scales float samples into the 16-bit range", async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const blob = encodeWavPcm16(samples, 16_000);
    const view = new DataView(await blobBytes(blob));

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(16_383);
    expect(view.getInt16(48, true)).toBe(-16_384);
    expect(view.getInt16(50, true)).toBe(32_767);
    expect(view.getInt16(52, true)).toBe(-32_768);
  });

  it("clips values outside [-1, 1] instead of wrapping", async () => {
    const blob = encodeWavPcm16(new Float32Array([2, -2]), 16_000);
    const view = new DataView(await blobBytes(blob));
    expect(view.getInt16(44, true)).toBe(32_767);
    expect(view.getInt16(46, true)).toBe(-32_768);
  });
});

describe("wavPeak", () => {
  it("measures the peak amplitude of a PCM WAV", async () => {
    const blob = encodeWavPcm16(new Float32Array([0, 0.5, -1, 0.25]), 16_000);
    expect(wavPeak(new Uint8Array(await blobBytes(blob)))).toBeCloseTo(1, 4);

    const quiet = encodeWavPcm16(new Float32Array([0.01, -0.01, 0]), 16_000);
    const peak = wavPeak(new Uint8Array(await blobBytes(quiet)));
    expect(peak).not.toBeNull();
    expect(peak ?? 1).toBeGreaterThan(0.009);
    expect(peak ?? 0).toBeLessThan(0.02);
  });

  it("reports digital silence as zero — the dead-mic case", async () => {
    const blob = encodeWavPcm16(new Float32Array(800), 16_000);
    expect(wavPeak(new Uint8Array(await blobBytes(blob)))).toBe(0);
  });

  it("refuses to judge bytes that are not a measurable WAV", () => {
    expect(wavPeak(new Uint8Array(64))).toBeNull(); // no RIFF header
    expect(wavPeak(new Uint8Array(10))).toBeNull(); // truncated
  });
});
