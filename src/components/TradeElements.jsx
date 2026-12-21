import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';

export function getTradeElementKey(item) {
  const type = String(item.itemType || item.type || 'item').toLowerCase();
  const id = item.id || item.code || item.name || item.fullName || '';
  return `${type}:${String(id)}`;
}

export function getTradeElementName(item) {
  return item.name || item.fullName || item.organizationName || item.tradeName || item.code || '';
}

export function TradeElementSelector({
  items,
  value,
  onSelect,
  ariaLabel = 'Trade Element',
  placeholder = 'Search trade elements...',
  disabled = false
}) {
  const inputRef = useRef(null);
  const rootRef = useRef(null);
  const optionsRef = useRef(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const selected = items.find(item => getTradeElementKey(item) === value);
  const filteredItems = items.filter(item => {
    const searchText = [
      getTradeElementName(item),
      item.code,
      item.barcode,
      item.itemType,
      item.type
    ].filter(Boolean).join(' ').toLowerCase();
    return searchText.includes(query.trim().toLowerCase());
  });

  useEffect(() => {
    if (selected) setQuery(getTradeElementName(selected));
    else setQuery('');
  }, [value, selected]);

  useEffect(() => {
    if (!open) return undefined;
    const updatePosition = () => {
      const bounds = inputRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const roomBelow = window.innerHeight - bounds.bottom - 12;
      const maxHeight = Math.max(100, Math.min(280, roomBelow));
      const top = roomBelow >= 160 || bounds.top < 280
        ? bounds.bottom + 4
        : Math.max(8, bounds.top - maxHeight - 4);
      setPosition({ top, left: bounds.left, width: bounds.width, maxHeight });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const closeOnOutsideClick = event => {
      if (!rootRef.current?.contains(event.target) && !optionsRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, [open]);

  const choose = item => {
    setQuery(getTradeElementName(item));
    setOpen(false);
    onSelect(item);
  };

  const handleKeyDown = event => {
    if (event.key === 'Escape') {
      setOpen(false);
      setQuery(selected ? getTradeElementName(selected) : '');
    } else if (event.key === 'Enter' && open && filteredItems.length) {
      event.preventDefault();
      choose(filteredItems[0]);
    } else if (event.key === 'ArrowDown') {
      setOpen(true);
    }
  };

  return (
    <div className="trade-element-selector" ref={rootRef}>
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={event => {
          setQuery(event.target.value);
          setOpen(true);
          if (value) onSelect(null);
        }}
        onKeyDown={handleKeyDown}
      />
      {open && position && createPortal(
        <div
          ref={optionsRef}
          id={listId}
          className="trade-element-options"
          role="listbox"
          style={position}
        >
          {filteredItems.length ? filteredItems.map(item => {
            const key = getTradeElementKey(item);
            return (
              <button
                type="button"
                role="option"
                aria-selected={key === value}
                key={key}
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(item)}
              >
                <span>{getTradeElementName(item)}</span>
                <small>{item.itemType || item.type || 'Item'}{item.code ? ` · ${item.code}` : ''}</small>
              </button>
            );
          }) : <div className="trade-element-no-results">No matching trade elements.</div>}
        </div>,
        document.body
      )}
    </div>
  );
}

export default function TradeElements({ children, onAddLine, disabled = false }) {
  return (
    <section className="trade-elements">
      {children}
      <div className="trade-elements-add">
        <button type="button" disabled={disabled} onClick={onAddLine}>
          <Plus aria-hidden="true" /> + Add
        </button>
      </div>
    </section>
  );
}
