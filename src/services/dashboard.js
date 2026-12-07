function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getPostedSalesTrend(data, referenceDate = new Date(), locale = 'en-ET') {
  const months = Array.from({ length: 6 }, (_, index) =>
    new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 5 + index, 1)
  );
  const totals = new Map(months.map(month => [monthKey(month), 0]));
  let hasSales = false;

  [...(data.sales || []), ...(data.creditSales || [])].forEach(row => {
    if (!row || typeof row !== 'object') return;
    if (row.status === 'Reversed' || (row.status !== 'Posted' && !row.postedAt)) return;
    const key = String(row.date || row.salesDate || '').slice(0, 7);
    if (!totals.has(key)) return;
    const rawAmount = row.grandTotal ?? row.totalAmount;
    if (rawAmount === undefined || rawAmount === null || rawAmount === '') return;
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount < 0) return;
    totals.set(key, totals.get(key) + amount);
    hasSales = true;
  });

  if (!hasSales) return [];

  const formatter = new Intl.DateTimeFormat(locale, { month: 'short' });
  return months.map(month => ({
    key: monthKey(month),
    label: formatter.format(month),
    total: totals.get(monthKey(month))
  }));
}
