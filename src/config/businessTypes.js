export const BUSINESS_TYPES = [
  {
    id: 'clothing',
    label: 'Clothing & Fashion',
    description: 'Manage apparel, sizing, colors, and product variants.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: true,
      stockMovements: true, reports: true, variants: true, sizes: true, colors: true, material: true,
      brands: false, models: false, serialTracking: false, warranty: false, batchTracking: false,
      expirationDates: false, reorderLevels: true, materialSpecifications: false
    }
  },
  {
    id: 'electronics',
    label: 'Electronics',
    description: 'Track brands, models, serial numbers, and warranty details.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: true,
      stockMovements: true, reports: true, variants: false, sizes: false, colors: false, material: false,
      brands: true, models: true, serialTracking: true, warranty: true, batchTracking: false,
      expirationDates: false, reorderLevels: true, materialSpecifications: false
    }
  },
  {
    id: 'grocery',
    label: 'Grocery & Supermarket',
    description: 'Manage units, batches, expiration dates, and reorder levels.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: false,
      stockMovements: true, reports: true, variants: false, sizes: false, colors: false, material: false,
      brands: true, models: false, serialTracking: false, warranty: false, batchTracking: true,
      expirationDates: true, reorderLevels: true, materialSpecifications: false
    }
  },
  {
    id: 'construction',
    label: 'Construction Materials',
    description: 'Track material specifications, measurement units, and warehouses.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: true,
      stockMovements: true, reports: true, variants: false, sizes: false, colors: false, material: false,
      brands: false, models: false, serialTracking: false, warranty: false, batchTracking: false,
      expirationDates: false, reorderLevels: true, materialSpecifications: true
    }
  },
  {
    id: 'generalRetail',
    label: 'General Retail',
    description: 'A flexible setup for standard retail products and inventory.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: true,
      stockMovements: true, reports: true, variants: false, sizes: false, colors: false, material: false,
      brands: false, models: false, serialTracking: false, warranty: false, batchTracking: false,
      expirationDates: false, reorderLevels: true, materialSpecifications: false
    }
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Start with standard inventory features and customize them later.',
    features: {
      catalog: true, categories: true, units: true, suppliers: true, procurement: true, inventory: true, warehouses: true,
      stockMovements: true, reports: true, variants: false, sizes: false, colors: false, material: false,
      brands: false, models: false, serialTracking: false, warranty: false, batchTracking: false,
      expirationDates: false, reorderLevels: true, materialSpecifications: false
    }
  }
];

export const PRODUCT_ATTRIBUTE_FIELDS = [
  { key: 'size', label: 'Size', feature: 'sizes', type: 'text' },
  { key: 'color', label: 'Color', feature: 'colors', type: 'text' },
  { key: 'material', label: 'Material', feature: 'material', type: 'text' },
  { key: 'brand', label: 'Brand', feature: 'brands', type: 'text' },
  { key: 'model', label: 'Model', feature: 'models', type: 'text' },
  { key: 'warrantyMonths', label: 'Warranty (months)', feature: 'warranty', type: 'number' },
  { key: 'materialSpecifications', label: 'Material specifications', feature: 'materialSpecifications', type: 'textarea' }
];

export const MODULE_FEATURES = {
  product: 'catalog',
  'electronics-dashboard': 'catalog',
  'industry-dashboard': 'catalog',
  item: 'catalog',
  store: 'inventory',
  'stock-count': 'inventory',
  'report-stocks': 'inventory',
  supplier: 'suppliers',
  'purchase-order': 'procurement',
  'goods-receiving': 'procurement',
  'supplier-return': 'procurement',
  'report-stock-transactions': 'stockMovements',
  'report-sales-management': 'reports',
  warehouse: 'warehouses',
  'batch-tracking': 'batchTracking',
  'serial-tracking': 'serialTracking',
  'report-minimum-stock': 'reorderLevels',
  'report-expiry': 'expirationDates',
  'report-batches': 'batchTracking',
  'report-serial-tracking': 'serialTracking'
};

export function getBusinessType(typeId) {
  return BUSINESS_TYPES.find(type => type.id === typeId) ||
    BUSINESS_TYPES.find(type => type.id === 'generalRetail');
}

export function getUserBusinessProfile(user, company = {}) {
  const companyType = getBusinessType(company.businessType).id;
  const assignedType = BUSINESS_TYPES.some(type => type.id === user?.businessType)
    ? user.businessType
    : companyType;
  return {
    ...company,
    businessType: assignedType,
    featureOverrides: assignedType === companyType ? company.featureOverrides || {} : {}
  };
}

export function normalizeBusinessProfile(company) {
  const source = company && typeof company === 'object' && !Array.isArray(company) ? company : {};
  const validType = BUSINESS_TYPES.some(type => type.id === source.businessType);
  const businessType = validType ? source.businessType : 'generalRetail';
  const defaults = getBusinessType(businessType).features;
  const rawOverrides = source.featureOverrides && typeof source.featureOverrides === 'object' &&
    !Array.isArray(source.featureOverrides) ? source.featureOverrides : {};
  const featureOverrides = Object.fromEntries(
    Object.entries(rawOverrides).filter(([key, value]) => Object.prototype.hasOwnProperty.call(defaults, key) && typeof value === 'boolean')
  );
  return {
    ...source,
    businessType,
    featureOverrides,
    onboardingComplete: validType ? source.onboardingComplete !== false : true
  };
}

export function getBusinessFeatures(company = {}, typeId = company.businessType) {
  const defaults = getBusinessType(typeId).features;
  const overrides = company.featureOverrides && typeof company.featureOverrides === 'object' &&
    !Array.isArray(company.featureOverrides) ? company.featureOverrides : {};
  return {
    ...defaults,
    ...Object.fromEntries(Object.entries(overrides).filter(([key, value]) =>
      Object.prototype.hasOwnProperty.call(defaults, key) && typeof value === 'boolean'
    ))
  };
}

export function isBusinessModuleEnabled(company, moduleKey) {
  const feature = MODULE_FEATURES[moduleKey];
  const features = getBusinessFeatures(company);
  const inventoryModules = [
    'product', 'item', 'store', 'warehouse', 'stock-count', 'batch-tracking', 'serial-tracking',
    'report-stocks', 'report-stock-transactions', 'report-minimum-stock', 'report-expiry',
    'report-batches', 'report-serial-tracking', 'report-stock-counts'
  ];
  const procurementModules = ['purchase-order', 'goods-receiving', 'supplier-return', 'supplier'];
  if (inventoryModules.includes(moduleKey) && features.inventory === false) return false;
  if (procurementModules.includes(moduleKey) && features.procurement === false) return false;
  if (moduleKey?.startsWith('report-') && features.reports === false) return false;
  return !feature || features[feature] !== false;
}

export function getProductAttributeFields(company, typeId = company.businessType) {
  const features = getBusinessFeatures(company, typeId);
  return PRODUCT_ATTRIBUTE_FIELDS.filter(field => features[field.feature]);
}
