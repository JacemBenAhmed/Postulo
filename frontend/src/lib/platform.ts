/** "Ctrl" on Windows/Linux, "⌘" on macOS — for shortcut hints. */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl';
