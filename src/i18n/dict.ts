// The full dictionary [中文, English]. Used only at build time (injected into the HTML page) and by tests.
import core from './dict/core';
import events from './dict/events';
import quiz from './dict/quiz';
import endings from './dict/endings';
import story from './dict/story';
import ui from './dict/ui';

export const DICT: Record<string, [string, string]> = { ...core, ...events, ...quiz, ...endings, ...story, ...ui };
