import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUSINESS_TYPES,
  getBusinessFeatures,
  getProductAttributeFields,
  getUserBusinessProfile,
  isBusinessModuleEnabled,
  normalizeBusinessProfile
} from './businessTypes.js';
import { getPermissionModule, getUserRoles, hasPermission, isEmployeeOnlySession, isSuperAdminSession } from '../services/permissions.js';

test('all supported business profiles enable the shared catalog and inventory', () => {
  for (const type of BUSINESS_TYPES) {
    const features = getBusinessFeatures({ businessType: type.id });
    assert.equal(features.catalog, true);
    assert.equal(features.inventory, true);
    assert.equal(features.procurement, true);
  }
});

test('business-specific modules and product attributes follow selected features', () => {
  const clothing = { businessType: 'clothing', featureOverrides: { colors: false } };
  assert.equal(isBusinessModuleEnabled(clothing, 'warehouse'), true);
  assert.equal(isBusinessModuleEnabled({ businessType: 'grocery' }, 'warehouse'), false);
  assert.equal(isBusinessModuleEnabled({ businessType: 'grocery' }, 'batch-tracking'), true);
  assert.equal(isBusinessModuleEnabled({ businessType: 'electronics' }, 'serial-tracking'), true);
  assert.equal(getProductAttributeFields(clothing).some(field => field.key === 'size'), true);
  assert.equal(getProductAttributeFields(clothing).some(field => field.key === 'color'), false);
});

test('default product attributes stay relevant to each business type', () => {
  const attributes = type => getProductAttributeFields({ businessType: type }).map(field => field.key);
  assert.deepEqual(attributes('clothing'), ['size', 'color', 'material']);
  assert.deepEqual(attributes('electronics'), ['brand', 'model', 'warrantyMonths']);
  assert.deepEqual(attributes('grocery'), ['brand']);
  assert.deepEqual(attributes('construction'), ['materialSpecifications']);
  assert.deepEqual(attributes('generalRetail'), []);
  assert.deepEqual(getProductAttributeFields({ businessType: 'generalRetail' }, 'clothing').map(field => field.key), ['size', 'color', 'material']);
  assert.equal(getBusinessFeatures({ businessType: 'generalRetail', featureOverrides: { colors: false } }, 'clothing').colors, false);
});

test('legacy business profiles default to General Retail without entering onboarding', () => {
  const profile = normalizeBusinessProfile({ name: 'Existing business', branch: 'Main' });
  assert.equal(profile.name, 'Existing business');
  assert.equal(profile.businessType, 'generalRetail');
  assert.equal(profile.onboardingComplete, true);
});

test('users use their assigned business profile instead of the company default', () => {
  const company = {
    businessType: 'generalRetail',
    featureOverrides: { warehouses: false }
  };
  assert.equal(getUserBusinessProfile({ businessType: 'clothing' }, company).businessType, 'clothing');
  assert.equal(getBusinessFeatures(getUserBusinessProfile({ businessType: 'clothing' }, company)).sizes, true);
  assert.equal(getBusinessFeatures(getUserBusinessProfile({ businessType: 'electronics' }, company)).serialTracking, true);
  assert.equal(getBusinessFeatures(getUserBusinessProfile({ businessType: 'electronics' }, company)).warehouses, true);
  assert.equal(getUserBusinessProfile({}, company).businessType, 'generalRetail');
});

test('fresh setup remains incomplete and invalid feature overrides are ignored', () => {
  const fresh = normalizeBusinessProfile({ businessType: 'generalRetail', onboardingComplete: false });
  assert.equal(fresh.onboardingComplete, false);
  const features = getBusinessFeatures({
    businessType: 'generalRetail',
    featureOverrides: { warehouses: false, unsupportedFeature: true, reports: 'off' }
  });
  assert.equal(features.warehouses, false);
  assert.equal('unsupportedFeature' in features, false);
  assert.equal(features.reports, true);
});

test('permissions distinguish roles and honor per-user overrides', () => {
  const data = { permissions: { userOverrides: { keeper: { 'inventory.delete': true, 'settings.manageSettings': false } } } };
  assert.equal(getPermissionModule('product'), 'products');
  assert.equal(hasPermission({ username: 'owner', role: 'Business Owner' }, 'settings', 'manageSettings', data), true);
  assert.equal(hasPermission({ username: 'keeper', role: 'Storekeeper' }, 'inventory', 'delete', data), true);
  assert.equal(hasPermission({ username: 'keeper', role: 'Storekeeper' }, 'settings', 'manageSettings', data), false);
  assert.equal(hasPermission({ username: 'restricted-owner', role: 'Business Owner' }, 'settings', 'manageSettings', {
    permissions: { userOverrides: { 'restricted-owner': { 'settings.manageSettings': false } } }
  }), false);
  assert.equal(hasPermission({ username: 'viewer', role: 'Viewer' }, 'inventory', 'create', data), false);
});

