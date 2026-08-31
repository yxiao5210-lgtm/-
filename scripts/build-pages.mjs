import { copyFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const outputDirectory = path.resolve('pages-dist');
const sources = [
  ['交付文件/欢乐键旅-单文件版.html', 'index.html'],
  ['交付文件/architecture.html', 'architecture.html'],
  ['交付文件/audio-sync.html', 'audio-sync.html'],
  ['交付文件/engineering.html', 'engineering.html'],
  ['交付文件/404.html', '404.html'],
  ['交付文件/og.svg', 'og.svg'],
];

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });

for (const [source, destination] of sources) {
  try {
    await copyFile(source, path.join(outputDirectory, destination));
  } catch (error) {
    throw new Error('Pages source missing: ' + source, { cause: error });
  }
}

console.log('Built Pages artifact: ' + outputDirectory);
