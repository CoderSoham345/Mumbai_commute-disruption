export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function popoverPosition(pin: Box, popover: { width: number; height: number }, map: Box, gap = 8) {
  const centered = pin.left - map.left + (pin.width - popover.width) / 2;
  const left = Math.max(gap, Math.min(centered, map.width - popover.width - gap));

  const below = pin.top - map.top + pin.height + gap;
  const above = pin.top - map.top - popover.height - gap;
  const fitsBelow = below + popover.height + gap <= map.height;
  return { left, top: fitsBelow ? below : Math.max(gap, above) };
}
