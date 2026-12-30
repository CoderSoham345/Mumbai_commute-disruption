/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import {
  filterStationOptions,
  getMatchedStationAlias,
  nextStationHighlightIndex,
  scrollActiveOptionIntoView,
} from '../utils/stationSelect';
import { useOutsideClick } from '../hooks/useOutsideClick';

export interface StationSelectProps {
  id: string;
  value: string;
  options: readonly string[];
  onChange: (station: string) => void;
  placeholder?: string;
  defaultOpen?: boolean;
  variant?: 'default' | 'borderless';
}

export const StationSelect: React.FC<StationSelectProps> = ({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select or search station...',
  defaultOpen = false,
  variant = 'default',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [isFiltering, setIsFiltering] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(0, options.indexOf(value))
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const shouldScrollRef = useRef<boolean>(false);

  const visibleOptions = isFiltering ? filterStationOptions(options, query) : [...options];
  const displayValue = isOpen && isFiltering ? query : value;
  const hasInputText = displayValue.length > 0;
  const listboxId = `${id}-listbox`;

  const closeDropdown = () => {
    setIsOpen(false);
    setIsFiltering(false);
    setQuery('');
  };

  const openDropdown = () => {
    const selectedIdx = options.indexOf(value);
    shouldScrollRef.current = true;
    setIsFiltering(false);
    setQuery('');
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setIsOpen(true);
  };

  const commitSelection = (station: string) => {
    onChange(station);
    closeDropdown();
  };

  const handleClear = () => {
    shouldScrollRef.current = true;
    setQuery('');
    setIsFiltering(true);
    setHighlightedIndex(0);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  useEffect(() => {
    setIsFiltering(false);
    setQuery('');
  }, [value]);

  useOutsideClick(containerRef, closeDropdown, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeDropdown();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', handleDocumentKeyDown, true);
    return () => document.removeEventListener('keydown', handleDocumentKeyDown, true);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shouldScrollRef.current || highlightedIndex < 0) return;
    shouldScrollRef.current = false;
    scrollActiveOptionIntoView(listRef.current, optionRefs.current[highlightedIndex] ?? null);
  }, [isOpen, highlightedIndex, visibleOptions.length]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextQuery = event.target.value;
    shouldScrollRef.current = true;
    setQuery(nextQuery);
    setIsFiltering(true);
    setHighlightedIndex(0);
    if (!isOpen) setIsOpen(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openDropdown();
      }
      return;
    }

    const nextIdx = nextStationHighlightIndex(highlightedIndex, event.key, visibleOptions.length);
    if (nextIdx !== null) {
      event.preventDefault();
      shouldScrollRef.current = true;
      setHighlightedIndex(nextIdx);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const candidate = visibleOptions[highlightedIndex];
      if (candidate) {
        commitSelection(candidate);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDropdown();
      inputRef.current?.focus();
      return;
    }

    if (event.key === 'Tab') {
      closeDropdown();
    }
  };

  const activeOptionId =
    isOpen && highlightedIndex >= 0 && highlightedIndex < visibleOptions.length
      ? `${id}-option-${highlightedIndex}`
      : undefined;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="off"
          value={displayValue}
          placeholder={placeholder}
          onFocus={() => {
            if (!isOpen) openDropdown();
          }}
          onBlur={(event) => {
            if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
              closeDropdown();
            }
          }}
          onClick={() => {
            if (!isOpen) openDropdown();
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className={
            variant === 'borderless'
              ? `w-full bg-transparent border-0 pl-0 ${
                  hasInputText ? 'pr-14' : 'pr-7'
                } py-1.5 text-xs font-medium text-slate-500 placeholder:text-slate-400 focus:text-slate-900 focus:outline-none transition-colors`
              : `w-full bg-[#1A1A1F] border border-zinc-700 rounded-lg pl-3.5 ${
                  hasInputText ? 'pr-16' : 'pr-9'
                } py-2.5 text-xs font-medium text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-400/20 transition-colors`
          }
        />
        {hasInputText && (
          <button
            type="button"
            aria-label="Clear station search"
            title="Clear search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleClear}
            className={`absolute ${
              variant === 'borderless'
                ? 'right-6 text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                : 'right-8 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            } p-1 rounded-md transition-colors`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle station list"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (isOpen) {
              closeDropdown();
            } else {
              openDropdown();
              inputRef.current?.focus();
            }
          }}
          className={`absolute ${
            variant === 'borderless'
              ? 'right-0 text-slate-500 hover:text-slate-900'
              : 'right-2.5 text-zinc-400 hover:text-zinc-100'
          } p-1 transition-transform`}
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Stations"
          className={`station-dropdown-list absolute left-0 right-0 z-30 mt-1.5 max-h-[min(240px,40vh)] overflow-y-auto overscroll-contain rounded-xl ${
            variant === 'borderless'
              ? 'bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]'
              : 'border border-zinc-700 bg-[#141418] shadow-2xl'
          } py-1`}
        >
          {visibleOptions.length === 0 ? (
            <li role="status" aria-live="polite" className={`px-3.5 py-2.5 text-xs ${variant === 'borderless' ? 'text-slate-500' : 'text-zinc-400'}`}>
              No matching stations found
            </li>
          ) : (
            visibleOptions.map((station, index) => {
              const isHighlighted = index === highlightedIndex;
              const isSelected = station === value;
              const matchedAlias = isFiltering
                ? getMatchedStationAlias(station, query)
                : null;
              return (
                <li
                  key={station}
                  id={`${id}-option-${index}`}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => commitSelection(station)}
                  className={`flex items-center justify-between px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                    variant === 'borderless'
                      ? isHighlighted
                        ? 'bg-blue-50 text-[#3563E9] font-semibold'
                        : isSelected
                        ? 'bg-slate-50 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                      : isHighlighted
                        ? 'bg-[#27272F] text-white font-semibold'
                        : isSelected
                        ? 'bg-[#1D1D23] text-zinc-100 font-semibold'
                        : 'text-zinc-300 hover:bg-[#1E1E24]'
                  }`}
                >
                  <span className="truncate">{station}</span>
                  {matchedAlias && (
                    <span className={`ml-2 shrink-0 text-[10px] ${variant === 'borderless' ? 'text-slate-400' : 'text-zinc-500'}`}>
                      Matched: {matchedAlias.toUpperCase()}
                    </span>
                  )}
                  {isSelected && <Check className={`w-3.5 h-3.5 shrink-0 ml-2 ${variant === 'borderless' ? 'text-[#3563E9]' : 'text-white'}`} />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
