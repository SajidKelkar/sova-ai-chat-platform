import type { PointerEvent } from 'react';

// Stores the pointer position inside an element as CSS variables, so stylesheets can draw light
// that follows the cursor (spotlights and glowing card borders). Touch input is ignored.
export function trackPointer(
  event: PointerEvent<HTMLElement>,
  xVar = '--mx',
  yVar = '--my',
) {
  if (event.pointerType === 'touch') return;

  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  element.style.setProperty(xVar, `${event.clientX - rect.left}px`);
  element.style.setProperty(yVar, `${event.clientY - rect.top}px`);
}
