import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  COMPANY_PREFERENCES_EVENT, companyBusinessTypes, companyPreferenceModules,
  createDefaultCompanyPreferences, getCompanyPreferences, getData, logActivity,
  getSession, hasPermission, normalizeCompanyPreferences, saveCompanyPreferences
} from '../services/storage';

const preferenceCategories = [
  { id: 'businessTypes', title: 'Business Type', group: null },
  { id: 'tradeElements', title: 'Trade Elements', group: 'tradeElements' },
  { id: 'businessEntities', title: 'Business Entities', group: 'businessEntities' },
  { id: 'salesOperations', title: 'Sales Operations', group: 'salesOperations' },
  { id: 'inventoryOperations', title: 'Inventory Operations', group: 'inventoryOperations' }
];

const allModuleIds = Object.values(companyPreferenceModules).flat().map(module => module.id);

const businessTypeModules = {
  'Retail Business': allModuleIds,
  'Wholesale Business': [
    'item', 'product', 'customer', 'supplier', 'cash-sales', 'credit-sales', 'sales-adjustment',
    'sales-return', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue',
    'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption'
  ],
  'Manufacturing Business': allModuleIds,
  'Service Business': [
    'service', 'customer', 'supplier', 'cash-sales', 'credit-sales', 'sales-adjustment',
    'sales-return', 'purchase-order', 'goods-receiving'
  ],
  'Trading Business': [
    'item', 'product', 'customer', 'supplier', 'cash-sales', 'credit-sales', 'sales-adjustment',
    'sales-return', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue',
    'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption'
  ],
  'Distribution Business': [
    'item', 'product', 'customer', 'supplier', 'cash-sales', 'credit-sales', 'sales-adjustment',
    'sales-return', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue',
    'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption'
  ],
  'Mixed Business': allModuleIds
};

function updateModuleStates(preferences, moduleIds, isActive) {
  const updated = { ...preferences };
  Object.entries(companyPreferenceModules).forEach(([category, modules]) => {
    updated[category] = modules.map(module => {
      const current = preferences[category].find(entry => entry.id === module.id);
      return { ...module, isActive: moduleIds.has(module.id) ? isActive : current.isActive };
    });
  });
  return updated;
}

function recommendModules(businessTypes) {
  const typesWithRecommendations = businessTypes.filter(type => businessTypeModules[type]);
  if (!typesWithRecommendations.length) return null;
  const activeIds = new Set(typesWithRecommendations.flatMap(type => businessTypeModules[type]));
  return Object.values(companyPreferenceModules).flat().map(module => ({
    ...module,
    isActive: activeIds.has(module.id)
  }));
}

function getDataDependencies(moduleId) {
  const sectionsByModule = {
    item: ['stockBalances', 'stockMovements', 'openingBalances', 'sales', 'creditSales', 'purchaseOrders', 'goodsReceipts', 'storeRequests', 'storeIssues', 'storeTransfers', 'storeReturns', 'stockAdjustments', 'consumptions'],
    product: ['stockBalances', 'stockMovements', 'sales', 'creditSales', 'purchaseOrders', 'goodsReceipts', 'storeIssues', 'storeTransfers', 'stockAdjustments'],
    customer: ['sales', 'creditSales', 'salesReturns'],
    supplier: ['purchaseOrders', 'goodsReceipts']
  };
  const data = getData();
  return (sectionsByModule[moduleId] || []).reduce((total, section) => total + (data[section] || []).length, 0);
}

function ModulePreferenceCard({ module, onToggle, disabled }) {
  return <article className="preference-module-card" id={`preference-${module.id}`}>
    <div className="preference-module-copy">
      <h3>{module.name}</h3>
      <p>{module.description}</p>
    </div>
    <div className="preference-module-controls">
      <span className={`preference-status ${module.isActive ? 'is-active' : 'is-inactive'}`}>
        {module.isActive ? 'Active' : 'Inactive'}
      </span>
      <button
        type="button"
        className={`preference-switch ${module.isActive ? 'is-on' : ''}`}
        role="switch"
        disabled={disabled}
        aria-checked={module.isActive}
        aria-label={`${module.isActive ? 'Deactivate' : 'Activate'} ${module.name}`}
        onClick={() => onToggle(module)}
      >
        <span />
      </button>
    </div>
  </article>;
}

