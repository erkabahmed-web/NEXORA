import React, { useMemo, useState } from 'react';
import { useTranslation } from '../i18n';

function getValue(row, column) {
  return column.value ? column.value(row) : row[column.key];
}

function statusClass(value) {
  return String(value || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function DataTable({
  columns,
  rows,
  rowKey = row => row.id || row.code || row.reference,
  emptyMessage,
  searchPlaceholder,
  searchable = true,
  pageSize = 10,
  toolbar,
  className = ''
}) {
  const { t, hasTranslation, locale, formatNumber } = useTranslation();
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [sortDirection, setSortDirection] = useState('asc');
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const matches = rows.filter(row => !query || columns.some(column =>
      column.searchable !== false && String(getValue(row, column) ?? '').toLocaleLowerCase().includes(query)
    ));
    if (!sortKey) return matches;
    const column = columns.find(item => item.key === sortKey);
    if (!column) return matches;
    return [...matches].sort((a, b) => {
      const left = getValue(a, column);
      const right = getValue(b, column);
      const leftNumber = Number(left);
      const rightNumber = Number(right);
      const bothNumbers = left !== '' && right !== '' && Number.isFinite(leftNumber) && Number.isFinite(rightNumber);
      const comparison = bothNumbers
        ? leftNumber - rightNumber
        : String(left ?? '').localeCompare(String(right ?? ''), locale, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [columns, rows, search, sortDirection, sortKey, locale]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const translateTableMessage = message =>
    hasTranslation(`tableMessages.${message}`) ? t(`tableMessages.${message}`) : message;
  const translatedEmptyMessage = emptyMessage ? translateTableMessage(emptyMessage) : t('common.noRecords');
  const translatedSearchPlaceholder = searchPlaceholder ? translateTableMessage(searchPlaceholder) : t('common.searchRecords');
  const tableLabel = label => hasTranslation(`tableLabels.${label}`) ? t(`tableLabels.${label}`) : label;
  const statusLabel = value => hasTranslation(`statusValues.${value}`) ? t(`statusValues.${value}`) : value;

  const sortBy = column => {
    if (column.sortable === false || !column.key) return;
    if (sortKey === column.key) setSortDirection(current => current === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(column.key);
      setSortDirection('asc');
    }
    setPage(1);
  };

  return (
    <div className={`data-table ${className}`.trim()}>
      {(searchable || toolbar) && <div className="data-table-toolbar">
        {searchable && <input
          type="search"
          aria-label={translatedSearchPlaceholder}
          placeholder={translatedSearchPlaceholder}
          value={search}
          onChange={event => { setSearch(event.target.value); setPage(1); }}
        />}
        {toolbar}
      </div>}
      <div className="table-wrap">
        <table>
          <thead><tr>{columns.map(column => {
            const sorted = sortKey === column.key;
            return <th
              key={column.key || column.label}
              aria-sort={sorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
              className={column.sortable === false ? '' : 'sortable-header'}
            >
              {column.sortable === false
                ? tableLabel(column.label)
                : <button type="button" onClick={() => sortBy(column)}>
                  {tableLabel(column.label)}{sorted ? (sortDirection === 'asc' ? ' ↑' : ' ↓') : ''}
                </button>}
            </th>;
          })}</tr></thead>
          <tbody>{visibleRows.map((row, index) => <tr key={rowKey(row) || index}>
            {columns.map(column => {
              const value = getValue(row, column);
              return <td key={column.key || column.label}>
                {column.render
                  ? column.render(value, row)
                  : column.status && value
                    ? <span className={`status ${statusClass(value)}`}>{statusLabel(value)}</span>
                    : value ?? '-'}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
        {!visibleRows.length && <div className="empty">{translatedEmptyMessage}</div>}
      </div>
      <div className="pagination">
        <span>{formatNumber(filteredRows.length)} {t('common.records')}</span>
        <div>
          <button type="button" disabled={safePage <= 1} onClick={() => setPage(current => current - 1)}>{t('common.previous')}</button>
          <span>{t('common.page')} {formatNumber(safePage)} {t('common.of')} {formatNumber(pageCount)}</span>
          <button type="button" disabled={safePage >= pageCount} onClick={() => setPage(current => current + 1)}>{t('common.next')}</button>
        </div>
      </div>
    </div>
  );
}
