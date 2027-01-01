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
import { getLocalizedStationName } from '../data/stationNames';
import { useOutsideClick } from '../hooks/useOutsideClick';
import { useI18n } from '../i18n/I18nContext';

export interface StationSelectProps {
  id: string;
  value: string;
  options: readonly string[];
  onChange: (station: string) => void;
  label?: string;
  placeholder?: string;
  defaultOpen?: boolean;
  quickPicks?: readonly string[];
}

export const StationSelect: React.FC<StationSelectProps> = ({
  id,
  value,
  options,
  onChange,
 fix/station-autocomplete-outside-click
  label,
  placeholder = 'Select or search station...',

  placeholder,
 main
  defaultOpen = false,
  quickPicks = [],
}) => {
  const { t, locale } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('planner.fields.stationPlaceholder');
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [isFiltering, setIsFiltering] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    quickPicks.some((station) => options.includes(station)) ? 0 : Math.max(0, options.indexOf(value))
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const shouldScrollRef = useRef<boolean>(false);

 feat/devanagari-station-search
  const visibleOptions = isFiltering ? filterStationOptions(options, query) : [...options];
  const displayValue = isOpen && isFiltering ? query : getLocalizedStationName(value, locale);

  const frequent = !isFiltering || !query.trim()
    ? [...new Set(quickPicks)].filter((station) => options.includes(station)).slice(0, 4)
    : [];
  const remaining = filterStationOptions(options, isFiltering ? query : '')
    .filter((station) => !frequent.includes(station));
  const visibleOptions = [...frequent, ...remaining];
  const displayValue = isOpen && isFiltering ? query : value;
 main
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
    setHighlightedIndex(quickPicks.some((station) => options.includes(station)) ? 0 : Math.max(0, selectedIdx));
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
    // Let the input method finish composing the query before handling selection.
    if (event.nativeEvent.isComposing) return;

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
      if (candidate) commitSelection(candidate);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDropdown();
      inputRef.current?.focus();
      return;
    }

    if (event.key === 'Tab') closeDropdown();
  };

  const activeOptionId =
    isOpen && highlightedIndex >= 0 && highlightedIndex < visibleOptions.length
      ? `${id}-option-${highlightedIndex}`
      : undefined;

  function renderOption(station: string, index: number, chip = false) {
    const isHighlighted = index === highlightedIndex;
    const isSelected = station === value;
    const matchedAlias = isFiltering ? getMatchedStationAlias(station, query) : null;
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
        className={`flex items-center justify-between text-xs cursor-pointer transition-colors ${
          chip ? 'rounded-full border border-blue-200 px-2 py-1' : 'px-3.5 py-2'
        } ${
          isHighlighted
            ? 'bg-blue-50 text-blue-900 font-semibold'
            : isSelected
            ? 'bg-slate-50 text-slate-900 font-semibold'
            : 'text-slate-700 hover:bg-slate-50'
        }`}
      >
        <span className="truncate">{station}</span>
        {matchedAlias && (
          <span className="ml-2 shrink-0 text-[10px] text-slate-400">
            {t('planner.fields.matchedAlias', { alias: matchedAlias.toUpperCase() })}
          </span>
        )}
        {isSelected && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 ml-2" />}
      </li>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      {label && <label htmlFor={id} className="block text-xs font-semibold text-slate-400 mb-1">{label}</label>}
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
          aria-label={label}
          autoComplete="off"
          value={displayValue}
          placeholder={resolvedPlaceholder}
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
          className={`w-full bg-slate-50 border border-slate-200 rounded-xl pl-3.5 ${hasInputText ? 'pr-16' : 'pr-9'
            } py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-400`}
        />
        {hasInputText && (
          <button
            type="button"
            aria-label={t('planner.fields.clearSearchAria')}
            title={t('planner.fields.clearSearchTitle')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleClear}
            className="absolute right-8 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('planner.fields.toggleListAria')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (isOpen) {
              closeDropdown();
            } else {
              openDropdown();
              inputRef.current?.focus();
            }
          }}
          className="absolute right-2.5 p-1 text-slate-500 hover:text-slate-800 transition-transform"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={t('planner.fields.stationsListboxAria')}
          className="station-dropdown-list absolute left-0 right-0 z-30 mt-1.5 max-h-[min(240px,40vh)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {visibleOptions.length === 0 ? (
            <li role="status" aria-live="polite" className="px-3.5 py-2.5 text-xs text-slate-500">
              {t('planner.fields.noStationsFound')}
            </li>
          ) : (
 feat/devanagari-station-search
            visibleOptions.map((station, index) => {
              const isHighlighted = index === highlightedIndex;
              const isSelected = station === value;
              const label = getLocalizedStationName(station, locale);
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
  isHighlighted
    ? 'bg-blue-50 text-blue-900 font-semibold'
    : isSelected
    ? 'bg-slate-50 text-slate-900 font-semibold'
    : 'text-slate-700 hover:bg-slate-50'
}`}
                >
                  <span className="truncate">{label}</span>
                  {matchedAlias && matchedAlias !== label.normalize('NFC') && (
                    <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                      {t('planner.fields.matchedAlias', { alias: matchedAlias.toUpperCase() })}
                    </span>
                  )}
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 ml-2" />}

            <>
              {frequent.length > 0 && (
                <li role="presentation" className="border-b border-slate-100 px-3 py-2">
                  <span id={`${id}-frequent`} className="text-xs font-semibold text-slate-600">{t('planner.fields.frequentStations')}</span>
                  <ul role="group" aria-labelledby={`${id}-frequent`} className="mt-1 flex flex-wrap gap-1.5">
                    {frequent.map((station, index) => renderOption(station, index, true))}
                  </ul>
 main
                </li>
              )}
              {remaining.map((station, index) => renderOption(station, frequent.length + index))}
            </>
          )}
        </ul>
      )}
    </div>
  );
};