export default function CompanyPreferences() {
  const [savedPreferences, setSavedPreferences] = useState(() => getCompanyPreferences());
  const [draft, setDraft] = useState(() => getCompanyPreferences());
  const [activeCategory, setActiveCategory] = useState('businessTypes');
  const [expandedCategories, setExpandedCategories] = useState(() => Object.fromEntries(
    preferenceCategories.map(category => [category.id, true])
  ));
  const [proposal, setProposal] = useState(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const canEdit = hasPermission(getSession()?.username, 'settings-company-preferences', 'edit')
    || hasPermission(getSession()?.username, 'settings-company-preferences', 'manage');

  useEffect(() => {
    const refreshPreferences = event => {
      if (event.type === 'storage' && event.key && event.key !== 'nexora_data') return;
      const latest = getCompanyPreferences();
      setSavedPreferences(latest);
      setDraft(latest);
      setProposal(null);
    };
    window.addEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
    window.addEventListener('storage', refreshPreferences);
    return () => {
      window.removeEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
      window.removeEventListener('storage', refreshPreferences);
    };
  }, []);

  const modules = useMemo(() => Object.values(companyPreferenceModules).flat(), []);
  const currentModules = Object.values(draft)
    .filter(Array.isArray)
    .flat()
    .filter(module => modules.some(entry => entry.id === module.id));
  const hasChanges = JSON.stringify(normalizeCompanyPreferences(draft))
    !== JSON.stringify(normalizeCompanyPreferences(savedPreferences));

  const notify = (text, type = 'success') => {
    setMessage(text);
    setMessageType(type);
  };

  const changeBusinessTypes = event => {
    if (!canEdit) return;
    const { value, checked } = event.target;
    const businessTypes = checked
      ? [...draft.businessTypes, value]
      : draft.businessTypes.filter(type => type !== value);
    const suggestedModules = recommendModules(businessTypes);
    if (!suggestedModules) {
      setDraft(current => ({ ...current, businessTypes }));
      setMessage('');
      return;
    }

    const currentById = new Map(currentModules.map(module => [module.id, module.isActive]));
    const changes = suggestedModules.filter(module => currentById.get(module.id) !== module.isActive);
    const updatedDraft = { ...draft, businessTypes };
    if (!changes.length) {
      setDraft(updatedDraft);
      setMessage('');
      return;
    }
    setProposal({ businessTypes, suggestedModules, changes });
  };

  const continueBusinessTypeSelection = applySuggestions => {
    if (!proposal) return;
    const selectedTypes = proposal.businessTypes;
    if (applySuggestions) {
      const suggestedIds = new Set(proposal.suggestedModules.filter(module => module.isActive).map(module => module.id));
      setDraft(current => {
        const next = { ...current, businessTypes: selectedTypes };
        Object.entries(companyPreferenceModules).forEach(([category, modules]) => {
          next[category] = modules.map(module => ({ ...module, isActive: suggestedIds.has(module.id) }));
        });
        return next;
      });
      notify('Business type suggestions applied. Save Preferences to keep these changes.');
    } else {
      setDraft(current => ({ ...current, businessTypes: selectedTypes }));
      notify('Business type updated. Existing module selections were kept.');
    }
    setProposal(null);
  };

  const toggleModule = module => {
    if (!canEdit) return;
    if (module.isActive) {
      const dependentRecords = getDataDependencies(module.id);
      if (dependentRecords > 0 && !window.confirm(
        `${module.name} has ${dependentRecords} related existing record(s). Deactivating it will hide its page but will not delete or change those records. Continue?`
      )) return;
    }
    const preferenceGroup = {
      'Trade Elements': 'tradeElements',
      'Business Entities': 'businessEntities',
      'Sales Operations': 'salesOperations',
      'Inventory Operations': 'inventoryOperations'
    }[module.category];
    setDraft(current => ({
      ...current,
      [preferenceGroup]: current[preferenceGroup]
        .map(entry => entry.id === module.id ? { ...entry, isActive: !entry.isActive } : entry)
    }));
    setMessage('');
  };

  const activateAll = () => {
    if (!canEdit) return;
    setDraft(current => updateModuleStates(current, new Set(allModuleIds), true));
    notify('All modules are active in this draft. Save Preferences to apply.');
  };

  const deactivateAll = () => {
    if (!canEdit) return;
    const dependentModules = ['item', 'product', 'customer', 'supplier']
      .map(id => ({
        module: currentModules.find(item => item.id === id),
        records: getDataDependencies(id)
      }))
      .filter(({ module, records }) => module?.isActive && records > 0);
    const dependencyWarning = dependentModules.length
      ? `\n\nExisting related records:\n${dependentModules.map(({ module, records }) => `- ${module.name}: ${records}`).join('\n')}`
      : '';
    if (!window.confirm(`Deactivate all configurable modules? Existing records will remain unchanged and will not be deleted.${dependencyWarning}`)) return;
    setDraft(current => updateModuleStates(current, new Set(allModuleIds), false));
    notify('All modules are inactive in this draft. Save Preferences to apply.');
  };

  const cancelChanges = () => {
    setDraft(getCompanyPreferences());
    setProposal(null);
    notify('Unsaved changes were discarded.');
  };

  const restoreDefaults = () => {
    if (!canEdit) return;
    if (!window.confirm('Restore default Company Preferences? All configured modules will be active. Existing records will be preserved.')) return;
    setDraft(createDefaultCompanyPreferences());
    setProposal(null);
    notify('Default preferences restored in this draft. Save Preferences to apply.');
  };

  const save = () => {
    if (!canEdit) { notify('You do not have Edit permission for Company Preferences.', 'error'); return; }
    try {
      const saved = saveCompanyPreferences(draft);
      setSavedPreferences(saved);
      setDraft(saved);
      setProposal(null);
      logActivity('Company preferences updated', 'System Settings', 'Update');
      notify('Company preferences saved successfully.');
    } catch (error) {
      notify(`Could not save Company Preferences: ${error.message}`, 'error');
    }
  };

  const activeDefinition = preferenceCategories.find(category => category.id === activeCategory);
  const selectedModules = activeDefinition?.group ? draft[activeDefinition.group] : [];

  return <div className="company-preferences-page">
    <div className="page-heading">
      <div><p>System Settings</p><h1>Company Preferences</h1><span>Choose your business type and control which existing modules are available.</span></div>
    </div>
    <div className="company-preferences-actions">
      <button className="primary" type="button" onClick={save} disabled={!canEdit || !hasChanges}>Save Preferences</button>
      <button type="button" onClick={cancelChanges} disabled={!canEdit || !hasChanges && !proposal}>Cancel Changes</button>
      <button type="button" onClick={activateAll} disabled={!canEdit}>Activate All</button>
      <button type="button" onClick={deactivateAll} disabled={!canEdit}>Deactivate All</button>
      <button type="button" onClick={restoreDefaults} disabled={!canEdit}>Restore Default Settings</button>
    </div>
    {message && <div className={`${messageType}-banner`} role="status">{message}</div>}
    <div className="company-preferences-layout">
      <nav className="company-preferences-navigation" aria-label="Company preference categories">
        {preferenceCategories.map(category => {
          const expanded = !!expandedCategories[category.id];
          const categoryModules = category.group ? draft[category.group] : [];
          const activeCount = categoryModules.filter(module => module.isActive).length;
          return <div className="company-preferences-nav-group" key={category.id}>
            <button
              type="button"
              className={`company-preferences-nav-heading${activeCategory === category.id ? ' is-selected' : ''}`}
              aria-expanded={expanded}
              onClick={() => {
                setActiveCategory(category.id);
                setExpandedCategories(current => ({ ...current, [category.id]: !current[category.id] }));
              }}
            >
              <span>{category.title}</span>
              {category.group && <small>{activeCount}/{categoryModules.length} active</small>}
              {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            </button>
            {expanded && <div className="company-preferences-nav-content">
              {category.group
                ? categoryModules.map(module => <a key={module.id} href={`#preference-${module.id}`} onClick={() => setActiveCategory(category.id)}>{module.name}</a>)
                : companyBusinessTypes.map(type => <span key={type}>{type}</span>)}
            </div>}
          </div>;
        })}
      </nav>

      <main className="company-preferences-content">
        <section className="panel preferences-category-panel">
          <div className="panel-head"><div>
            <h2>{activeDefinition.title}</h2>
            <p>{activeDefinition.group
              ? 'Activate or deactivate each module independently. Inactive modules and their records are preserved.'
              : 'Select one or more business types. Suggested module changes are shown for approval before they are applied.'}</p>
          </div></div>
          {activeCategory === 'businessTypes'
            ? <div className="business-type-options">
              {companyBusinessTypes.map(type => <label key={type}>
                <input type="checkbox" disabled={!canEdit} checked={draft.businessTypes.includes(type)} value={type} onChange={changeBusinessTypes} />
                <span>{type}</span>
              </label>)}
              {draft.businessTypes.includes('Other / Custom Business') && <label className="custom-business-type">Custom business type
                <input disabled={!canEdit} value={draft.customBusinessType} onChange={event => setDraft(current => ({ ...current, customBusinessType: event.target.value }))} placeholder="Enter your business type" />
              </label>}
            </div>
            : <div className="preference-module-list">
              {selectedModules.map(module => <ModulePreferenceCard key={module.id} module={module} onToggle={toggleModule} disabled={!canEdit} />)}
            </div>}
        </section>
        <section className="panel preferences-category-panel company-calendar-panel">
          <div className="panel-head"><div><h2>Calendar display</h2><p>Choose the shared calendar format used in NEXORA.</p></div></div>
          <label>Calendar format
            <select disabled={!canEdit} value={draft.calendarMode} onChange={event => setDraft(current => ({ ...current, calendarMode: event.target.value }))}>
              <option value="both">Gregorian and Ethiopian</option>
              <option value="gc">Gregorian</option>
              <option value="ec">Ethiopian</option>
            </select>
          </label>
        </section>
        <p className="preferences-unsaved-note">{hasChanges ? 'You have unsaved preference changes.' : 'All preference changes are saved.'}</p>
      </main>
    </div>

    {proposal && <div className="modal-backdrop" role="presentation">
      <section className="modal company-preferences-proposal" role="dialog" aria-modal="true" aria-labelledby="preference-proposal-title">
        <div className="modal-head"><h2 id="preference-proposal-title">Suggested module changes</h2></div>
        <p>These are the module settings suggested for the selected business types. Review the proposed changes before applying them.</p>
        <div className="preference-proposal-list">
          {proposal.changes.map(module => <div key={module.id}>
            <span className={module.isActive ? 'is-active' : 'is-inactive'}>{module.isActive ? 'Activate' : 'Deactivate'}</span>
            <b>{module.name}</b>
          </div>)}
        </div>
        <div className="form-actions">
          <button type="button" onClick={() => setProposal(null)}>Cancel</button>
          <button type="button" onClick={() => continueBusinessTypeSelection(false)}>Keep current module settings</button>
          <button type="button" className="primary" onClick={() => continueBusinessTypeSelection(true)}>Apply suggestions</button>
        </div>
      </section>
    </div>}
  </div>;
}