test('multiple assigned roles combine permissions and preserve legacy role records', () => {
  const user = { username: 'multi', role: 'Employee', roles: ['Inventory Manager', 'Procurement Officer'] };
  assert.deepEqual(getUserRoles(user), ['Inventory Manager', 'Procurement Officer']);
  assert.equal(hasPermission(user, 'products', 'create'), true);
  assert.equal(hasPermission(user, 'purchase-order', 'approve'), true);
  assert.equal(hasPermission({ username: 'legacy', role: 'Inventory Manager' }, 'inventory', 'view'), true);
});

test('employee-only sessions use the shared dashboard and only assigned permissions', () => {
  const employee = { username: 'employee', role: 'Employee', roles: ['Employee'] };
  const dualRole = { username: 'dual', role: 'Employee', roles: ['Employee', 'Inventory Manager'] };

  assert.equal(isEmployeeOnlySession(employee), true);
  assert.equal(hasPermission(employee, 'dashboard', 'view'), true);
  assert.equal(hasPermission(employee, 'inventory', 'view'), false);
  assert.equal(isEmployeeOnlySession(dualRole), false);
  assert.equal(hasPermission(dualRole, 'inventory', 'view'), true);
});

test('assigned modules restrict employees even if a role or override would grant access', () => {
  const employee = {
    username: 'assigned',
    role: 'Employee',
    roles: ['Employee'],
    assignedModules: ['dashboard', 'inventory']
  };
  const data = {
    permissions: {
      userOverrides: {
        assigned: {
          'procurement.view': true,
          'inventory.view': true
        }
      }
    }
  };

  assert.equal(hasPermission(employee, 'dashboard', 'view', data), true);
  assert.equal(hasPermission(employee, 'inventory', 'view', data), true);
  assert.equal(hasPermission(employee, 'procurement', 'view', data), false);
  assert.equal(hasPermission({ ...employee, assignedModules: ['dashboard'] }, 'inventory', 'view', data), false);
});

test('super admins stay in the platform workspace while business roles cannot access it', () => {
  const superAdmin = { username: 'platform', role: 'Super Admin' };
  const owner = { username: 'owner', role: 'Business Owner' };

  assert.equal(isSuperAdminSession(superAdmin), true);
  assert.equal(hasPermission(superAdmin, 'platform-admin', 'view'), true);
  assert.equal(hasPermission(superAdmin, 'inventory', 'view'), false);
  assert.equal(isSuperAdminSession(owner), false);
  assert.equal(hasPermission(owner, 'platform-admin', 'view'), false);
  assert.equal(getPermissionModule('platform-admin'), 'platform');
});

test('actor roles are limited to their assigned report areas', () => {
  const inventoryManager = { username: 'inventory', role: 'Inventory Manager' };
  const procurementOfficer = { username: 'procurement', role: 'Procurement Officer' };
  const accountant = { username: 'accountant', role: 'Accountant' };
  const reportViewer = { username: 'viewer', role: 'Report Viewer' };

  assert.equal(hasPermission(inventoryManager, 'report-stocks', 'view'), true);
  assert.equal(hasPermission(inventoryManager, 'report-cash-sales', 'view'), false);
  assert.equal(hasPermission(procurementOfficer, 'report-stock-transactions', 'view'), true);
  assert.equal(hasPermission(procurementOfficer, 'report-sales-management', 'view'), false);
  assert.equal(hasPermission(accountant, 'report-daily-sales', 'view'), true);
  assert.equal(hasPermission(reportViewer, 'report-expiry', 'view'), true);
});

test('unknown roles and report routes fail closed unless explicitly overridden', () => {
  const unknown = { username: 'unknown', role: 'Unrecognized Role' };
  assert.equal(hasPermission(unknown, 'inventory', 'view'), false);
  assert.equal(hasPermission(unknown, 'report-unlisted', 'view'), false);
  assert.equal(hasPermission({ ...unknown, username: 'granted' }, 'report-unlisted', 'view', {
    permissions: { userOverrides: { granted: { 'reports.view': true } } }
  }), true);
});
