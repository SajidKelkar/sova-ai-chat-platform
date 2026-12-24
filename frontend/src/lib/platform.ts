// Used to show the right shortcut key (Cmd on Mac, Ctrl elsewhere) and to hide
// keyboard hints on phones and tablets.
export const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

export const MOD_KEY_LABEL = IS_MAC ? '⌘' : 'Ctrl';

export const IS_TOUCH_DEVICE =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
