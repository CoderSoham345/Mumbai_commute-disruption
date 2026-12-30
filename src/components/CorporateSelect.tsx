/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { useOutsideClick } from '../hooks/useOutsideClick';

export interface CorporateSelectOption<T extends string | number> {
  value: T;
  label: string;
}

export interface CorporateSelectProps<T extends string | number> {
  id: string;
  labelId?: string;
  value: T;
  options: readonly CorporateSelectOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

/** Custom floating select dropdown that matches the borderless corporate UI. */
export function CorporateSelect<T extends string | number>({
  id,
  labelId,
  value,
  options,
  onChange,
  className = '',
}: CorporateSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(0, options.findIndex((o) => o.value === value))
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useOutsideClick(containerRef, () => setIsOpen(false), isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onEsc, true);
    return () => document.removeEventListener('keydown', onEsc, true);
  }, [isOpen]);

  const selectedOption = options.find((o) => o.value === value) ?? options[0];
  const listboxId = `${id}-listbox`;

  const toggleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
    } else {
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
      setIsOpen(true);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleOpen();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setHighlightedIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setHighlightedIndex(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const chosen = options[highlightedIndex];
      if (chosen) {
        onChange(chosen.value);
      }
      setIsOpen(false);
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        onClick={toggleOpen}
        onKeyDown={handleKeyDown}
        className="w-full flex items-center justify-between gap-2 bg-transparent py-1.5 text-left text-xs font-medium text-slate-500 hover:text-slate-900 focus:text-slate-900 focus:outline-none transition-colors cursor-pointer"
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#3563E9]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <motion.ul
          id={listboxId}
          role="listbox"
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className="absolute left-0 right-0 z-40 mt-2 rounded-xl bg-white/95 backdrop-blur-md py-1.5 shadow-[0_14px_34px_rgba(15,23,42,0.12)] max-h-56 overflow-y-auto"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li
                key={String(opt.value)}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                  buttonRef.current?.focus();
                }}
                className={`flex items-center justify-between px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                  isHighlighted
                    ? 'bg-blue-50/90 text-[#3563E9] font-semibold'
                    : isSelected
                      ? 'bg-slate-50/80 text-slate-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#3563E9] shrink-0 ml-2" aria-hidden="true" />}
              </li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
}
