import test from 'node:test';
import assert from 'node:assert/strict';
import { getPostedSalesTrend } from './dashboard.js';

test('sales trend groups only posted sales within the last six months', () => {
  const trend = getPostedSalesTrend({
    sales: [
      { status: 'Posted', date: '2025-06-03', grandTotal: 125 },
      { status: 'Reversed', date: '2025-06-11', grandTotal: 500 },
      { status: 'Draft', date: '2025-06-12', grandTotal: 300 },
      { status: 'Posted', date: '2025-06-15' },
      { status: 'Posted', date: '2024-12-20', grandTotal: 900 }
    ],
    creditSales: [
      { status: 'Posted', salesDate: '2025-06-19', totalAmount: 75 },
      { status: 'Posted', date: '2025-05-04', grandTotal: 50 }
    ]
  }, new Date(2025, 5, 20), 'en-ET');

  assert.deepEqual(trend.map(({ key, total }) => [key, total]), [
    ['2025-01', 0],
    ['2025-02', 0],
    ['2025-03', 0],
    ['2025-04', 0],
    ['2025-05', 50],
    ['2025-06', 200]
  ]);
});

test('sales trend has no chart data when there are no posted sales in range', () => {
  const trend = getPostedSalesTrend({
    sales: [{ status: 'Draft', date: '2025-06-03', grandTotal: 125 }]
  }, new Date(2025, 5, 20));

  assert.deepEqual(trend, []);
});
