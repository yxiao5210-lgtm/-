import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SONG_IDS } from '../lib/song-catalog.mjs';
import { getSongDefinition } from '../lib/song-chart.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(root, 'public', 'audio');
const standaloneDir = path.join(outputDir, 'standalone');
const sampleRate = 44_100;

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

function renderSongPcm(song) {
  const samples = new Float32Array(Math.ceil((song.endMs / 1000) * sampleRate));
  const beatMs = 60_000 / song.bpm;
  for (const note of song.notes) {
    const start = Math.floor(((song.leadInMs + note.beat * beatMs) / 1000) * sampleRate);
    const seconds = Math.max(0.3, (note.durationBeats * beatMs) / 1000);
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
  return samples;
}

function encode(wavPath, outputPath, codec, bitrate) {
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
      bitrate,
      '-c:a',
      codec,
      outputPath,
    ],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) throw new Error(`ffmpeg failed while creating ${outputPath}`);
}

await mkdir(outputDir, { recursive: true });
await mkdir(standaloneDir, { recursive: true });
for (const id of SONG_IDS) {
  const song = getSongDefinition(id);
  const wavPath = path.join(outputDir, `${id}.tmp.wav`);
  await writeFile(wavPath, createWav(renderSongPcm(song)));
  encode(wavPath, path.join(outputDir, `${id}.mp3`), 'libmp3lame', '64k');
  encode(wavPath, path.join(outputDir, `${id}.ogg`), 'libvorbis', '64k');
  encode(wavPath, path.join(standaloneDir, `${id}.mp3`), 'libmp3lame', '32k');
  await rm(wavPath);
}
