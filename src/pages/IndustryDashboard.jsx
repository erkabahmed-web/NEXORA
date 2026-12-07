import React, { useState } from 'react';
import { getData, getSession, getTotalStockBalance } from '../services/storage';
import { getBatchRecords, getReorderRecommendations } from '../services/inventory.js';
import { getCatalogRecordsForBusiness } from '../services/catalog';
import { getBusinessFeatures, getBusinessType, getUserBusinessProfile } from '../config/businessTypes';
import { hasPermission } from '../services/permissions';
import DataTable from '../components/DataTable';
import { useTranslation } from '../i18n';

export default function IndustryDashboard() {
  const [refresh, setRefresh] = useState(0);
  const { t, formatNumber } = useTranslation();
  const data = getData();
  const session = getSession();
  const businessProfile = getUserBusinessProfile(session, data.company);
  const businessType = getBusinessType(businessProfile.businessType);
  const features = getBusinessFeatures(businessProfile, businessType.id);
  const products = getCatalogRecordsForBusiness(data, businessType.id, [
    businessType.label,
    t(`businessTypes.${businessType.id}`)
  ]).filter(record =>
    !['Archived', 'Inactive'].includes(record.state) &&
    !['Archived', 'Inactive'].includes(record.status)
  );
  const productIds = new Set(products.map(product => product.id || product.code));
  const canViewInventory = features.inventory && hasPermission(session, 'inventory', 'view', data);
  const stockProducts = products.map(product => ({
    ...product,
    availableQuantity: canViewInventory ? getTotalStockBalance(product.id || product.code, data) : null,
    baseUnit: product.baseUnit || product.uom || product.unit || ''
  }));
  const stockUnits = canViewInventory
    ? stockProducts.reduce((total, product) => total + Number(product.availableQuantity || 0), 0)
    : null;
  const reorderCount = canViewInventory && features.reorderLevels
    ? getReorderRecommendations(data).filter(recommendation => productIds.has(recommendation.itemId)).length
    : null;
  const trackingLabel = features.serialTracking
    ? t('features.serialTracking')
    : features.batchTracking ? t('features.batchTracking')
      : features.variants ? t('features.variants') : '';
  const trackingCount = features.serialTracking
    ? (data.serialNumbers || []).filter(serial => productIds.has(serial.itemId) && serial.status === 'In Stock').length
    : features.batchTracking
      ? getBatchRecords(data).filter(batch => productIds.has(batch.itemId)).length
      : features.variants
        ? products.filter(product => product.variantGroupId || product.variantLabel).length
        : null;
  const attributes = features;
  const profileFields = [
    ...(attributes.sizes ? [{ key: 'size', label: t('features.sizes') }] : []),
    ...(attributes.colors ? [{ key: 'color', label: t('features.colors') }] : []),
    ...(attributes.material ? [{ key: 'material', label: t('features.material') }] : []),
    ...(attributes.brands ? [{ key: 'brand', label: t('dashboard.brand') }] : []),
    ...(attributes.models ? [{ key: 'model', label: t('dashboard.model') }] : []),
    ...(attributes.warranty ? [{ key: 'warrantyMonths', label: 'Warranty (months)' }] : []),
    ...(attributes.materialSpecifications ? [{ key: 'materialSpecifications', label: t('features.materialSpecifications') }] : [])
  ];
  const columns = [
    { key: 'code', label: t('common.code') },
    { key: 'sku', label: 'SKU' },
    { key: 'name', label: t('dashboard.productItem') },
    { key: 'category', label: t('tableLabels.Category') },
    ...profileFields,
    ...(canViewInventory ? [{
      key: 'availableQuantity',
      label: t('dashboard.available'),
      value: row => `${formatNumber(row.availableQuantity)} ${row.baseUnit}`
    }] : [])
  ];

  return <div className="dashboard" data-refresh={refresh}>
    <div className="page-heading">
      <div><p>{t(`businessTypes.${businessType.id}`)}</p><h1>{t('dashboard.industryDashboardFor', { type: t(`businessTypes.${businessType.id}`) })}</h1></div>
      <button className="icon-button refresh-button" onClick={() => setRefresh(value => value + 1)}>{t('common.refresh')}</button>
    </div>
    <div className="metric-grid">
      <div className="metric-card lime"><span>{t('dashboard.industryRecords')}</span><strong>{formatNumber(products.length)}</strong><small>{t('dashboard.industryRecordsDetail', { type: t(`businessTypes.${businessType.id}`) })}</small></div>
      {canViewInventory && <>
        <div className="metric-card blue"><span>{t('dashboard.industryStockUnits')}</span><strong>{formatNumber(stockUnits)}</strong><small>{t('dashboard.industryStockDetail')}</small></div>
        {features.reorderLevels && <div className="metric-card red"><span>{t('dashboard.lowStockAlerts')}</span><strong>{formatNumber(reorderCount)}</strong><small>{t('dashboard.industryReorderDetail')}</small></div>}
        {trackingLabel && <div className="metric-card yellow"><span>{trackingLabel}</span><strong>{formatNumber(trackingCount)}</strong><small>{t('dashboard.industryTrackingDetail')}</small></div>}
      </>}
    </div>
    <section className="panel">
      <div className="panel-head"><h2>{t('dashboard.industryInventory', { type: t(`businessTypes.${businessType.id}`) })}</h2></div>
      {products.length
        ? <DataTable columns={columns} rows={stockProducts} pageSize={10} emptyMessage={t('dashboard.industryNoProducts', { type: t(`businessTypes.${businessType.id}`) })} />
        : <div className="empty">{t('dashboard.industryNoProducts', { type: t(`businessTypes.${businessType.id}`) })}</div>}
    </section>
  </div>;
}
