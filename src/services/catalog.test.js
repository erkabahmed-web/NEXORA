import assert from 'node:assert/strict';
import test from 'node:test';
import { getUserBusinessProfile } from '../config/businessTypes.js';
import { getCatalogRecords, getCatalogRecordsForBusiness, getCatalogSection } from './catalog.js';

test('combined catalog preserves product and item records and their identities', () => {
  const data = {
    products: [{ id: 'product-1', code: 'PROD-1', name: 'Sellable chair' }],
    items: [{ id: 'item-1', code: 'ITEM-1', name: 'Internal material' }]
  };

  assert.deepEqual(getCatalogRecords(data).map(({ id, catalogType }) => [id, catalogType]), [
    ['product-1', 'product'],
    ['item-1', 'item']
  ]);
  assert.deepEqual(getCatalogRecords(data, 'item').map(record => record.id), ['item-1']);
  assert.equal(getCatalogSection('product'), 'products');
  assert.equal(getCatalogSection('item'), 'items');
  assert.deepEqual(data.products, [{ id: 'product-1', code: 'PROD-1', name: 'Sellable chair' }]);
  assert.deepEqual(data.items, [{ id: 'item-1', code: 'ITEM-1', name: 'Internal material' }]);
});

test('business catalog excludes other profiles and supports matching legacy categories', () => {
  const data = {
    products: [
      { id: 'electronics-1', productProfile: 'electronics', category: 'General' },
      { id: 'clothing-1', productProfile: 'clothing', category: 'Electronics' },
      { id: 'legacy-electronics', category: 'Electronics' },
      { id: 'unassigned', category: 'General' }
    ],
    items: [{ id: 'electronics-item', productProfile: 'electronics' }]
  };

  assert.deepEqual(
    getCatalogRecordsForBusiness(data, 'electronics', ['Electronics']).map(record => record.id),
    ['electronics-1', 'legacy-electronics', 'electronics-item']
  );
  assert.deepEqual(
    getCatalogRecordsForBusiness(data, 'generalRetail', ['General Retail']).map(record => record.id),
    ['unassigned']
  );
});

test('assigned clothing and electronics users receive separate catalogs', () => {
  const data = {
    company: { businessType: 'generalRetail' },
    products: [
      { id: 'jacket', name: 'Jacket', productProfile: 'clothing' },
      { id: 'phone', name: 'Phone', productProfile: 'electronics' }
    ]
  };
  const catalogFor = businessType => getCatalogRecordsForBusiness(
    data,
    getUserBusinessProfile({ businessType }, data.company).businessType
  ).map(record => record.id);

  assert.deepEqual(catalogFor('clothing'), ['jacket']);
  assert.deepEqual(catalogFor('electronics'), ['phone']);
});
