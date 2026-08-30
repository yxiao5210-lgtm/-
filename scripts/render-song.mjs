import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ODE_TO_JOY_NOTES,
  SONG_BEAT_MS,
  SONG_END_MS,
  SONG_LEAD_IN_MS,
} from '../lib/song-chart.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(root, 'public', 'audio');
const wavPath = path.join(outputDir, 'ode-to-joy.tmp.wav');
const sampleRate = 44_100;
const samples = new Float32Array(Math.ceil((SONG_END_MS / 1000) * sampleRate));

for (const note of ODE_TO_JOY_NOTES) {
  const start = Math.floor(((SONG_LEAD_IN_MS + note.beat * SONG_BEAT_MS) / 1000) * sampleRate);
  const seconds = Math.max(0.3, (note.durationBeats * SONG_BEAT_MS) / 1000);
  const length = Math.min(samples.length - start, Math.ceil((seconds + 0.7) * sampleRate));
  const frequency = 440 * 2 ** ((note.pitch - 69) / 12);
  for (let offset = 0; offset < length; offset += 1) {
    const time = offset / sampleRate;
    const attack = Math.min(1, time / 0.008);
    const envelope =
      attack * Math.exp((-3.4 * time) / seconds) * Math.min(1, (seconds + 0.7 - time) / 0.08);
    const tone =
      Math.sin(2 * Math.PI * frequency * time) +
      0.38 * Math.sin(4 * Math.PI * frequency * time) +
      0.14 * Math.sin(6 * Math.PI * frequency * time);
    samples[start + offset] += tone * envelope * note.velocity * 0.18;
  }
}

function createWav(pcm) {
  const buffer = Buffer.alloc(44 + pcm.length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(pcm.length * 2, 40);
  for (let index = 0; index < pcm.length; index += 1) {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[index])) * 32767), 44 + index * 2);
  }
  return buffer;
}

await mkdir(outputDir, { recursive: true });
await writeFile(wavPath, createWav(samples));
for (const [name, codec] of [
  ['ode-to-joy.mp3', 'libmp3lame'],
  ['ode-to-joy.ogg', 'libvorbis'],
]) {
  const result = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      wavPath,
      '-ac',
      '1',
      '-b:a',
      '64k',
      '-c:a',
      codec,
      path.join(outputDir, name),
    ],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) throw new Error(`ffmpeg failed while creating ${name}`);
}
await rm(wavPath);
