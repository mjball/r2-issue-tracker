import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

// The Devvit plugin is for the build only; it is not wanted while testing.
export default defineConfig({ plugins: process.env.VITEST ? [] : [devvit()] });
