// Darstellung: hell, dunkel (Standard) oder wie das Gerät. Gilt nur für dieses Gerät, nicht für die Cloud.
import { applyFarbe } from './farbe.js';

const KEY = 'disziplin.theme';
export const THEMES = [['hell', 'Hell'], ['dunkel', 'Dunkel'], ['auto', 'Wie das Gerät']];

export function getTheme() {
  try {
    const v = localStorage.getItem(KEY);
    return THEMES.some(([id]) => id === v) ? v : 'dunkel';
  } catch {
    return 'dunkel';
  }
}

export function applyTheme(choice = getTheme()) {
  const dark = choice === 'dunkel' || (choice === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  applyFarbe(dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a0c10' : '#f6f7f9');
}

export function setTheme(choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* ohne Speicher gilt die Wahl nur bis zum Neuladen */
  }
  applyTheme(choice);
}

if (typeof window !== 'undefined') window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => getTheme() === 'auto' && applyTheme());
