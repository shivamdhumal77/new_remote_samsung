import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../public/commands.js';

const cases = [
  ['Open Netflix', { type: 'open', app: 'netflix' }],
  ['netflix', { type: 'open', app: 'netflix' }],
  ['YouTube kholo', { type: 'open', app: 'youtube' }],
  ['यूट्यूब खोलो', { type: 'open', app: 'youtube' }],
  ['open prime video', { type: 'open', app: 'prime' }],
  ['pause', { type: 'control', action: 'pause' }],
  ['play', { type: 'control', action: 'resume' }],
  ['next video', { type: 'control', action: 'next' }],
  ['volume up', { type: 'control', action: 'volumeUp' }],
  ['volume up 5', { type: 'control', action: 'volumeUp', times: 5 }],
  ['decrease volume by three', { type: 'control', action: 'volumeDown', times: 3 }],
  ['channel 105', { type: 'channel', number: '105' }],
  ['top 10', { type: 'search', query: 'top 10', autoplay: false }],
  ['mute', { type: 'control', action: 'mute' }],
  ['go back', { type: 'control', action: 'back' }],
  ['play Kesariya song', { type: 'search', query: 'kesariya song', autoplay: true }],
  ['arijit singh ke gaane lagao', { type: 'search', query: 'arijit singh ke gaane', autoplay: true }],
  ['search cricket highlights on YouTube.', { type: 'search', query: 'cricket highlights', autoplay: false }],
  ['marathi movies', { type: 'search', query: 'marathi movies', autoplay: false }],
  ['youtube par comedy', { type: 'search', query: 'comedy', autoplay: false }],
  ['search stranger things on netflix', { type: 'appSearch', app: 'netflix' }],
  ['optimus prime video clips on youtube', { type: 'search', query: 'optimus prime video clips', autoplay: false }],
  ['mirzapur on prime video', { type: 'appSearch', app: 'prime' }],
  ['   ', { type: 'none' }],
];

for (const [said, want] of cases) {
  test(`"${said}"`, () => assert.deepEqual(parse(said), want));
}
