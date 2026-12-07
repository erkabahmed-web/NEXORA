export function getCatalogRecords(data = {}, type = 'all') {
  const products = (Array.isArray(data.products) ? data.products : [])
    .map(record => ({ ...record, catalogType: 'product' }));
  const items = (Array.isArray(data.items) ? data.items : [])
    .map(record => ({ ...record, catalogType: 'item' }));
  const records = [...products, ...items];
  return type === 'all' ? records : records.filter(record => record.catalogType === type);
}

export function getCatalogRecordsForBusiness(data = {}, businessType, categoryLabels = []) {
  const profile = String(businessType || '').trim().toLocaleLowerCase();
  if (!profile) return [];
  const legacyCategories = profile === 'generalretail' ? ['General'] : [];
  const categoryNames = new Set([profile, ...categoryLabels, ...legacyCategories]
    .map(value => String(value || '').trim().toLocaleLowerCase())
    .filter(Boolean));
  return getCatalogRecords(data).filter(record => {
    const recordProfile = String(record.productProfile || '').trim().toLocaleLowerCase();
    if (recordProfile) return recordProfile === profile;
    return categoryNames.has(String(record.category || '').trim().toLocaleLowerCase());
  });
}

export function getCatalogSection(type) {
  if (type === 'item') return 'items';
  if (type === 'product') return 'products';
  throw new RangeError(`Unsupported catalog record type: ${type}`);
}
