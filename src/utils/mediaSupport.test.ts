import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectFileKind,
  isAudioFile,
  isVideoFile,
  isBinaryFileKind,
  getMediaMimeType,
  ProjectFile,
} from '../types/editor';
import { rewriteHtmlAssets, setImageDataUrlCache } from './previewRewriter';
import { exportProjectToZip, importProjectFromZip } from './zipEngine';
import { collectDirtyFilesForSave } from './editorPerformance';

test('media helpers classify audio, video, image, and text extensions accurately', () => {
  assert.equal(isAudioFile('track.mp3'), true);
  assert.equal(isAudioFile('assets/sfx.WAV'), true);
  assert.equal(isAudioFile('voice.ogg'), true);
  assert.equal(isAudioFile('clip.m4a'), true);
  assert.equal(isAudioFile('song.flac'), true);
  assert.equal(isAudioFile('photo.png'), false);
  assert.equal(isAudioFile('movie.mp4'), false);

  assert.equal(isVideoFile('intro.mp4'), true);
  assert.equal(isVideoFile('media/demo.WEBM'), true);
  assert.equal(isVideoFile('clip.mov'), true);
  assert.equal(isVideoFile('video.ogv'), true);
  assert.equal(isVideoFile('track.mp3'), false);
  assert.equal(isVideoFile('index.html'), false);

  assert.equal(detectFileKind('sound.mp3'), 'audio');
  assert.equal(detectFileKind('clip.webm'), 'video');
  assert.equal(detectFileKind('logo.webp'), 'image');
  assert.equal(detectFileKind('app.ts'), 'text');

  assert.equal(isBinaryFileKind('image'), true);
  assert.equal(isBinaryFileKind('audio'), true);
  assert.equal(isBinaryFileKind('video'), true);
  assert.equal(isBinaryFileKind('text'), false);

  assert.equal(getMediaMimeType('song.mp3'), 'audio/mpeg');
  assert.equal(getMediaMimeType('effect.wav'), 'audio/wav');
  assert.equal(getMediaMimeType('note.ogg'), 'audio/ogg');
  assert.equal(getMediaMimeType('movie.mp4'), 'video/mp4');
  assert.equal(getMediaMimeType('demo.webm'), 'video/webm');
  assert.equal(getMediaMimeType('clip.mov'), 'video/quicktime');
});

test('rewriteHtmlAssets rewrites audio, video, source, and poster attributes using cached data URLs', () => {
  const now = 1700000000000;
  const audioFile: ProjectFile = {
    id: 'a-1',
    projectId: 'p-1',
    path: 'media/beep.mp3',
    name: 'beep.mp3',
    kind: 'audio',
    mime: 'audio/mpeg',
    size: 4,
    updatedAt: now,
  };
  const videoFile: ProjectFile = {
    id: 'v-1',
    projectId: 'p-1',
    path: 'media/demo.mp4',
    name: 'demo.mp4',
    kind: 'video',
    mime: 'video/mp4',
    size: 4,
    updatedAt: now,
  };
  const posterFile: ProjectFile = {
    id: 'i-1',
    projectId: 'p-1',
    path: 'media/poster.png',
    name: 'poster.png',
    kind: 'image',
    mime: 'image/png',
    size: 4,
    updatedAt: now,
  };

  const audioUrl = 'data:audio/mpeg;base64,SUQz';
  const videoUrl = 'data:video/mp4;base64,AAAA';
  const posterUrl = 'data:image/png;base64,iVBORw==';

  setImageDataUrlCache(audioFile, audioUrl);
  setImageDataUrlCache(videoFile, videoUrl);
  setImageDataUrlCache(posterFile, posterUrl);

  const html = [
    '<audio controls src="media/beep.mp3"></audio>',
    '<video controls src="media/demo.mp4" poster="media/poster.png"></video>',
    '<video controls><source src="./media/demo.mp4" type="video/mp4"></video>',
  ].join('\n');

  const rewritten = rewriteHtmlAssets(html, 'index.html', [audioFile, videoFile, posterFile]);
  assert.ok(rewritten.includes(`<audio controls src="${audioUrl}"></audio>`));
  assert.ok(rewritten.includes(`src="${videoUrl}" poster="${posterUrl}"`));
  assert.ok(rewritten.includes(`<source src="${videoUrl}" type="video/mp4">`));
});

