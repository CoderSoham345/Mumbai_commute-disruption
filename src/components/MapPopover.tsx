import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOutsideClick } from '../hooks/useOutsideClick';
import { popoverPosition } from '../utils/popoverPosition';

interface MapPopoverProps {
  marker: SVGGElement;
  mapRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  children: React.ReactNode;
}

export const MapPopover: React.FC<MapPopoverProps> = ({ marker, mapRef, onClose, children }) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const place = () => {
      if (!popoverRef.current || !mapRef.current) return;
      setPosition(popoverPosition(
        marker.getBoundingClientRect(),
        popoverRef.current.getBoundingClientRect(),
        mapRef.current.getBoundingClientRect()
      ));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [marker, mapRef]);

  // The marker closes the popover itself, with its own click.
  useOutsideClick(popoverRef, event => {
    if (!marker.contains(event.target as Node)) onClose();
  });

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div
      ref={popoverRef}
      style={position}
      className="absolute z-30 w-64 max-w-[calc(100%-16px)]"
    >
      {children}
    </div>
  );
};
