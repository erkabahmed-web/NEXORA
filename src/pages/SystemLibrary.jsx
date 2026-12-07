import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getData, getSession, getTotalStockBalance, generateReferenceNumber, generateTransactionId, logActivity, saveData, updateData, saveInventoryTransaction } from '../services/storage';
import { normalizeDuplicateKey } from '../services/identifiers.js';
import { createPasswordCredential } from '../services/auth';
import { BUSINESS_TYPES, getBusinessFeatures, getProductAttributeFields, getUserBusinessProfile } from '../config/businessTypes';
import { getPermissionModules, getUserRoles, hasPermission, isEmployeeOnlySession, USER_ROLES } from '../services/permissions';
import { getCatalogRecordsForBusiness, getCatalogSection } from '../services/catalog';
import DataTable from '../components/DataTable';
import { useTranslation } from '../i18n';

const libraryKeys = ['item', 'product', 'service', 'employee', 'customer', 'supplier'];
const employeeAccountRoles = USER_ROLES.filter(role =>
  !['Business Owner', 'System Administrator', 'Administrator'].includes(role)
);

const moduleDefinitions = {
  item: { title: 'Item', section: 'items', party: false, prefix: 'ITEM', defaults: { code: '', sku: '', barcode: '', localCode: '', internationalCode: '', name: '', description: '', category: 'General', subcategory: '', brand: '', uom: 'Piece', baseUnit: 'Piece', purchaseUnit: 'Piece', purchaseUnitFactor: '1', salesUnit: 'Piece', salesUnitFactor: '1', unitConversions: {}, minimumStock: '0', maximumStock: '', reorderLevel: '0', trackingMethod: 'none', stockRotationMethod: 'FIFO', isSellable: false, tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', registrationDate: new Date().toISOString().slice(0, 10) } },
  product: { title: 'Product', section: 'products', party: false, prefix: 'PROD', defaults: { code: '', sku: '', barcode: '', localCode: '', internationalCode: '', name: '', description: '', category: 'General', subcategory: '', brand: '', image: '', uom: 'Piece', baseUnit: 'Piece', purchaseUnit: 'Piece', purchaseUnitFactor: '1', salesUnit: 'Piece', salesUnitFactor: '1', unitConversions: {}, minimumStock: '0', maximumStock: '', reorderLevel: '0', trackingMethod: 'none', stockRotationMethod: 'FIFO', isSellable: true, tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', registrationDate: new Date().toISOString().slice(0, 10) } },
  service: { title: 'Service', section: 'services', party: false, prefix: 'SERV', defaults: { code: '', localCode: '', internationalCode: '', name: '', uom: 'Service', category: 'General', tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', description: '' } },
  employee: { title: 'Employee', section: 'employees', party: true, prefix: 'EMP', defaults: { code: '', title: 'Mr.', firstName: '', middleName: '', lastName: '', fullName: '', username: '', dateOfBirth: '', nationality: 'Ethiopian', maritalStatus: 'Single', identificationType: 'Ethiopian National ID (Fayda)', identificationNumber: '', state: 'Active', email: '', mobilePhone: '', department: '', position: '' } },
  customer: { title: 'Customer', section: 'customers', party: true, prefix: 'CUS', defaults: { code: '', partyType: 'Personal', title: 'Mr.', firstName: '', middleName: '', lastName: '', organizationName: '', tradeName: '', organizationType: 'Private Limited Company (PLC)', category: 'Regular Customer', name: '', mobilePhone: '', email: '', country: 'Ethiopia', city: '', tinNumber: '', state: 'Active' } },
  supplier: { title: 'Supplier', section: 'suppliers', party: true, prefix: 'SUP', defaults: { code: '', partyType: 'Personal', title: 'Mr.', firstName: '', middleName: '', lastName: '', organizationName: '', tradeName: '', organizationType: 'Private Limited Company (PLC)', category: 'Local Supplier', name: '', mobilePhone: '', email: '', country: 'Ethiopia', city: '', tinNumber: '', state: 'Active' } }
};

const defaultCategories = {
  item: ['General', 'Raw Material', 'Finished Goods', 'Consumables'],
  product: ['General', 'Manufactured', 'Resale', 'Packaged'],
  service: ['General', 'Professional', 'Maintenance', 'Subscription'],
  employee: ['Full-Time Employee', 'Part-Time Employee', 'Contract', 'Temporary', 'Permanent'],
  customer: ['Individual Customer', 'Corporate Customer', 'Wholesale Customer', 'Retail Customer', 'VIP Customer', 'Regular Customer'],
  supplier: ['Local Supplier', 'International Supplier', 'Manufacturer', 'Distributor', 'Wholesaler', 'Service Supplier']
};

const categoryTranslationKeys = {
  General: 'general',
  'Raw Material': 'rawMaterial',
  'Finished Goods': 'finishedGoods',
  Consumables: 'consumables',
  Manufactured: 'manufactured',
  Resale: 'resale',
  Packaged: 'packaged',
  Professional: 'professional',
  Maintenance: 'maintenance',
  Subscription: 'subscription',
  'Full-Time Employee': 'fullTimeEmployee',
  'Part-Time Employee': 'partTimeEmployee',
  Contract: 'contract',
  Temporary: 'temporary',
  Permanent: 'permanent',
  'Individual Customer': 'individualCustomer',
  'Corporate Customer': 'corporateCustomer',
  'Wholesale Customer': 'wholesaleCustomer',
  'Retail Customer': 'retailCustomer',
  'VIP Customer': 'vipCustomer',
  'Regular Customer': 'regularCustomer',
  'Local Supplier': 'localSupplier',
  'International Supplier': 'internationalSupplier',
  Manufacturer: 'manufacturer',
  Distributor: 'distributor',
  Wholesaler: 'wholesaler',
  'Service Supplier': 'serviceSupplier'
};

const inventoryCategorySeeds = [
  { id: 'ITEM-CAT-1', code: 'ITEM-1', name: 'General' },
  { id: 'ITEM-CAT-2', code: 'ITEM-2', name: 'Raw Material' },
  { id: 'ITEM-CAT-3', code: 'ITEM-3', name: 'Finished Goods' },
  { id: 'ITEM-CAT-4', code: 'ITEM-4', name: 'Consumables' },
  { id: 'PROD-CAT-1', code: 'PROD-1', name: 'Manufactured' },
  { id: 'PROD-CAT-2', code: 'PROD-2', name: 'Resale' },
  { id: 'PROD-CAT-3', code: 'PROD-3', name: 'Packaged' }
];

function getCategoryLabel(category, moduleKey, t) {
  const defaultNames = defaultCategories[moduleKey] || [];
  const defaultIndex = defaultNames.indexOf(category.name);
  const isLegacySeed = defaultIndex >= 0 && category.id === `${moduleKey}-CAT-${defaultIndex + 1}`;
  const inventorySeed = inventoryCategorySeeds.find(seed =>
    seed.id === category.id && seed.code === category.code && seed.name === category.name
  );
  const defaultName = isLegacySeed ? defaultNames[defaultIndex] : inventorySeed?.name;
  const key = categoryTranslationKeys[defaultName];
  return key ? t(`categoryNames.${key}`) : category.name;
}

const tabs = ['New / Maintain', 'Document', 'Property', 'ID Setting', 'Workflow', 'Category', 'Field Format'];
const libraryTabKeys = {
  'New / Maintain': 'newMaintain',
  Document: 'document',
  Property: 'property',
  'ID Setting': 'idSetting',
  Workflow: 'workflow',
  Category: 'category',
  'Field Format': 'fieldFormat',
  Units: 'units'
};
const moduleManagementKeys = {
  item: 'itemManagement',
  product: 'productManagement',
  service: 'serviceManagement',
  employee: 'employeeManagement',
  customer: 'customerManagement',
  supplier: 'supplierManagement'
};

function makeId(prefix, setting) {
  const start = Number(setting?.startingNumber || 1);
  const digits = Number(setting?.digits || 5);
  const separator = setting?.separator ?? '-';
  return `${prefix}${separator}${String(start).padStart(digits, '0')}`;
}

function getOpeningBalanceRows(moduleKey) {
  const data = getData();
  const businessProfile = getUserBusinessProfile(getSession(), data.company);
  const catalog = moduleKey === 'item' || moduleKey === 'product'
    ? getCatalogRecordsForBusiness(data, businessProfile.businessType, [
      BUSINESS_TYPES.find(type => type.id === businessProfile.businessType)?.label
    ])
    : [];
  const itemRefs = new Set(catalog.flatMap(row => [row.id, row.code, row.name]).filter(Boolean));
  return (data.openingBalances || []).filter(row => itemRefs.has(row.itemId) || itemRefs.has(row.item));
}

export default function SystemLibrary({ moduleKey }) {
  if (!libraryKeys.includes(moduleKey)) return null;
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const requestedTab = searchParams.get('tab');
  const requestedRecordType = searchParams.get('recordType');
  const previousModuleKey = useRef(moduleKey);
  const definition = moduleDefinitions[moduleKey];
  const moduleManagementTitle = t(`systemLibrary.${moduleManagementKeys[moduleKey]}`);
  const data = getData();
  const activeSession = getSession();
  const businessProfile = getUserBusinessProfile(activeSession, data.company);
  const activeBusinessProfile = businessProfile.businessType;
  const businessFeatures = getBusinessFeatures(businessProfile);
  const library = data.systemLibrary || {};
  const moduleData = library[moduleKey] || {};
  const [mainTab, setMainTab] = useState(moduleKey === 'product' ? 'Document' : 'New / Maintain');
  const [subTab, setSubTab] = useState('General');
  const [recordTypeFilter, setRecordTypeFilter] = useState(requestedRecordType === 'item' ? 'item' : 'all');
  const [catalogRecordType, setCatalogRecordType] = useState(requestedRecordType === 'item' ? 'item' : 'product');
  const [selectedProductProfile, setSelectedProductProfile] = useState(activeBusinessProfile);
  const [partyType, setPartyType] = useState('Personal');
  const [editing, setEditing] = useState(null);
  const [detailsRecord, setDetailsRecord] = useState(null);
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('name');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortKey, setSortKey] = useState('code');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('General');
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const [balanceRows, setBalanceRows] = useState(() => getOpeningBalanceRows(moduleKey));
  const [attachments, setAttachments] = useState(moduleData.attachments || []);
  const [sharedCategories, setSharedCategories] = useState(data.categories || []);
  const [units, setUnits] = useState(data.units || []);
  const [employeeRole, setEmployeeRole] = useState('Employee');
  const [employeeBusinessType, setEmployeeBusinessType] = useState(activeBusinessProfile);
  const [employeeAssignedModules, setEmployeeAssignedModules] = useState(['dashboard']);
  const linkedEmployeeAccount = moduleKey === 'employee' && editing?.username
    ? (data.users || []).find(user =>
      String(user.username || '').trim().toLowerCase() === String(editing.username).trim().toLowerCase()
    )
    : null;
  const needsEmployeeAccountCredentials = moduleKey === 'employee' && !linkedEmployeeAccount;
  useEffect(() => {
    if (moduleKey !== 'employee') return;
    if (linkedEmployeeAccount) {
      setEmployeeRole(getUserRoles(linkedEmployeeAccount)[0] || 'Employee');
      setEmployeeBusinessType(BUSINESS_TYPES.some(type => type.id === linkedEmployeeAccount.businessType)
        ? linkedEmployeeAccount.businessType
        : activeBusinessProfile);
      setEmployeeAssignedModules(Array.isArray(linkedEmployeeAccount.assignedModules)
        ? linkedEmployeeAccount.assignedModules
        : ['dashboard']);
    } else if (!editing?.id) {
      setEmployeeRole('Employee');
      setEmployeeBusinessType(activeBusinessProfile);
      setEmployeeAssignedModules(['dashboard']);
    }
  }, [moduleKey, editing?.id, editing?.username, activeBusinessProfile]);
  const productProfileFeatures = selectedProductProfile
    ? getBusinessFeatures(businessProfile, selectedProductProfile)
    : {};
  const productAttributeFields = selectedProductProfile
    ? getProductAttributeFields(businessProfile, selectedProductProfile)
    : [];
  const activeProductAttributeFields = getProductAttributeFields(businessProfile, activeBusinessProfile);
  const hasVariantProfiles = businessFeatures.variants;
  const getProductProfileId = record => BUSINESS_TYPES.some(type => type.id === record?.productProfile)
    ? record.productProfile
    : '';
  const getProductProfileForEdit = record => getProductProfileId(record) ||
    activeBusinessProfile;
  const getProductProfileLabel = record => {
    const profileId = getProductProfileId(record);
    return profileId ? t(`businessTypes.${profileId}`) : t('catalog.unassigned');
  };
  const fileInput = useRef(null);
  const handleProductImage = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMessage('Choose an image file.'); return; }
    if (file.size > 2 * 1024 * 1024) { setMessage('Product image must be 2 MB or smaller.'); return; }
    const reader = new FileReader();
    reader.onerror = () => setMessage('Could not read the product image. Please try another file.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') { setMessage('Could not read the product image. Please try another file.'); return; }
      setEditing(current => ({ ...current, image: reader.result }));
      setMessage('');
    };
    reader.readAsDataURL(file);
  };
  const property = moduleData.property || { allowDuplicateName: false, categoryDepth: 3, defaultState: 'Active', defaultTax: 'VAT 15%', maintainCase: 'Original', defaultDocument: 'Standard', defaultUOM: 'Piece', requiredFields: 'Name, Category, State' };
  const idSetting = moduleData.idSetting || { prefix: definition.prefix, startingNumber: 1, digits: 5, separator: '-', mode: 'Automatic' };
  const itemIdSetting = library.item?.idSetting || { prefix: 'ITEM', startingNumber: 1, digits: 5, separator: '-', mode: 'Automatic' };
  const getIdSetting = type => type === 'item' ? itemIdSetting : idSetting;
  const legacyCategories = moduleData.categories || defaultCategories[moduleKey].map((name, index) => ({ id: `${moduleKey}-CAT-${index + 1}`, code: `CAT-${index + 1}`, name, parent: '', description: '', state: 'Active', createdDate: new Date().toISOString().slice(0, 10) }));
  const categories = moduleKey === 'item' || moduleKey === 'product' ? sharedCategories : legacyCategories;
  const unitNames = [...new Set([
    ...(units || []).filter(unit => unit.state !== 'Inactive').map(unit => unit.name),
    editing?.purchaseUnit,
    editing?.salesUnit,
    editing?.baseUnit,
    editing?.uom
  ].filter(Boolean))];
  const moduleTabs = moduleKey === 'item' || moduleKey === 'product' ? [...tabs, 'Units'] : tabs;
  const workflow = moduleData.workflow || { user: data.users?.[0]?.username || '', role: data.users?.[0]?.role || '', view: true, create: true, edit: true, delete: true, approve: true, export: true, print: true };
  const canCreate = hasPermission(activeSession, moduleKey, 'create', data) && workflow.create;
  const canEdit = hasPermission(activeSession, moduleKey, 'edit', data) && workflow.edit;
  const canDelete = hasPermission(activeSession, moduleKey, 'delete', data) && workflow.delete;
  const canExport = hasPermission(activeSession, moduleKey, 'export', data) && workflow.export;
  const canPrint = hasPermission(activeSession, moduleKey, 'export', data) && workflow.print;
  const canManageConfiguration = hasPermission(activeSession, 'settings', 'manageSettings', data);
  const configurationTabs = ['Property', 'ID Setting', 'Workflow', 'Field Format'];
  const configurationKeys = ['property', 'idSetting', 'workflow', 'fieldFormats'];
  const visibleModuleTabs = moduleTabs.filter(tab =>
    configurationTabs.includes(tab) ? canManageConfiguration
      : !['Category', 'Units'].includes(tab) || canCreate || canEdit || canDelete
  );
  const fieldFormats = moduleData.fieldFormats || { code: { visible: true, width: 110, align: 'left', search: true, format: 'Text' }, name: { visible: true, width: 180, align: 'left', search: true, format: 'Text' }, category: { visible: true, width: 130, align: 'left', search: true, format: 'Text' }, state: { visible: true, width: 90, align: 'center', search: true, format: 'Text' } };

  const persistModule = (patch, action = 'edit') => {
    const current = getData();
    const configurationChange = Object.keys(patch).some(key => configurationKeys.includes(key));
    if (configurationChange
      ? !hasPermission(getSession(), 'settings', 'manageSettings', current)
      : !hasPermission(getSession(), moduleKey, action, current)) {
      setMessage('You do not have permission to change this configuration.');
      return false;
    }
    const systemLibrary = current.systemLibrary || {};
    const existing = systemLibrary[moduleKey] || {};
    current.systemLibrary = { ...systemLibrary, [moduleKey]: { ...existing, ...patch } };
    saveData(current);
    return true;
  };

  const persistInventoryCategories = (next, action = 'edit') => {
    const current = getData();
    if (!hasPermission(getSession(), moduleKey, action, current)) {
      setMessage('You do not have permission to manage categories.');
      return;
    }
    const renamed = new Map((current.categories || []).flatMap(category => {
      const replacement = next.find(row => row.id === category.id);
      return replacement && replacement.name !== category.name ? [[category.name, replacement.name]] : [];
    }));
    current.categories = next.map(category => ({
      ...category,
      parent: renamed.get(category.parent) || category.parent
    }));
    ['items', 'products'].forEach(section => {
      current[section] = (current[section] || []).map(item => {
        const category = renamed.get(item.category);
        const subcategory = renamed.get(item.subcategory);
        return {
          ...item,
          ...(category ? { category, categoryId: current.categories.find(row => row.name === category)?.id } : {}),
          ...(subcategory ? { subcategory } : {})
        };
      });
    });
    saveData(current);
    setSharedCategories(current.categories);
  };

  const persistUnits = (next, action = 'edit') => {
    const current = getData();
    if (!hasPermission(getSession(), moduleKey, action, current)) {
      setMessage('You do not have permission to manage units.');
      return;
    }
    current.units = next;
    saveData(current);
    setUnits(next);
  };

  useEffect(() => {
    const moduleChanged = previousModuleKey.current !== moduleKey;
    previousModuleKey.current = moduleKey;
    if (moduleChanged) {
      setEditing(null);
      setSubTab('General');
      setSelectedCategory('General');
      setSelectedSubcategory('');
      setBalanceRows(getOpeningBalanceRows(moduleKey));
      setAttachments(moduleData.attachments || []);
      setSharedCategories(getData().categories || []);
      setUnits(getData().units || []);
    }
    if (requestedTab && visibleModuleTabs.includes(requestedTab)) setMainTab(requestedTab);
    else if (moduleChanged || !requestedTab) setMainTab(moduleKey === 'product' ? 'Document' : 'New / Maintain');
  }, [moduleKey, requestedTab]);

  useEffect(() => {
    const type = requestedRecordType === 'item' || requestedRecordType === 'product' ? requestedRecordType : 'all';
    setRecordTypeFilter(type);
    if (type !== 'all') setCatalogRecordType(type);
  }, [requestedRecordType]);

  const businessCatalog = getCatalogRecordsForBusiness(data, activeBusinessProfile, [
    BUSINESS_TYPES.find(type => type.id === activeBusinessProfile)?.label,
    t(`businessTypes.${activeBusinessProfile}`)
  ]);
  const records = moduleKey === 'product'
    ? businessCatalog
    : moduleKey === 'item'
      ? businessCatalog.filter(record => record.catalogType === 'item')
    : getData()[definition.section] || [];
  const nextAvailableCode = (recordType = 'product') => {
    const setting = getIdSetting(recordType);
    const currentRecords = moduleKey === 'product'
      ? [...(getData().products || []), ...(getData().items || [])]
      : getData()[definition.section] || [];
    let number = Number(setting.startingNumber || 1);
    let candidate = makeId(setting.prefix, { ...setting, startingNumber: number });
    while (currentRecords.some(row => normalizeDuplicateKey(row.code) === normalizeDuplicateKey(candidate))) {
      number += 1;
      candidate = makeId(setting.prefix, { ...setting, startingNumber: number });
    }
    return candidate;
  };
  const newRecord = (requestedType) => {
    setSelectedCategory(definition.defaults.category || 'General');
    setSelectedSubcategory('');
    const defaults = { ...definition.defaults };
    const recordType = moduleKey === 'product'
      ? requestedType === 'item' || requestedType === 'product'
        ? requestedType
        : recordTypeFilter === 'item' ? 'item' : 'product'
      : moduleKey;
    if (moduleKey === 'product') {
      setCatalogRecordType(recordType);
      setSelectedProductProfile(activeBusinessProfile);
      defaults.productProfile = activeBusinessProfile;
      defaults.isSellable = recordType === 'product';
    }
    if (moduleKey === 'item' || moduleKey === 'product') {
      if (businessFeatures.batchTracking && businessFeatures.expirationDates) defaults.trackingMethod = 'batch-expiry';
      else if (businessFeatures.batchTracking) defaults.trackingMethod = 'batch';
      else if (businessFeatures.serialTracking) defaults.trackingMethod = 'serial';
    }
    const recordIdSetting = moduleKey === 'product' ? getIdSetting(recordType) : idSetting;
    if (recordIdSetting.mode === 'Manual') {
      setEditing({ ...defaults, code: '' });
    } else {
      setEditing({ ...defaults, code: nextAvailableCode(recordType) });
    }
  };
  useEffect(() => {
    if (mainTab === 'New / Maintain' && subTab === 'General' && !editing) newRecord();
  }, [mainTab, subTab, moduleKey]);

  const normalizedRecord = (record) => {
    const next = { ...record };
    if (moduleKey === 'employee') next.fullName = [next.title, next.firstName, next.middleName, next.lastName].filter(Boolean).join(' ').replace(/^(\S+)\s/, '$1 ');
    if (moduleKey === 'customer' || moduleKey === 'supplier') {
      next.name = next.partyType === 'Organizational' ? next.organizationName : [next.firstName, next.middleName, next.lastName].filter(Boolean).join(' ');
      next.phone = next.mobilePhone || next.phone || '';
      next.customerType = next.supplierType = next.partyType;
    }
    if (next.name && property.maintainCase === 'Uppercase') next.name = next.name.toUpperCase();
    if (next.name && property.maintainCase === 'Lowercase') next.name = next.name.toLowerCase();
    return next;
  };

  const saveRecord = async (event) => {
    event.preventDefault();
    const permissionAction = editing?.id ? 'edit' : 'create';
    if (!hasPermission(getSession(), moduleKey, permissionAction, getData())) {
      setMessage(`You do not have permission to ${permissionAction} records.`);
      return;
    }
    if (!workflow.create && !editing?.id) { setMessage('You do not have permission to create records.'); return; }
    if (!workflow.edit && editing?.id) { setMessage('You do not have permission to edit records.'); return; }
    if (editing?.id && !workflow.edit) { setMessage('You do not have permission to edit records.'); return; }
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const initialPassword = String(form.initialPassword || '');
    const confirmPassword = String(form.confirmPassword || '');
    const employeeRoleValue = String(form.accountRole || employeeRole || 'Employee');
    const employeeBusinessTypeValue = String(form.businessType || editing?.businessType || employeeBusinessType);
    const assignedModules = employeeAssignedModules;
    let existingAccount = null;
    let accountCredential = null;
    const recordType = moduleKey === 'product'
      ? (form.catalogType || editing?.catalogType || catalogRecordType)
      : moduleKey;
    const requestedProductProfile = form.productProfile || editing?.productProfile || activeBusinessProfile;
    if (moduleKey === 'product' && requestedProductProfile !== activeBusinessProfile) {
      setMessage(t('catalog.productTypeRequired'));
      return;
    }
    if (moduleKey === 'employee') {
      const username = String(form.username || '').trim();
      const normalizedUsername = username.toLowerCase();
      const previousUsername = String(editing?.username || '').trim().toLowerCase();
      if (!username) {
        setMessage(t('employeeAccounts.usernameRequired'));
        return;
      }
      existingAccount = (data.users || []).find(user =>
        String(user.username || '').trim().toLowerCase() === normalizedUsername
      );
      if (existingAccount && normalizedUsername !== previousUsername) {
        setMessage(t('employeeAccounts.usernameTaken'));
        return;
      }
      const duplicateEmployee = (data.employees || []).some(employee =>
        employee.id !== editing?.id &&
        String(employee.username || '').trim().toLowerCase() === normalizedUsername
      );
      if (duplicateEmployee) {
        setMessage(t('employeeAccounts.duplicateEmployeeUsername'));
        return;
      }
      if (!employeeAccountRoles.includes(employeeRoleValue)) {
        setMessage(t('employeeAccounts.invalidRole'));
        return;
      }
      if (!BUSINESS_TYPES.some(type => type.id === employeeBusinessTypeValue)) {
        setMessage(t('employeeAccounts.businessProfileRequired'));
        return;
      }
      if (!assignedModules.length) {
        setMessage('Assign at least one module to the employee.');
        return;
      }
      if (!existingAccount && initialPassword.length < 8) {
        setMessage(t('employeeAccounts.passwordLength'));
        return;
      }
      if (!existingAccount && initialPassword !== confirmPassword) {
        setMessage(t('employeeAccounts.passwordMismatch'));
        return;
      }
      form.username = username;
      delete form.accountRole;
      delete form.initialPassword;
      delete form.confirmPassword;
      if (!existingAccount) {
        try {
          accountCredential = await createPasswordCredential(initialPassword);
        } catch (credentialError) {
          console.error('NEXORA could not create the employee account credential.', credentialError);
          setMessage(t('employeeAccounts.accountCreateFailed'));
          return;
        }
      }
    }
    const productProfile = activeBusinessProfile;
    delete form.catalogType;
    let record = normalizedRecord({ ...editing, ...form, partyType });
    delete record.catalogType;
    if (moduleKey === 'employee') {
      record.status = record.state;
      record.businessType = employeeBusinessTypeValue;
      record.accountRole = employeeRoleValue;
      record.assignedModules = assignedModules;
      delete record.initialPassword;
      delete record.confirmPassword;
    }
    if (moduleKey === 'product') record.productProfile = productProfile;
    const recordIdSetting = moduleKey === 'product' ? getIdSetting(recordType) : idSetting;
    record.code = String(record.code || '').trim();
    if (!record.code && recordIdSetting.mode === 'Manual') { setMessage('Enter a unique code.'); return; }
    if (!record.code) record.code = nextAvailableCode(recordType);
    if (!record.name && !record.fullName && !record.organizationName) { setMessage('Name is required.'); return; }
    const inventoryRecords = [...(data.items || []), ...(data.products || [])];
    const codeRecords = moduleKey === 'item' || moduleKey === 'product'
      ? inventoryRecords
      : data[definition.section] || [];
    const duplicateCode = codeRecords.some(row =>
      row.id !== record.id && normalizeDuplicateKey(row.code) === normalizeDuplicateKey(record.code)
    );
    if (duplicateCode) { setMessage('Code must be unique.'); return; }
    if (moduleKey === 'item' || moduleKey === 'product') {
      record.sku = String(record.sku || '').trim() || record.code;
      record.barcode = String(record.barcode || '').trim();
      const duplicateSku = record.sku && inventoryRecords.some(row =>
        row.id !== record.id && normalizeDuplicateKey(row.sku) === normalizeDuplicateKey(record.sku)
      );
      const duplicateBarcode = record.barcode && inventoryRecords.some(row =>
        row.id !== record.id && normalizeDuplicateKey(row.barcode) === normalizeDuplicateKey(record.barcode)
      );
      if (duplicateSku || duplicateBarcode) { setMessage('Product code, SKU, and barcode must be unique.'); return; }
      const baseUnit = record.baseUnit || record.uom || 'Piece';
      const activeUnitNames = new Set((units || []).filter(unit => unit.state !== 'Inactive').map(unit => unit.name));
      const purchaseFactor = Number(record.purchaseUnitFactor || 1);
      const salesFactor = Number(record.salesUnitFactor || 1);
      const minimumStock = Number(record.minimumStock || 0);
      const maximumStock = record.maximumStock === '' ? '' : Number(record.maximumStock);
      const reorderLevel = Number(record.reorderLevel || 0);
      const unitDimensions = [baseUnit, record.purchaseUnit || baseUnit, record.salesUnit || baseUnit]
        .map(name => units.find(unit => unit.name === name)?.dimension || 'Other');
      const cost = Number(record.cost || 0);
      const sellingPrice = Number(record.sellingPrice || 0);
      const category = categories.find(row => row.name === record.category && !['Inactive', 'Archived'].includes(row.state));
      const subcategory = categories.find(row => row.name === record.subcategory && !['Inactive', 'Archived'].includes(row.state));
      if (!category) { setMessage('Select an active inventory category.'); return; }
      if (record.subcategory && (!subcategory || subcategory.parent !== category.name)) { setMessage('Select a subcategory belonging to the chosen category.'); return; }
      if (![baseUnit, record.purchaseUnit || baseUnit, record.salesUnit || baseUnit].every(unit => activeUnitNames.has(unit))) {
        setMessage('Base, purchase, and sales units must be active units of measure.');
        return;
      }
      if (new Set(unitDimensions).size > 1) { setMessage('Base, purchase, and sales units must use the same measurement dimension.'); return; }
      if (![purchaseFactor, salesFactor, minimumStock, reorderLevel].every(value => Number.isFinite(value) && value >= 0) || purchaseFactor === 0 || salesFactor === 0 ||
        (maximumStock !== '' && (!Number.isFinite(maximumStock) || maximumStock < minimumStock)) ||
        (record.purchaseUnit === baseUnit && purchaseFactor !== 1) ||
        (record.salesUnit === baseUnit && salesFactor !== 1) ||
        (record.purchaseUnit === record.salesUnit && purchaseFactor !== salesFactor) ||
        !Number.isFinite(cost) || cost < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
        setMessage('Unit conversion factors must be positive and stock levels must be valid non-negative numbers. Maximum stock cannot be below minimum stock.');
        return;
      }
      record.baseUnit = baseUnit;
      record.uom = baseUnit;
      record.unit = baseUnit;
      record.categoryId = category.id;
      record.category = category.name;
      record.subcategory = subcategory?.name || '';
      record.purchaseUnitFactor = purchaseFactor;
      record.salesUnitFactor = salesFactor;
      record.unitConversions = { [baseUnit]: 1, [record.purchaseUnit || baseUnit]: purchaseFactor, [record.salesUnit || baseUnit]: salesFactor };
      record.minimumStock = minimumStock;
      record.maximumStock = maximumStock;
      record.reorderLevel = reorderLevel;
      record.cost = cost;
      record.sellingPrice = sellingPrice;
      record.registrationDate = record.registrationDate || new Date().toISOString().slice(0, 10);
      record.inventoryType = recordType;
      record.status = record.state;
      if (recordType === 'item') record.isSellable = form.isSellable === 'on';
      else record.isSellable = true;
    }
    const duplicateName = record.name || record.fullName || record.organizationName;
    if (!property.allowDuplicateName && duplicateName) {
      const duplicate = records.find(row => {
        const existingName = row.name || row.fullName || row.organizationName;
        const sameVariantGroup = record.variantGroupId &&
          (row.id === record.variantGroupId || row.variantGroupId === record.variantGroupId);
        return normalizeDuplicateKey(existingName) === normalizeDuplicateKey(duplicateName) &&
          row.id !== record.id && !sameVariantGroup;
      });
      if (duplicate) { setMessage('Duplicate name is not allowed.'); return; }
    }
    record.id = record.id || generateReferenceNumber(definition.prefix);
    const recordSection = moduleKey === 'product' ? getCatalogSection(recordType) : definition.section;
    const idKey = normalizeDuplicateKey(record.id);
    if ((data[recordSection] || []).some(row =>
      normalizeDuplicateKey(row.id) === idKey && row.id !== editing?.id
    )) {
      setMessage('Record ID must be unique. Please try again.');
      return;
    }
    const recordFeatures = moduleKey === 'product'
      ? getBusinessFeatures(businessProfile, productProfile)
      : businessFeatures;
    if (moduleKey === 'product' && recordType === 'product' && recordFeatures.variants) {
      record.variantGroupId = record.variantGroupId || record.id;
    }
    record.reference = record.reference || record.code;
    record.date = record.date || record.registrationDate || new Date().toISOString().slice(0, 10);
    let idConflict = false;
    updateData(recordSection, list => {
      const rows = list || [];
      if (rows.some(row => normalizeDuplicateKey(row.id) === idKey && row.id !== editing?.id)) {
        idConflict = true;
        return rows;
      }
      return editing?.id
        ? rows.map(row => row.id === editing.id ? record : row)
        : [record, ...rows];
    });
    if (idConflict) {
      setMessage('Record ID must be unique. Please try again.');
      return;
    }
    if (moduleKey === 'employee') {
      updateData('users', users => {
        const accountExists = (users || []).some(user =>
          String(user.username || '').trim().toLowerCase() === record.username.toLowerCase()
        );
        if (accountExists) {
          return (users || []).map(user =>
            String(user.username || '').trim().toLowerCase() === record.username.toLowerCase()
              ? {
                  ...user,
                  employeeName: record.fullName,
                  role: employeeRoleValue,
                  roles: [employeeRoleValue],
                  businessType: employeeBusinessTypeValue,
                  assignedModules
                }
              : user
          );
        }
        return [...(users || []), {
          ...accountCredential,
          username: record.username,
          employeeName: record.fullName,
          role: employeeRoleValue,
          roles: [employeeRoleValue],
          businessType: employeeBusinessTypeValue,
          assignedModules,
          employeeAccount: true,
          photo: ''
        }];
      });
      updateData('permissions', permissions => {
        const allModules = getPermissionModules();
        const overrides = { ...(permissions?.userOverrides || {}) };
        overrides[record.username] = {
          ...(overrides[record.username] || {})
        };
        allModules.forEach(module => {
          overrides[record.username][`${module}.view`] = assignedModules.includes(module);
        });
        return { ...(permissions || {}), userOverrides: overrides };
      });
    }
    const recordLabel = recordType === 'item' ? 'Item' : definition.title;
    logActivity(`${editing?.id ? 'Saved' : 'Created'} ${recordLabel} record`, recordLabel, editing?.id ? 'Update' : 'Create', record.code);
    setMessage(`${recordLabel} saved successfully.`);
    if (moduleKey === 'product') setSelectedProductProfile(productProfile);
    setEditing(moduleKey === 'product' ? { ...record, catalogType: recordType } : record);
    if (record.category) setSelectedCategory(record.category);
    setSelectedSubcategory(record.subcategory || '');
  };

  const deleteRecord = (record) => {
    if (!hasPermission(getSession(), moduleKey, 'delete', getData())) {
      setMessage('You do not have permission to delete or archive records.');
      return;
    }
    if (moduleKey === 'item' || moduleKey === 'product') {
      if (!workflow.delete) { setMessage('You do not have permission to archive records.'); return; }
      const state = record.state === 'Archived' ? 'Active' : 'Archived';
      const recordType = moduleKey === 'product' ? record.catalogType || 'product' : 'item';
      const recordSection = moduleKey === 'product' ? getCatalogSection(recordType) : definition.section;
      updateData(recordSection, list => (list || []).map(row => row.id === record.id ? { ...row, state, status: state } : row));
      setEditing(null);
      const recordLabel = recordType === 'item' ? 'Item' : definition.title;
      setMessage(`${recordLabel} ${state === 'Archived' ? 'archived' : 'restored'} successfully.`);
      return;
    }
    if (!workflow.delete) { setMessage('You do not have permission to delete records.'); return; }
    if (!window.confirm(`Delete ${record.name || record.fullName || record.organizationName || record.code}?`)) return;
    updateData(definition.section, list => (list || []).filter(row => row.id !== record.id));
    if (moduleKey === 'employee' && record.username) {
      const normalizedUsername = String(record.username).trim().toLowerCase();
      updateData('users', users => (users || []).filter(user =>
        String(user.username || '').trim().toLowerCase() !== normalizedUsername || !isEmployeeOnlySession(user)
      ));
    }
    logActivity(`Deleted ${definition.title} record`, definition.title, 'Delete', record.code);
    setEditing(null);
    setMessage(`${definition.title} deleted successfully.`);
  };

  const handleAttachment = (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const readers = files.map(file => new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: generateReferenceNumber('ATT'), name: file.name, type: file.type || 'Document', size: file.size, uploadDate: new Date().toISOString().slice(0, 10), data: reader.result });
      reader.readAsDataURL(file);
    }));
    Promise.all(readers).then(items => {
      const next = [...items, ...attachments];
      setAttachments(next);
      persistModule({ attachments: next });
      setMessage(`${items.length} attachment(s) uploaded.`);
    });
  };

  const downloadAttachment = (attachment) => {
    const link = document.createElement('a');
    link.href = attachment.data;
    link.download = attachment.name;
    link.click();
  };

  const saveBalance = (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const quantity = Number(form.beginningQuantity || 0);
    const unitCost = Number(form.unitCost || 0);
    const data = getData();
    const catalog = getCatalogRecordsForBusiness(data, activeBusinessProfile, [
      BUSINESS_TYPES.find(type => type.id === activeBusinessProfile)?.label
    ]);
    const item = catalog.find(row => row.id === form.item || row.code === form.item || row.name === form.item);
    if (!item) { setMessage('Select an existing item or product.'); return; }
    if (!Number.isFinite(quantity) || quantity <= 0) { setMessage('Beginning quantity must be a positive number.'); return; }
    if (!Number.isFinite(unitCost) || unitCost < 0) { setMessage('Unit cost must be a non-negative number.'); return; }
    const reference = generateReferenceNumber('OPEN');
    try {
      saveInventoryTransaction('openingBalances', {
        id: generateTransactionId('OPEN'),
        reference,
        itemId: item.id || item.code,
        item: item.name || item.code,
        store: form.store,
        date: form.period || new Date().toISOString().slice(0, 10),
        quantity,
        unitCost,
        batchNumber: form.batchNumber || '',
        remark: form.remark || '',
        status: 'Confirmed'
      }, 'opening');
      setBalanceRows(getOpeningBalanceRows(moduleKey));
      setMessage('Opening balance posted successfully.');
    } catch (error) {
      setMessage(error.message);
    }
  };

  const documentRows = useMemo(() => {
    let rows = records.filter(row => {
      const status = row.state || row.status || '';
      const fieldValue = searchField === 'productProfile'
        ? getProductProfileLabel(row)
        : row[searchField] ?? row.name ?? row.fullName ?? row.organizationName ?? '';
      return (moduleKey !== 'product' || recordTypeFilter === 'all' || row.catalogType === recordTypeFilter) &&
        (!search || String(fieldValue).toLowerCase().includes(search.toLowerCase())) &&
        (!statusFilter || status.toLowerCase() === statusFilter.toLowerCase()) &&
        (!categoryFilter || row.category === categoryFilter);
    });
    rows = [...rows].sort((a, b) => String(a[sortKey] || a.name || a.fullName || '').localeCompare(String(b[sortKey] || b.name || b.fullName || '')));
    return sortDir === 'desc' ? rows.reverse() : rows;
  }, [records, moduleKey, recordTypeFilter, activeBusinessProfile, search, searchField, statusFilter, categoryFilter, sortKey, sortDir, t]);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(documentRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = documentRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const exportDocument = (format) => {
    if (format === 'print') {
      if (!canPrint) { setMessage('You do not have permission to print.'); return; }
      window.print();
      return;
    }
    if (!canExport) { setMessage('You do not have permission to export.'); return; }
    const header = moduleKey === 'product' ? ['Code', t('catalog.recordType'), t('catalog.productType'), 'Name', 'Category', 'State'] : ['Code', 'Name', 'Category', 'State'];
    const body = documentRows.map(row => moduleKey === 'product'
      ? [row.code || row.id || '', t(row.catalogType === 'item' ? 'catalog.item' : 'catalog.product'), getProductProfileLabel(row), row.name || row.fullName || row.organizationName || '', row.category || row.department || '', row.state || row.status || '']
      : [row.code || row.id || '', row.name || row.fullName || row.organizationName || '', row.category || row.department || '', row.state || row.status || '']);
    if (format === 'csv') {
      const csv = [header, ...body].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = `${moduleKey}-document.csv`; link.click(); URL.revokeObjectURL(url);
    }
  };

  const renderField = (name, label, type = 'text', options = [], required = false) => (
    <label key={name}>{label}
      {type === 'select'
          ? <select name={name} required={required} defaultValue={editing?.[name] ?? (['baseUnit', 'purchaseUnit', 'salesUnit'].includes(name) ? editing?.uom : '') ?? ''}>{options.map(option => <option key={option}>{option}</option>)}</select>
        : type === 'textarea'
          ? <textarea name={name} required={required} defaultValue={editing?.[name] ?? ''} />
          : moduleKey === 'product' && name === 'code'
            ? <input name={name} type={type} required={required} value={editing?.code ?? ''} onChange={event => setEditing(current => ({ ...current, code: event.target.value }))} />
            : <input name={name} type={type} required={required} defaultValue={editing?.[name] ?? (name === 'registrationDate' ? editing?.date : '') ?? ''} />}
    </label>
  );

  const renderMaintain = () => {
    const secondaryTabs = moduleKey === 'employee' ? ['General', 'Address', 'Bank', 'Attached Documents', 'Career']
      : (moduleKey === 'customer' || moduleKey === 'supplier') ? ['General', 'Address', 'Bank', 'Attached Documents']
      : moduleKey === 'service' ? ['General']
      : ['General', 'Balance', 'Attachment'];
    return <section className="library-section">
      {(moduleKey === 'customer' || moduleKey === 'supplier') && <div className="party-selector">
        {['Personal', 'Organizational'].map(type => <button type="button" key={type} className={partyType === type ? 'active' : ''} onClick={() => { setPartyType(type); setEditing({ ...editing, partyType: type }); }}>{type}</button>)}
      </div>}
      <nav className="library-subtabs">{secondaryTabs.map(tab => <button key={tab} className={subTab === tab ? 'active' : ''} onClick={() => setSubTab(tab)}>{tab}</button>)}</nav>
      {subTab === 'General' && <form className="library-form" onSubmit={saveRecord}>
        {(moduleKey === 'item' || moduleKey === 'product') ? <>
          <div className="form-grid">
            {moduleKey === 'product' && <label>{t('catalog.recordType')}<select
              name="catalogType"
              value={catalogRecordType}
              disabled={!!editing?.id}
              onChange={event => {
                const type = event.target.value;
                const setting = getIdSetting(type);
                setCatalogRecordType(type);
                if (!editing?.id) setEditing(current => ({
                  ...current,
                  isSellable: type === 'product',
                  code: setting.mode === 'Manual' ? '' : nextAvailableCode(type)
                }));
              }}
            >
              <option value="product">{t('catalog.product')}</option>
              <option value="item">{t('catalog.item')}</option>
            </select></label>}
            {moduleKey === 'product' && <label>{t('catalog.productType')}
              <input value={t(`businessTypes.${activeBusinessProfile}`)} readOnly />
              <input type="hidden" name="productProfile" value={activeBusinessProfile} />
            </label>}
            {renderField('code', 'Code')}
            {renderField('name', 'Name', 'text', [], true)}
            <label>Category<select name="category" required value={selectedCategory || editing?.category || 'General'} onChange={event => {
              const category = event.target.value;
              setSelectedCategory(category);
              setSelectedSubcategory('');
              if (moduleKey !== 'product') return;
              const profileId = activeBusinessProfile;
              const features = getBusinessFeatures(businessProfile, profileId);
              const trackingMethod = features.batchTracking && features.expirationDates
                ? 'batch-expiry'
                : features.batchTracking ? 'batch' : features.serialTracking ? 'serial' : 'none';
              setSelectedProductProfile(profileId);
              setEditing(current => ({ ...current, category, subcategory: '', productProfile: profileId, trackingMethod }));
            }}>{categories.filter(category => !['Inactive', 'Archived'].includes(category.state)).map(category => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label>
            {renderField('baseUnit', 'Base Unit', 'select', unitNames, true)}
            {productAttributeFields.map(field => renderField(field.key, field.label, field.type))}
            {catalogRecordType === 'product' && productProfileFeatures.variants && renderField('variantLabel', 'Variant label')}
            {(productProfileFeatures.batchTracking || productProfileFeatures.expirationDates || productProfileFeatures.serialTracking) && renderField('trackingMethod', 'Tracking Method', 'select', [
              'none',
              ...(productProfileFeatures.batchTracking ? ['batch'] : []),
              ...(productProfileFeatures.expirationDates ? ['expiry', 'batch-expiry'] : []),
              ...(productProfileFeatures.serialTracking ? ['serial'] : []),
              ...(editing?.trackingMethod && !['none', 'batch', 'expiry', 'batch-expiry', 'serial'].includes(editing.trackingMethod) ? [editing.trackingMethod] : [])
            ])}
          </div>
          <details className="advanced-details">
            <summary>Advanced Details</summary>
            <div className="form-grid">
              {renderField('sku', 'SKU')}
              {renderField('description', 'Description', 'textarea')}
              {renderField('localCode', 'Local Code')}
              {renderField('internationalCode', 'International Code')}
              {renderField('barcode', 'Barcode')}
              <label>Subcategory<select name="subcategory" value={selectedSubcategory} onChange={event => setSelectedSubcategory(event.target.value)}><option value="">None</option>{categories.filter(category => category.parent === (selectedCategory || editing?.category) && !['Inactive', 'Archived'].includes(category.state)).map(category => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label>
              {moduleKey === 'product' && <label>Product Image<input type="file" accept="image/*" onChange={handleProductImage} />{editing?.image && <img src={editing.image} alt={`${editing.name || 'Product'} preview`} className="product-image-preview" />}</label>}
              {productProfileFeatures.units && <>
                {renderField('purchaseUnit', 'Purchase Unit', 'select', unitNames)}
                {renderField('purchaseUnitFactor', 'Purchase Unit Conversion to Base', 'number')}
                {renderField('salesUnit', 'Sales Unit', 'select', unitNames)}
                {renderField('salesUnitFactor', 'Sales Unit Conversion to Base', 'number')}
              </>}
              {productProfileFeatures.reorderLevels && <>
                {renderField('minimumStock', 'Minimum Stock', 'number')}
                {renderField('maximumStock', 'Maximum Stock', 'number')}
                {renderField('reorderLevel', 'Reorder Level', 'number')}
              </>}
              {productProfileFeatures.expirationDates && renderField('stockRotationMethod', 'Stock Rotation', 'select', ['FIFO', 'FEFO'])}
              {(moduleKey === 'item' || (moduleKey === 'product' && catalogRecordType === 'item')) && <label>Sellable Item<input name="isSellable" type="checkbox" defaultChecked={!!editing?.isSellable} /></label>}
              {moduleKey === 'product' && catalogRecordType === 'product' && <label>Sellable Product<input type="checkbox" checked readOnly /></label>}
              {renderField('registrationDate', 'Registration Date', 'date')}
              {renderField('tax', 'Tax', 'select', ['VAT 15%', 'Zero Rated', 'Exempt', 'No Tax'])}
              {renderField('cost', 'Cost', 'number')}
              {renderField('sellingPrice', 'Selling Price', 'number')}
              {renderField('priceType', 'Price Type', 'select', ['Before VAT', 'After VAT'])}
              {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
            </div>
          </details>
        </> : <div className="form-grid">
          {renderField('code', 'Code')}
          {moduleKey === 'service' ? <>
            {renderField('name', 'Name')}
            {renderField('category', 'Category', 'select', categories.filter(category => !['Inactive', 'Archived'].includes(category.state)).map(category => category.name))}
            {renderField('uom', 'Unit of Measure')}
            {renderField('tax', 'Tax', 'select', ['VAT 15%', 'Zero Rated', 'Exempt', 'No Tax'])}
            {renderField('cost', 'Cost', 'number')}
            {renderField('sellingPrice', 'Selling Price', 'number')}
            {renderField('priceType', 'Price Type', 'select', ['Before VAT', 'After VAT'])}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
            {renderField('description', 'Description', 'textarea')}
          </> : moduleKey === 'employee' ? <>
            {renderField('title', 'Title', 'select', ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.'])}
            {renderField('firstName', 'First Name')}
            {renderField('middleName', 'Middle Name')}
            {renderField('lastName', 'Last Name')}
            {renderField('dateOfBirth', 'Date of Birth', 'date')}
            {renderField('nationality', 'Nationality', 'select', ['Ethiopian', 'Kenyan', 'Djiboutian', 'Sudanese', 'International'])}
            {renderField('maritalStatus', 'Marital Status', 'select', ['Single', 'Married', 'Divorced', 'Widowed'])}
            {renderField('identificationType', 'Identification Type', 'select', ['Ethiopian National ID (Fayda)', 'Ethiopian Passport', 'Ethiopian ID Card', 'International Passport', 'Other Identification'])}
            {renderField('identificationNumber', 'Identification Number')}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
            <section className="employee-account-fields">
              <h3>{t('employeeAccounts.accountTitle')}</h3>
              <p>{t('employeeAccounts.accountDescription')}</p>
              <label>{t('employeeAccounts.username')}<input name="username" required defaultValue={editing?.username || ''} readOnly={!!editing?.username} autoComplete="off" /></label>
              <label>{t('employeeAccounts.accountRole')}<select name="accountRole" required value={employeeRole} onChange={event => setEmployeeRole(event.target.value)}>{employeeAccountRoles.map(role => <option key={role} value={role}>{role}</option>)}</select></label>
              <label>{t('employeeAccounts.businessProfile')}<select name="businessType" required value={employeeBusinessType} onChange={event => setEmployeeBusinessType(event.target.value)}>{BUSINESS_TYPES.map(type => <option key={type.id} value={type.id}>{t(`businessTypes.${type.id}`)}</option>)}</select></label>
              {needsEmployeeAccountCredentials && <>
                <label>{t('employeeAccounts.initialPassword')}<input name="initialPassword" type="password" minLength={8} required autoComplete="new-password" /></label>
                <label>{t('employeeAccounts.confirmPassword')}<input name="confirmPassword" type="password" minLength={8} required autoComplete="new-password" /></label>
              </>}
              <fieldset className="employee-module-assignment">
                <legend>Assigned modules</legend>
                <p>Select the modules this employee may open.</p>
                <div className="permission-grid">
                  {getPermissionModules().map(module => <label key={module}>
                    <input type="checkbox" checked={employeeAssignedModules.includes(module)} onChange={event => setEmployeeAssignedModules(current =>
                      event.target.checked
                        ? [...new Set([...current, module])]
                        : current.filter(value => value !== module)
                    )}/>
                    {module.replace(/-/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())}
                  </label>)}
                </div>
              </fieldset>
              {linkedEmployeeAccount && <small>{t('employeeAccounts.alreadyLinked')}</small>}
            </section>
          </> : partyType === 'Personal' ? <>
            {renderField('title', 'Title', 'select', ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.'])}
            {renderField('firstName', 'First Name')}
            {renderField('middleName', 'Middle Name')}
            {renderField('lastName', 'Last Name')}
            {renderField('dateOfBirth', 'Date of Birth', 'date')}
            {renderField('identificationType', 'Identification Type', 'select', ['Ethiopian National ID (Fayda)', 'Ethiopian Passport', 'International Passport', 'Other'])}
            {renderField('identificationNumber', 'Identification Number')}
            {renderField('category', 'Category', 'select', categories.map(category => category.name))}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
          </> : <>
            {renderField('organizationName', 'Organization Name')}
            {renderField('tradeName', 'Trade Name')}
            {renderField('organizationType', 'Organization Type', 'select', ['Sole Proprietorship', 'Private Limited Company (PLC)', 'Share Company', 'Partnership', 'Government Organization', 'Non-Governmental Organization (NGO)', 'Other'])}
            {renderField('businessRegistrationNumber', 'Business Registration Number')}
            {renderField('tinNumber', 'TIN Number')}
            {renderField('vatNumber', 'VAT Registration Number')}
            {renderField('contactPerson', 'Contact Person')}
            {renderField('email', 'Email', 'email')}
            {renderField('website', 'Website')}
            {renderField('category', 'Business Category', 'select', categories.map(category => category.name))}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
          </>}
        </div>}
        {message && <div className={message.includes('saved') || message.includes('deleted') ? 'success-banner' : 'error-banner'}>{message}</div>}
        <div className="form-actions">
          {canCreate && <button type="button" onClick={() => { setEditing(null); setSelectedCategory('General'); setSelectedSubcategory(''); setSelectedProductProfile(''); }}>Clear</button>}
          <button type="button" onClick={() => { setEditing(null); setSelectedCategory('General'); setSelectedSubcategory(''); setSelectedProductProfile(''); }}>Cancel</button>
          {moduleKey === 'product' && catalogRecordType === 'product' && productProfileFeatures.variants && editing?.id && canCreate && <button type="button" onClick={() => {
            const groupId = editing.variantGroupId || editing.id;
            setEditing({ ...editing, id: '', code: '', reference: '', sku: '', barcode: '', size: '', color: '', variantLabel: '', variantGroupId: groupId });
            setMessage('Enter a unique code and SKU for the new variant.');
          }}>+ Add Variant</button>}
          {editing?.id && canEdit && <button type="submit" className="primary">Update</button>}
          {(!editing?.id && canCreate) && <button type="submit" className="primary">Save & New</button>}
        </div>
      </form>}
      {subTab === 'Address' && <form className="library-form" onSubmit={saveRecord}><div className="form-grid">
        {renderField('email', 'Email Address', 'email')}
        {renderField('poBox', 'P.O. Box')}
        {renderField('mobilePhone', 'Mobile Phone', 'tel')}
        {renderField('officePhone', 'Office Phone', 'tel')}
        {renderField('country', 'Country', 'select', ['Ethiopia', 'Kenya', 'Djibouti', 'Sudan', 'Other'])}
        {renderField('region', 'Region')}
        {renderField('city', 'City')}
        {renderField('subCity', 'Sub-City')}
        {renderField('woreda', 'Woreda')}
        {renderField('houseNumber', 'House Number')}
        {renderField('address', 'Additional Address', 'textarea')}
      </div><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="primary">Save Address</button></div></form>}
      {subTab === 'Bank' && <form className="library-form" onSubmit={saveRecord}><div className="form-grid">
        {renderField('bankName', 'Bank Name', 'select', ['Commercial Bank of Ethiopia', 'Awash Bank', 'Dashen Bank', 'Bank of Abyssinia', 'Wegagen Bank', 'United Bank', 'Nib International Bank', 'Cooperative Bank of Oromia', 'Oromia Bank', 'Zemen Bank', 'Bunna Bank', 'Berhan Bank', 'Hibret Bank', 'Enat Bank', 'Amhara Bank', 'Siinqee Bank', 'Goh Betoch Bank', 'Other'])}
        {renderField('accountHolder', 'Account Holder Name')}
        {renderField('accountNumber', 'Account Number')}
        {renderField('branchName', 'Branch Name')}
        {renderField('branchCode', 'Branch Code')}
        {renderField('accountType', 'Account Type', 'select', ['Savings', 'Current', 'Foreign Currency', 'Other'])}
        {renderField('currency', 'Currency', 'select', ['ETB', 'USD', 'EUR', 'GBP'])}
        {renderField('bankRemark', 'Remark', 'textarea')}
      </div><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="primary">Save Bank Details</button></div></form>}
      {subTab === 'Balance' && <><div className="library-toolbar"><button className="primary" onClick={() => setSubTab('Balance')}>+ New Balance</button></div><form className="library-form" onSubmit={saveBalance}><div className="form-grid">
        {renderField('item', 'Item / Product', 'select', businessCatalog.map(row => row.name || row.code))}
        {renderField('period', 'Date', 'date')}
        {renderField('store', 'Store / Warehouse', 'select', [...(data.stores || []), ...(data.warehouses || [])].map(location => location.name))}
        {renderField('beginningQuantity', 'Beginning Quantity', 'number')}
        {renderField('unitCost', 'Unit Cost', 'number')}
        {renderField('remark', 'Remark', 'textarea')}
      </div><div className="form-actions"><button type="submit" className="primary">Post Opening Balance</button></div></form><div className="table-wrap"><table><thead><tr><th>Item</th><th>Date</th><th>Store / Warehouse</th><th>Opening Quantity</th><th>Unit Cost</th><th>Status</th></tr></thead><tbody>{balanceRows.map(row => <tr key={row.id}><td>{row.item}</td><td>{row.date}</td><td>{row.store||row.warehouse}</td><td>{row.quantity}</td><td>{row.unitCost}</td><td>{row.status}</td></tr>)}</tbody></table></div></>}
      {(subTab === 'Attachment' || subTab === 'Attached Documents') && <><div className="library-toolbar"><input ref={fileInput} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={handleAttachment} /><button className="primary" onClick={() => fileInput.current?.click()}>+ Add Attachments</button></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Size</th><th>Upload Date</th><th>Actions</th></tr></thead><tbody>{attachments.map(file => <tr key={file.id}><td>{file.name}</td><td>{file.type}</td><td>{Math.max(1, Math.round(file.size / 1024))} KB</td><td>{file.uploadDate}</td><td><button onClick={() => downloadAttachment(file)}>Download / Preview</button><button className="danger" onClick={() => { const next = attachments.filter(row => row.id !== file.id); setAttachments(next); persistModule({ attachments: next }); }}>Delete</button></td></tr>)}</tbody></table>{!attachments.length && <div className="empty">No attachments uploaded</div>}</div></>}
      {subTab === 'Career' && <CareerSection />}
    </section>;
  };

  const renderDocument = () => <section className="library-section">
    <div className="document-toolbar">
      {canCreate&&moduleKey === 'product' ? <>
        <button className="primary" onClick={() => { newRecord('product'); setMainTab('New / Maintain'); setSubTab('General'); }}>+ {t('common.add')} {t('catalog.product')}</button>
        <button onClick={() => { newRecord('item'); setMainTab('New / Maintain'); setSubTab('General'); }}>+ {t('common.add')} {t('catalog.item')}</button>
      </> : canCreate&&<button className="primary" onClick={() => { newRecord(); setMainTab('New / Maintain'); setSubTab('General'); }}>+ {t('common.add')} {definition.title}</button>}
      <select value={searchField} onChange={event => setSearchField(event.target.value)}><option value="name">Name</option><option value="code">Code</option>{(moduleKey === 'item' || moduleKey === 'product') && <option value="sku">SKU</option>}{moduleKey === 'product' && <option value="productProfile">{t('catalog.productType')}</option>}{moduleKey === 'product' && activeProductAttributeFields.map(field=><option key={field.key} value={field.key}>{field.label}</option>)}{moduleKey === 'product' && hasVariantProfiles && <option value="variantLabel">Variant</option>}<option value="category">Category</option><option value="state">State</option></select>
      <input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${definition.title.toLowerCase()} records...`} />
      <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All states</option><option>Active</option><option>Inactive</option><option>Archived</option></select>
      {moduleKey === 'product' && <select aria-label={t('catalog.recordType')} value={recordTypeFilter} onChange={event => { setRecordTypeFilter(event.target.value); if (event.target.value !== 'all') setCatalogRecordType(event.target.value); setPage(1); }}><option value="all">{t('catalog.allTypes')}</option><option value="product">{t('catalog.product')}</option><option value="item">{t('catalog.item')}</option></select>}
      {moduleKey === 'product' && <span className="role-badge">{t(`businessTypes.${activeBusinessProfile}`)}</span>}
      {(moduleKey === 'item' || moduleKey === 'product') && <select value={categoryFilter} onChange={event => { setCategoryFilter(event.target.value); setPage(1); }}><option value="">All categories</option>{categories.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}</select>}
      <button onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}>Show</button>
      <button onClick={() => { setSearch(''); setStatusFilter(''); setCategoryFilter(''); setPage(1); }}>Refresh</button>
      {canExport&&<button onClick={() => exportDocument('csv')}>Export CSV</button>}
      {canPrint&&<button onClick={() => exportDocument('print')}>Print</button>}
    </div>
    <div className="table-wrap"><table><thead><tr>
      {fieldFormats.code?.visible !== false && <th onClick={() => { setSortKey('code'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); }}>Code</th>}
      {moduleKey === 'product' && <th>{t('catalog.recordType')}</th>}
      {moduleKey === 'product' && <th>{t('catalog.productType')}</th>}
      {(moduleKey === 'item' || moduleKey === 'product') && <th>SKU</th>}
      {fieldFormats.name?.visible !== false && <th onClick={() => { setSortKey('name'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); }}>Name / Description</th>}
      {fieldFormats.category?.visible !== false && <th>Category</th>}
      {fieldFormats.state?.visible !== false && <th>State</th>}
      {moduleKey === 'product' && hasVariantProfiles && <th>Variant</th>}
      <th>Actions</th>
    </tr></thead><tbody>{visibleRows.map(row => <tr key={`${row.catalogType || moduleKey}:${row.id || row.code}`}>
      {fieldFormats.code?.visible !== false && <td>{row.code || row.id}</td>}
      {moduleKey === 'product' && <td>{t(row.catalogType === 'item' ? 'catalog.item' : 'catalog.product')}</td>}
      {moduleKey === 'product' && <td>{getProductProfileLabel(row)}</td>}
      {(moduleKey === 'item' || moduleKey === 'product') && <td>{row.sku || row.code || '-'}</td>}
      {fieldFormats.name?.visible !== false && <td>{row.name || row.fullName || row.organizationName}</td>}
      {fieldFormats.category?.visible !== false && <td>{row.category || row.department || '-'}</td>}
      {fieldFormats.state?.visible !== false && <td>{row.state || row.status || 'Active'}</td>}
      {moduleKey === 'product' && hasVariantProfiles && <td>{row.variantLabel || [row.size, row.color].filter(Boolean).join(' / ') || '-'}</td>}
      <td><button onClick={() => setDetailsRecord(row)}>View Details</button>
        {canEdit&&<button onClick={() => { setEditing(row); setCatalogRecordType(row.catalogType || 'product'); setSelectedProductProfile(getProductProfileForEdit(row)); setSelectedCategory(row.category || 'General'); setSelectedSubcategory(row.subcategory || ''); setMainTab('New / Maintain'); setSubTab('General'); }}>Edit</button>}
        {canDelete&&(moduleKey === 'item' || moduleKey === 'product')
          ? <button className="danger" onClick={() => deleteRecord(row)}>{row.state === 'Archived' ? 'Restore' : 'Archive'}</button>
          : canDelete&&<button className="danger" onClick={() => deleteRecord(row)}>Delete</button>}</td>
    </tr>)}</tbody></table>{!visibleRows.length && <div className="empty">{moduleKey === 'product' ? t('common.noRecords') : `No ${definition.title.toLowerCase()} records found`}</div>}</div>
    <div className="pagination"><button disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div>
  </section>;

  const saveProperty = (event) => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); persistModule({ property: { ...property, ...form, allowDuplicateName: form.allowDuplicateName === 'on' } }); setMessage('Property configuration saved.'); };
  const renderProperty = () => <form className="library-form" onSubmit={saveProperty}><div className="form-grid">
    <label>Allow Duplicate Name<select name="allowDuplicateName" defaultValue={property.allowDuplicateName ? 'on' : 'off'}><option value="off">Disabled</option><option value="on">Enabled</option></select></label>
    {renderField('categoryDepth', 'Category Depth', 'number')}
    {renderField('defaultState', 'Default Object State', 'select', ['Active', 'Inactive'])}
    {renderField('defaultTax', 'Default Tax', 'select', ['VAT 15%', 'Zero Rated', 'Exempt', 'No Tax'])}
    {renderField('maintainCase', 'Maintain Case', 'select', ['Original', 'Uppercase', 'Lowercase'])}
    {renderField('defaultDocument', 'Default Document')}
    {renderField('defaultUOM', 'Default UOM', 'select', ['Piece', 'Box', 'Kg', 'Litre', 'Meter', 'Hour', 'Service'])}
    {renderField('requiredFields', 'Required Fields')}
  </div><div className="form-actions"><button type="button" onClick={() => persistModule({ property: { allowDuplicateName: false, categoryDepth: 3, defaultState: 'Active', defaultTax: 'VAT 15%', maintainCase: 'Original', defaultDocument: 'Standard', defaultUOM: 'Piece', requiredFields: 'Name, Category, State' } })}>Reset to Default</button><button className="primary">Save</button></div></form>;

  const renderId = () => <form className="library-form" onSubmit={event => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); persistModule({ idSetting: { ...form, startingNumber: Number(form.startingNumber), digits: Number(form.digits) } }); setMessage('ID settings saved.'); }}><div className="form-grid">
    {renderField('prefix', 'ID Prefix')}
    {renderField('startingNumber', 'Starting Number', 'number')}
    {renderField('digits', 'Number of Digits', 'number')}
    {renderField('separator', 'Separator')}
    {renderField('mode', 'Generation Mode', 'select', ['Automatic', 'Manual'])}
  </div><div className="id-preview"><span>Preview</span><b>{makeId(idSetting.prefix, idSetting)}</b></div><div className="form-actions"><button type="button" onClick={() => persistModule({ idSetting: { prefix: definition.prefix, startingNumber: 1, digits: 5, separator: '-', mode: 'Automatic' } })}>Reset Sequence</button><button className="primary">Save Settings</button></div></form>;

  const renderWorkflow = () => <form className="library-form" onSubmit={event => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); const next = { user: form.user, role: form.role, view: !!form.view, create: !!form.create, edit: !!form.edit, delete: !!form.delete, approve: !!form.approve, export: !!form.export, print: !!form.print }; persistModule({ workflow: next }); setMessage('Workflow permissions saved.'); }}><div className="form-grid">
    {renderField('user', 'User', 'select', (data.users || []).map(user => user.username))}
    {renderField('role', 'Role', 'select', ['System Administrator', 'Manager', 'Sales Staff', 'Store Staff', 'Employee'])}
  </div><div className="permission-grid">{['view', 'create', 'edit', 'delete', 'approve', 'export', 'print'].map(permission => <label key={permission}><input name={permission} type="checkbox" defaultChecked={workflow[permission]} />{permission[0].toUpperCase() + permission.slice(1)}</label>)}</div><div className="form-actions"><button type="button" onClick={() => persistModule({ workflow: { user: data.users?.[0]?.username || '', role: data.users?.[0]?.role || '', view: true, create: true, edit: true, delete: true, approve: true, export: true, print: true } })}>Reset Permissions</button><button className="primary">Save Changes</button></div></form>;

  const renderCategory = () => <CategoryManager
    moduleKey={moduleKey}
    categories={categories}
    canCreate={canCreate}
    canEdit={canEdit}
    canDelete={canDelete}
    onChange={moduleKey === 'item' || moduleKey === 'product'
      ? persistInventoryCategories
      : (next, action) => persistModule({ categories: next }, action)}
  />;

  const renderFieldFormat = () => <form className="library-form" onSubmit={event => { event.preventDefault(); persistModule({ fieldFormats }); setMessage('Field layout saved. Document browser updated.'); }}><div className="table-wrap"><table><thead><tr><th>Column</th><th>Visible</th><th>Width</th><th>Alignment</th><th>Display Format</th><th>Search</th></tr></thead><tbody>{Object.keys(fieldFormats).map(key => <tr key={key}>
    <td>{key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}</td>
    <td><input type="checkbox" checked={fieldFormats[key].visible} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], visible: event.target.checked } } })} /></td>
    <td><input type="number" value={fieldFormats[key].width} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], width: Number(event.target.value) } } })} /></td>
    <td><select value={fieldFormats[key].align} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], align: event.target.value } } })}><option>left</option><option>center</option><option>right</option></select></td>
    <td><select value={fieldFormats[key].format} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], format: event.target.value } } })}><option>Text</option><option>Date</option><option>Number</option><option>Currency</option></select></td>
    <td><input type="checkbox" checked={fieldFormats[key].search} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], search: event.target.checked } } })} /></td>
  </tr>)}</tbody></table></div><div className="form-actions"><button type="button" onClick={() => persistModule({ fieldFormats: { code: { visible: true, width: 110, align: 'left', search: true, format: 'Text' }, name: { visible: true, width: 180, align: 'left', search: true, format: 'Text' }, category: { visible: true, width: 130, align: 'left', search: true, format: 'Text' }, state: { visible: true, width: 90, align: 'center', search: true, format: 'Text' } } })}>Reset to Default</button><button className="primary">Save Layout</button></div></form>;

  return <div className="system-library">
    <div className="page-heading"><div><p>{t('systemLibrary.title')} / {t(definition.party ? 'systemLibrary.parties' : 'systemLibrary.transactionalArticles')}</p><h1>{moduleManagementTitle}</h1></div></div>
    {message && mainTab !== 'New / Maintain' && <div className="success-banner">{message}</div>}
    <nav className="library-tabs" aria-label={t('systemLibrary.moduleTabs', { name: moduleManagementTitle })}>{visibleModuleTabs.map(tab => <button key={tab} className={mainTab === tab ? 'active' : ''} onClick={() => setMainTab(tab)}>{t(`systemLibrary.tabs.${libraryTabKeys[tab]}`)}</button>)}</nav>
    {mainTab === 'New / Maintain' && renderMaintain()}
    {mainTab === 'Document' && renderDocument()}
    {mainTab === 'Property' && renderProperty()}
    {mainTab === 'ID Setting' && renderId()}
    {mainTab === 'Workflow' && renderWorkflow()}
    {mainTab === 'Category' && renderCategory()}
    {mainTab === 'Field Format' && renderFieldFormat()}
    {mainTab === 'Units' && <UnitManager units={units} onChange={persistUnits} itemRecords={[...(data.items || []), ...(data.products || [])]} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} />}
    {detailsRecord && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDetailsRecord(null); }}>
      <section className="modal record-details" role="dialog" aria-modal="true" aria-labelledby="record-details-title">
        <div className="modal-head"><h2 id="record-details-title">{definition.title} Details</h2><button type="button" aria-label="Close details" onClick={() => setDetailsRecord(null)}>×</button></div>
        {(moduleKey === 'item' || moduleKey === 'product') && <div className="record-stock-summary"><span>Current stock</span><strong>{getTotalStockBalance(detailsRecord.id || detailsRecord.code, getData()).toLocaleString()}</strong><small>Across all locations</small></div>}
        {detailsRecord.image && <img src={detailsRecord.image} alt={`${detailsRecord.name || definition.title}`} className="product-image-preview" />}
        {moduleKey === 'product' && <p className="record-type-badge">{t(detailsRecord.catalogType === 'item' ? 'catalog.item' : 'catalog.product')} · {getProductProfileLabel(detailsRecord)}</p>}
        <dl>{Object.entries(detailsRecord).filter(([key, value]) => value !== '' && value !== null && value !== undefined && key !== 'image' && key !== 'catalogType' && !['password', 'initialPassword'].includes(key)).map(([key, value]) => <div key={key}>
          <dt>{key === 'productProfile' ? t('catalog.productType') : key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}</dt>
          <dd>{key === 'productProfile' ? getProductProfileLabel(detailsRecord) : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
        </div>)}</dl>
        {moduleKey === 'product' && detailsRecord.catalogType !== 'item' &&
          getBusinessFeatures(businessProfile, getProductProfileForEdit(detailsRecord)).variants && <section className="related-variants">
          <h3>Related Variants</h3>
          {(data.products || []).filter(row => row.id !== detailsRecord.id &&
            (row.productProfile || activeBusinessProfile) === activeBusinessProfile &&
            (row.variantGroupId || row.id) === (detailsRecord.variantGroupId || detailsRecord.id)).length
            ? <ul>{(data.products || []).filter(row => row.id !== detailsRecord.id &&
              (row.productProfile || activeBusinessProfile) === activeBusinessProfile &&
              (row.variantGroupId || row.id) === (detailsRecord.variantGroupId || detailsRecord.id)).map(row =>
              <li key={row.id}>{[row.variantLabel, row.size, row.color, row.sku || row.code].filter(Boolean).join(' · ')}</li>
            )}</ul>
            : <p>No related variants.</p>}
        </section>}
        <div className="form-actions"><button type="button" onClick={() => setDetailsRecord(null)}>Close</button></div>
      </section>
    </div>}
  </div>;
}

function CategoryManager({ moduleKey, categories, onChange, canCreate, canEdit, canDelete }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ code: '', name: '', parent: '', description: '', state: 'Active' });
  const [editingId, setEditingId] = useState('');
  const [error, setError] = useState('');
  const save = event => {
    event.preventDefault();
    const name = String(form.name || '').trim();
    const code = String(form.code || '').trim();
    if (!name) { setError(t('categoryManager.nameRequired')); return; }
    if (categories.some(category => category.id !== editingId && normalizeDuplicateKey(category.name) === normalizeDuplicateKey(name))) {
      setError(t('categoryManager.nameUnique'));
      return;
    }
    const nextCode = code || generateReferenceNumber(`${moduleKey.toUpperCase()}-CAT`);
    if (categories.some(category => category.id !== editingId && normalizeDuplicateKey(category.code) === normalizeDuplicateKey(nextCode))) {
      setError(t('categoryManager.codeUnique'));
      return;
    }
    const editingCategory = categories.find(category => category.id === editingId);
    let parentName = form.parent || '';
    const visited = new Set();
    while (parentName) {
      if (parentName === name || parentName === editingCategory?.name || visited.has(parentName)) { setError(t('categoryManager.invalidHierarchy')); return; }
      visited.add(parentName);
      parentName = categories.find(category => category.name === parentName)?.parent || '';
    }
    if (form.parent && !categories.some(category => category.name === form.parent && category.state !== 'Inactive')) {
      setError(t('categoryManager.activeParentRequired'));
      return;
    }
    const previous = categories.find(category => category.id === editingId);
    const row = { ...form, code: nextCode, name, parent: form.parent || '', id: editingId || generateReferenceNumber(`${moduleKey.toUpperCase()}-CAT`), createdDate: previous?.createdDate || new Date().toISOString().slice(0, 10) };
    const next = editingId ? categories.map(category => category.id === editingId ? row : category) : [row, ...categories];
    onChange(next, editingId ? 'edit' : 'create');
    setForm({ code: '', name: '', parent: '', description: '', state: 'Active' });
    setEditingId('');
    setError('');
  };
  const remove = category => {
    if (!canDelete) return;
    const hasChildren = categories.some(row => row.parent === category.name);
    const inUse = [...(getData().items || []), ...(getData().products || [])].some(row => row.category === category.name || row.subcategory === category.name);
    if (hasChildren || inUse) { setError(t('categoryManager.inUse')); return; }
    if (!window.confirm(t('categoryManager.confirmDelete', { name: category.name }))) return;
    onChange(categories.filter(row => row.id !== category.id), 'delete');
    setError('');
  };
  return <section className="library-section">{(canCreate||canEdit)&&<form className="library-form" onSubmit={save}><div className="form-grid">
    <label>{t('categoryManager.code')}<input value={form.code} onChange={event => setForm({ ...form, code: event.target.value })} /></label>
    <label>{t('categoryManager.name')}<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
    <label>{t('categoryManager.parent')}<select value={form.parent} onChange={event => setForm({ ...form, parent: event.target.value })}><option value="">{t('categoryManager.noParent')}</option>{categories.filter(category => category.id !== editingId && category.state !== 'Inactive').map(category => <option key={category.id} value={category.name}>{getCategoryLabel(category, moduleKey, t)}</option>)}</select></label>
    <label>{t('common.status')}<select value={form.state} onChange={event => setForm({ ...form, state: event.target.value })}><option value="Active">{t('statusValues.Active')}</option><option value="Inactive">{t('statusValues.Inactive')}</option></select></label>
    <label>{t('common.description')}<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
  </div>{error && <div className="error-banner">{error}</div>}<div className="form-actions">{canEdit&&<button type="button" onClick={() => { setEditingId(''); setForm({ code: '', name: '', parent: '', description: '', state: 'Active' }); setError(''); }}>{t('common.clear')}</button>}{(editingId?canEdit:canCreate)&&<button className="primary">{editingId ? t('categoryManager.update') : t('categoryManager.add')}</button>}</div></form>}
  <DataTable
    columns={[
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Name', value: row => `${row.parent ? '— ' : ''}${getCategoryLabel(row, moduleKey, t)}` },
      { key: 'parent', label: 'Parent', value: row => getCategoryLabel(categories.find(category => category.name === row.parent) || { name: row.parent }, moduleKey, t) },
      { key: 'description', label: 'Description' },
      { key: 'state', label: 'State', status: true },
      { key: 'createdDate', label: 'Created Date' },
      { key: 'actions', label: 'Actions', searchable: false, sortable: false, render: (_, category) => <div className="row-actions">
        {canEdit&&<button onClick={() => { setEditingId(category.id); setForm(category); setError(''); }}>{t('common.edit')}</button>}
        {canDelete&&<button className="danger" onClick={() => remove(category)}>{t('common.delete')}</button>}
      </div> }
    ]}
    rows={categories}
    searchPlaceholder="Search categories..."
    emptyMessage="No categories found."
  /></section>;
}

function UnitManager({ units, onChange, itemRecords, canCreate, canEdit, canDelete }) {
  const [form, setForm] = useState({ code: '', name: '', symbol: '', dimension: 'Count', state: 'Active' });
  const [editingId, setEditingId] = useState('');
  const [error, setError] = useState('');
  const save = event => {
    event.preventDefault();
    const name = String(form.name || '').trim();
    const code = String(form.code || '').trim();
    if (!name || !code) { setError('Unit name and code are required.'); return; }
    if (units.some(unit => unit.id !== editingId && (
      normalizeDuplicateKey(unit.name) === normalizeDuplicateKey(name) ||
      normalizeDuplicateKey(unit.code) === normalizeDuplicateKey(code)
    ))) { setError('Unit name and code must be unique.'); return; }
    const previous = units.find(unit => unit.id === editingId);
    if (previous && previous.name !== name && itemRecords.some(item =>
      [item.baseUnit, item.purchaseUnit, item.salesUnit, item.uom, item.unit].includes(previous.name)
    )) { setError('This unit is assigned to inventory records and cannot be renamed.'); return; }
    const row = { ...form, name, code, id: editingId || generateReferenceNumber('UOM') };
    onChange(editingId ? units.map(unit => unit.id === editingId ? row : unit) : [row, ...units], editingId ? 'edit' : 'create');
    setForm({ code: '', name: '', symbol: '', dimension: 'Count', state: 'Active' });
    setEditingId('');
    setError('');
  };
  const remove = unit => {
    if (!canDelete) return;
    const inUse = itemRecords.some(item =>
      [item.baseUnit, item.purchaseUnit, item.salesUnit, item.uom, item.unit].includes(unit.name)
    );
    if (inUse) { setError('This unit is assigned to inventory records; mark it inactive instead.'); return; }
    if (!window.confirm(`Delete unit "${unit.name}"?`)) return;
    onChange(units.filter(row => row.id !== unit.id), 'delete');
    setError('');
  };
  return <section className="library-section">
    {(canCreate||canEdit)&&<form className="library-form" onSubmit={save}><div className="form-grid">
      <label>Unit Code<input required value={form.code} onChange={event => setForm({ ...form, code: event.target.value })} /></label>
      <label>Unit Name<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
      <label>Symbol<input value={form.symbol} onChange={event => setForm({ ...form, symbol: event.target.value })} /></label>
      <label>Dimension<select value={form.dimension} onChange={event => setForm({ ...form, dimension: event.target.value })}>{['Count', 'Mass', 'Volume', 'Length', 'Time', 'Service', 'Other'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Status<select value={form.state} onChange={event => setForm({ ...form, state: event.target.value })}><option>Active</option><option>Inactive</option></select></label>
    </div>{error && <div className="error-banner">{error}</div>}<div className="form-actions">{canEdit&&<button type="button" onClick={() => { setEditingId(''); setForm({ code: '', name: '', symbol: '', dimension: 'Count', state: 'Active' }); setError(''); }}>Clear</button>}{(editingId?canEdit:canCreate)&&<button className="primary">{editingId ? 'Update Unit' : 'Add Unit'}</button>}</div></form>}
    <DataTable
      columns={[
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Name' },
        { key: 'symbol', label: 'Symbol' },
        { key: 'dimension', label: 'Dimension' },
        { key: 'state', label: 'Status', status: true },
        { key: 'actions', label: 'Actions', searchable: false, sortable: false, render: (_, unit) => <div className="row-actions">
          {canEdit&&<button onClick={() => { setEditingId(unit.id); setForm(unit); setError(''); }}>Edit</button>}
          {canDelete&&<button className="danger" onClick={() => remove(unit)}>Delete</button>}
        </div> }
      ]}
      rows={units}
      searchPlaceholder="Search units..."
      emptyMessage="No units found."
    />
  </section>;
}

function CareerSection() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ section: 'Education', organization: '', field: '', level: '', startDate: '', endDate: '', award: '', notes: '' });
  const save = event => { event.preventDefault(); setRows([...rows, { id: generateReferenceNumber('CAR'), ...form }]); setForm({ section: 'Education', organization: '', field: '', level: '', startDate: '', endDate: '', award: '', notes: '' }); };
  return <section><form className="library-form" onSubmit={save}><div className="form-grid">
    {['Education', 'Work Experience', 'Short-Term Training', 'Volunteer Experience'].map(section => <button type="button" key={section} className={form.section === section ? 'primary' : ''} onClick={() => setForm({ ...form, section })}>{section}</button>)}
    <label>Organization / Institution<input required value={form.organization} onChange={event => setForm({ ...form, organization: event.target.value })} /></label>
    <label>Field / Department<input value={form.field} onChange={event => setForm({ ...form, field: event.target.value })} /></label>
    <label>Level / Position<input value={form.level} onChange={event => setForm({ ...form, level: event.target.value })} /></label>
    <label>Start Date<input type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} /></label>
    <label>End Date<input type="date" value={form.endDate} onChange={event => setForm({ ...form, endDate: event.target.value })} /></label>
    <label>Award / Certificate<input value={form.award} onChange={event => setForm({ ...form, award: event.target.value })} /></label>
    <label>Notes<textarea value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
  </div><div className="form-actions"><button className="primary">Add Career Record</button></div></form><div className="table-wrap"><table><thead><tr><th>Section</th><th>Organization</th><th>Field / Department</th><th>Level / Position</th><th>Start</th><th>End</th><th>Award</th><th>Actions</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.section}</td><td>{row.organization}</td><td>{row.field}</td><td>{row.level}</td><td>{row.startDate}</td><td>{row.endDate}</td><td>{row.award}</td><td><button className="danger" onClick={() => setRows(rows.filter(record => record.id !== row.id))}>Delete</button></td></tr>)}</tbody></table>{!rows.length && <div className="empty">No career records</div>}</div></section>;
}