test('zipEngine round-trips audio and video binary blobs with preserved kind and mime', async () => {
  const audioBytes = new Uint8Array([73, 68, 51, 3, 0, 0]);
  const videoBytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);

  const files: ProjectFile[] = [
    {
      id: 'html-1',
      projectId: 'p-1',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: '<audio src="media/song.mp3"></audio>',
      size: 35,
      updatedAt: 1,
      language: 'html',
    },
    {
      id: 'aud-1',
      projectId: 'p-1',
      path: 'media/song.mp3',
      name: 'song.mp3',
      kind: 'audio',
      blob: new Blob([audioBytes], { type: 'audio/mpeg' }),
      mime: 'audio/mpeg',
      size: audioBytes.byteLength,
      updatedAt: 1,
    },
    {
      id: 'vid-1',
      projectId: 'p-1',
      path: 'media/clip.mp4',
      name: 'clip.mp4',
      kind: 'video',
      blob: new Blob([videoBytes], { type: 'video/mp4' }),
      mime: 'video/mp4',
      size: videoBytes.byteLength,
      updatedAt: 1,
    },
  ];

  const zipBlob = await exportProjectToZip(files);
  const imported = await importProjectFromZip(zipBlob, 'p-2');

  const importedAudio = imported.find((f) => f.path === 'media/song.mp3');
  const importedVideo = imported.find((f) => f.path === 'media/clip.mp4');

  assert.ok(importedAudio);
  assert.equal(importedAudio.kind, 'audio');
  assert.equal(importedAudio.mime, 'audio/mpeg');
  assert.ok(importedAudio.blob);
  assert.deepEqual(new Uint8Array(await importedAudio.blob.arrayBuffer()), audioBytes);

  assert.ok(importedVideo);
  assert.equal(importedVideo.kind, 'video');
  assert.equal(importedVideo.mime, 'video/mp4');
  assert.ok(importedVideo.blob);
  assert.deepEqual(new Uint8Array(await importedVideo.blob.arrayBuffer()), videoBytes);
});

test('collectDirtyFilesForSave skips untouched audio and video blobs during text saves', () => {
  const audioFile: ProjectFile = {
    id: 'a-1',
    projectId: 'p-1',
    path: 'media/song.mp3',
    name: 'song.mp3',
    kind: 'audio',
    blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' }),
    mime: 'audio/mpeg',
    size: 3,
    updatedAt: 100,
  };
  const videoFile: ProjectFile = {
    id: 'v-1',
    projectId: 'p-1',
    path: 'media/clip.mp4',
    name: 'clip.mp4',
    kind: 'video',
    blob: new Blob([new Uint8Array([4, 5, 6])], { type: 'video/mp4' }),
    mime: 'video/mp4',
    size: 3,
    updatedAt: 100,
  };
  const htmlFile: ProjectFile = {
    id: 'h-1',
    projectId: 'p-1',
    path: 'index.html',
    name: 'index.html',
    kind: 'text',
    content: '<h1>Old</h1>',
    size: 12,
    updatedAt: 100,
    language: 'html',
  };

  const dirtyIds = new Set(['a-1', 'v-1', 'h-1']);
  const pendingContentMap = new Map([['h-1', '<h1>New</h1>']]);

  const { dirtyFiles } = collectDirtyFilesForSave([audioFile, videoFile, htmlFile], dirtyIds, pendingContentMap, 200);
  assert.equal(dirtyFiles.length, 1);
  assert.equal(dirtyFiles[0].id, 'h-1');
  assert.equal(dirtyFiles[0].content, '<h1>New</h1>');
});
