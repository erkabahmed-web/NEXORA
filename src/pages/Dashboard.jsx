import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getData, getSession, getTotalStockBalance, updateData, generateReferenceNumber, logActivity } from '../services/storage';
import { getExpiryAlerts, getReorderRecommendations } from '../services/inventory.js';
import { getBusinessFeatures, getBusinessType, getUserBusinessProfile, isBusinessModuleEnabled } from '../config/businessTypes';
import { getCatalogRecordsForBusiness } from '../services/catalog';
import { getPostedSalesTrend } from '../services/dashboard';
import { getUserRoles, hasPermission, isEmployeeOnlySession } from '../services/permissions';
import DataTable from '../components/DataTable';
import { useTranslation } from '../i18n';

function canOpen(session, moduleKey, data, businessProfile) {
  return isBusinessModuleEnabled(businessProfile, moduleKey) && hasPermission(session, moduleKey, 'view', data);
}

function SectionLink({ to, children }) {
  return <Link className="dashboard-section-link" to={to}>{children}</Link>;
}

export default function Dashboard() {
  const { t, formatNumber, formatCurrency, locale } = useTranslation();
  const [tick, setTick] = useState(0);
  const data = getData();
  const session = getSession();
  const businessProfile = getUserBusinessProfile(session, data.company);
  const assignedRoles = getUserRoles(session);
  const roleLabel = assignedRoles.length ? assignedRoles.join(', ') : session?.role || '';
  const businessType = getBusinessType(businessProfile.businessType);
  const features = getBusinessFeatures(businessProfile);
  const inventoryItems = getCatalogRecordsForBusiness(data, businessType.id, [
    businessType.label,
    t(`businessTypes.${businessType.id}`)
  ]).filter(item => !['Archived', 'Inactive'].includes(item.state) && !['Archived', 'Inactive'].includes(item.status));
  const profileReferences = new Set(inventoryItems.flatMap(item => [item.id, item.code, item.name]).filter(Boolean));
  const belongsToProfile = record => [record.itemId, record.item, record.productId, record.product]
    .some(reference => reference && profileReferences.has(reference));
  const canViewInventory = canOpen(session, 'inventory', data, businessProfile);
  const canViewProducts = canOpen(session, 'product', data, businessProfile);
  const lowStock = features.reorderLevels && canViewInventory && canViewProducts
    ? getReorderRecommendations(data).filter(belongsToProfile)
    : [];
  const outOfStockProducts = canViewInventory && canViewProducts
    ? inventoryItems.filter(item => getTotalStockBalance(item.id || item.code, data) === 0)
    : [];
  const lowStockIdentities = new Set(lowStock.flatMap(row => [row.itemId, row.item, row.code]).filter(Boolean));
  const stockAlertRows = [
    ...lowStock.map(row => ({ ...row, alertType: t('dashboard.lowStock') })),
    ...outOfStockProducts
      .filter(item => ![item.id, item.code, item.name].some(identity => identity && lowStockIdentities.has(identity)))
      .map(item => ({
        itemId: item.id || item.code,
        item: item.name || item.code,
        store: t('dashboard.allLocations'),
        availableQuantity: 0,
        reorderLevel: Number(item.reorderLevel ?? item.minimumStock ?? 0),
        shortageQuantity: 0,
        alertType: t('dashboard.outOfStock')
      }))
  ];
  const expiring = features.expirationDates && canViewInventory
    ? getExpiryAlerts(data).filter(belongsToProfile)
    : [];
  const movements = canViewInventory && features.stockMovements
    ? (data.stockMovements || []).filter(belongsToProfile).slice(0, 5)
    : [];
  const recentActivities = hasPermission(session, 'activity-log', 'view', data) ? (data.activities || []).slice(0, 5) : [];
  const profilePurchaseOrders = features.procurement && hasPermission(session, 'purchase-order', 'view', data)
    ? (data.purchaseOrders || []).filter(belongsToProfile)
    : [];
  const purchaseOrders = profilePurchaseOrders.length
    ? [...profilePurchaseOrders]
      .sort((a, b) => String(b.orderDate || b.date || '').localeCompare(String(a.orderDate || a.date || '')))
      .slice(0, 5)
    : [];
  const notifications = hasPermission(session, 'notifications', 'view', data)
    ? [...(data.notifications || [])].filter(row => !row.read).slice(0, 3)
    : [];
  const stockOverview = canViewInventory
    ? inventoryItems
      .map(item => ({ ...item, availableQuantity: getTotalStockBalance(item.id || item.code, data) }))
      .filter(item => item.availableQuantity > 0)
      .sort((a, b) => b.availableQuantity - a.availableQuantity)
      .slice(0, 5)
    : [];
  const totalStock = canViewInventory
    ? inventoryItems.reduce((sum, item) => sum + getTotalStockBalance(item.id || item.code, data), 0)
    : 0;
  const canViewStockChart = features.inventory && canViewInventory && canViewProducts;
  const stockChartRows = canViewStockChart
    ? inventoryItems
      .map(item => ({ id: item.id || item.code, name: item.name || item.code, quantity: getTotalStockBalance(item.id || item.code, data) }))
      .filter(item => item.quantity > 0)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 6)
    : [];
  const canViewSalesChart = features.reports && hasPermission(session, 'sales', 'view', data);
  const salesData = {
    ...data,
    sales: (data.sales || []).filter(belongsToProfile),
    creditSales: (data.creditSales || []).filter(belongsToProfile)
  };
  const salesTrend = canViewSalesChart ? getPostedSalesTrend(salesData, new Date(), locale) : [];
  const activeOrders = profilePurchaseOrders.filter(order => !['Cancelled', 'Rejected', 'Received'].includes(order.status)).length;
  const postedGoodsReceipts = (data.goodsReceipts || []).filter(receipt => belongsToProfile(receipt) && (
    receipt.status === 'Posted' || (data.stockMovements || []).some(movement => movement.reference === receipt.reference)
  ));
  const activeSuppliers = (data.suppliers || []).filter(row =>
    !['Inactive', 'Archived'].includes(row.state) && !['Inactive', 'Archived'].includes(row.status)
  );
  const canCreateProducts = features.catalog && isBusinessModuleEnabled(businessProfile, 'product') &&
    hasPermission(session, 'product', 'create', data);
  const canCreateStockCount = features.inventory && isBusinessModuleEnabled(businessProfile, 'stock-count') &&
    hasPermission(session, 'stock-count', 'create', data);
  const canCreateSupplier = features.suppliers && isBusinessModuleEnabled(businessProfile, 'supplier') &&
    hasPermission(session, 'supplier', 'create', data);
  const canCreatePurchaseOrder = features.procurement && isBusinessModuleEnabled(businessProfile, 'purchase-order') &&
    hasPermission(session, 'purchase-order', 'create', data);
  const gettingStartedActions = [
    ...(inventoryItems.length === 0 && canCreateProducts
      ? [{ label: t('dashboard.addFirstProduct'), to: '/module/product' }]
      : []),
    ...(canViewInventory && inventoryItems.length > 0 && totalStock === 0 && canCreateStockCount
      ? [{ label: t('dashboard.recordFirstStock'), to: '/module/stock-count' }]
      : []),
    ...(activeSuppliers.length === 0 && canCreateSupplier
      ? [{ label: t('dashboard.addFirstSupplier'), to: '/module/supplier' }]
      : []),
    ...(profilePurchaseOrders.length === 0 && canCreatePurchaseOrder
      ? [{ label: t('dashboard.createFirstPurchaseOrder'), to: '/module/purchase-order' }]
      : [])
  ];
  const showAlerts = features.reorderLevels || features.expirationDates;
  const metrics = [];

  if (canViewProducts && features.catalog) {
    metrics.push({
      label: t('navigation.products'),
      value: formatNumber(inventoryItems.length),
      detail: t('dashboard.catalogRecordsCount'),
      color: 'lime'
    });
  }
  if (canViewInventory && features.inventory) {
    metrics.push({ label: t('dashboard.totalStock'), value: formatNumber(totalStock), detail: t('dashboard.unitsAcrossCatalog'), color: 'blue' });
  }
  if (canViewInventory && canViewProducts && features.reorderLevels) {
    metrics.push({ label: t('dashboard.lowStock'), value: formatNumber(lowStock.length), detail: t('dashboard.locationReplenishment'), color: 'red' });
  }
  if (canViewInventory && canViewProducts && features.inventory && outOfStockProducts.length > 0) {
    metrics.push({ label: t('dashboard.outOfStock'), value: formatNumber(outOfStockProducts.length), detail: t('dashboard.outOfStockDetail'), color: 'red' });
  }
  if (features.suppliers && hasPermission(session, 'supplier', 'view', data)) {
    metrics.push({ label: t('navigation.suppliers'), value: formatNumber(activeSuppliers.length), detail: t('dashboard.activeSuppliersDetail'), color: 'lime' });
  }
  if (features.procurement && hasPermission(session, 'purchase-order', 'view', data)) {
    metrics.push({ label: t('navigation.purchaseOrders'), value: formatNumber(profilePurchaseOrders.length), detail: t('dashboard.activePurchaseOrders', { count: formatNumber(activeOrders) }), color: 'yellow' });
    metrics.push({ label: t('dashboard.goodsReceived'), value: formatNumber(postedGoodsReceipts.length), detail: t('dashboard.goodsReceivedDetail'), color: 'blue' });
  }
  if (features.warehouses && hasPermission(session, 'warehouse', 'view', data)) {
    metrics.push({ label: t('navigation.warehouses'), value: (data.warehouses || []).filter(row =>
      !['Inactive', 'Archived'].includes(row.status) && !['Inactive', 'Archived'].includes(row.state)
    ).length, detail: t('dashboard.activeWarehousesDetail'), color: 'yellow' });
  }
  if (showAlerts && canViewInventory) {
    metrics.push({ label: t('dashboard.inventoryAlerts'), value: formatNumber(lowStock.length + expiring.length), detail: t('dashboard.inventoryAlertDetail'), color: 'red' });
  }

  const canAddTask = hasPermission(session, 'dashboard', 'create', data);
  const canEditTask = hasPermission(session, 'dashboard', 'edit', data);
  const canDeleteTask = hasPermission(session, 'dashboard', 'delete', data);
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [task, setTask] = useState({ task: '', status: 'Pending', remark: '', employee: '' });
  const employeeOnly = isEmployeeOnlySession(session);
  const employee = (data.employees || []).find(row =>
    String(row.username || '').trim().toLowerCase() === String(session?.username || '').trim().toLowerCase()
  );
  const employeeTaskIdentities = new Set([
    session?.username, session?.employeeName, employee?.fullName, employee?.id, employee?.code
  ].filter(Boolean).map(value => String(value).trim().toLowerCase()));
  const visibleTasks = (data.tasks || []).filter(row => !employeeOnly || [
    row.employee, row.employeeName, row.assignee, row.assignedTo, row.employeeId
  ].some(value => value && employeeTaskIdentities.has(String(value).trim().toLowerCase())));
  const openTasks = visibleTasks.filter(row => row.status !== 'Completed');
  const highestMonthlySales = Math.max(0, ...salesTrend.map(point => point.total));

  const saveTask = event => {
    event.preventDefault();
    if (!hasPermission(getSession(), 'dashboard', editingTask ? 'edit' : 'create', getData())) {
      alert(t('common.noPermission'));
      return;
    }
    if (editingTask) {
      updateData('tasks', current => (current || []).map(row => row.id === editingTask.id ? { ...row, ...task } : row));
      logActivity(`Updated task: ${task.task}`, 'Dashboard', 'Update', editingTask.id);
    } else {
      updateData('tasks', current => [{ ...task, id: generateReferenceNumber('TASK') }, ...(current || [])]);
      logActivity(`Added task: ${task.task}`, 'Dashboard', 'Create');
    }
    setTask({ task: '', status: 'Pending', remark: '', employee: '' });
    setTaskOpen(false);
    setEditingTask(null);
    setTick(value => value + 1);
  };
  const editTask = row => {
    setEditingTask(row);
    setTask({ task: row.task, status: row.status, remark: row.remark || '', employee: row.employee || '' });
    setTaskOpen(true);
  };
  const deleteTask = row => {
    if (!hasPermission(getSession(), 'dashboard', 'delete', getData())) {
      alert(t('common.noPermission'));
      return;
    }
    if (!window.confirm(t('dashboard.confirmDeleteTask'))) return;
    updateData('tasks', current => (current || []).filter(taskRow => taskRow.id !== row.id));
    logActivity(`Deleted task: ${row.task}`, 'Dashboard', 'Delete', row.id);
    setTick(value => value + 1);
  };

  return (
    <div className="dashboard" data-refresh={tick}>
      <div className="page-heading">
        <div>
          <p>{t(`businessTypes.${businessType.id}`)}</p>
          <h1>{t('dashboard.industryDashboardFor', { type: t(`businessTypes.${businessType.id}`) })}</h1>
          {roleLabel && <span className="dashboard-role-context">{t('dashboard.roleWorkspace', { roles: roleLabel })}</span>}
        </div>
        <button className="icon-button refresh-button" onClick={() => setTick(value => value + 1)} title={t('dashboard.refreshDashboard')} aria-label={t('dashboard.refreshDashboard')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5"/><path d="M19 12a7 7 0 1 1-2-5"/></svg><span>{t('common.refresh')}</span>
        </button>
      </div>

      {metrics.length > 0
        ? <div className="metric-grid">{metrics.map(metric => <div className={`metric-card ${metric.color}`} key={metric.label}>
          <span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.detail}</small>
        </div>)}</div>
        : <section className="panel"><div className="empty">{t('dashboard.noMetrics')}</div></section>}

      {(canViewStockChart || canViewSalesChart) && <section className="dashboard-visuals" aria-labelledby="dashboard-visuals-title">
        <h2 id="dashboard-visuals-title">{t('dashboard.visualReports')}</h2>
        <div className="dashboard-chart-grid">
          {canViewStockChart && <section className="panel dashboard-chart-panel">
            <h3>{t('dashboard.stockByProduct')}</h3>
            {stockChartRows.length
              ? <div className="stock-chart" role="list" aria-label={t('dashboard.stockByProduct')}>
                {stockChartRows.map(item => <div className="stock-chart-row" role="listitem" key={item.id || item.code || item.name}>
                  <span className="stock-chart-name" title={item.name}>{item.name}</span>
                  <span className="stock-chart-track" aria-hidden="true">
                    <span style={{ width: `${(item.quantity / stockChartRows[0].quantity) * 100}%` }} />
                  </span>
                  <strong>{formatNumber(item.quantity)}</strong>
                </div>)}
              </div>
              : <div className="empty">{t('dashboard.noStockChart')}</div>}
          </section>}
          {canViewSalesChart && <section className="panel dashboard-chart-panel">
            <h3>{t('dashboard.salesTrend')}</h3>
            {salesTrend.length
              ? <div className="sales-chart" role="list" aria-label={t('dashboard.salesTrend')}>
                {salesTrend.map(point => {
                  const barHeight = highestMonthlySales ? Math.max(4, (point.total / highestMonthlySales) * 100) : 0;
                  return <div className="sales-chart-column" key={point.key} role="listitem" aria-label={`${point.label}: ${formatCurrency(point.total)}`}>
                    <span className="sales-chart-value">{point.total > 0 ? formatNumber(Math.round(point.total)) : ''}</span>
                    <span className="sales-chart-track" aria-hidden="true"><span style={{ height: `${barHeight}%` }} /></span>
                    <small>{point.label}</small>
                  </div>;
                })}
              </div>
              : <div className="empty">{t('dashboard.noSalesChart')}</div>}
          </section>}
        </div>
      </section>}

      {features.reorderLevels && canViewInventory && canViewProducts && <section className="panel dashboard-low-stock">
        <div className="panel-head"><h2>{t('dashboard.lowStockProducts')}</h2>{canOpen(session, 'report-minimum-stock', data, businessProfile) && <SectionLink to="/module/report-minimum-stock">{t('common.viewAll')}</SectionLink>}</div>
        {stockAlertRows.length
          ? <DataTable
            columns={[
              { key: 'alertType', label: t('common.status') },
              { key: 'item', label: t('dashboard.productItem') },
              { key: 'store', label: t('dashboard.location') },
              { key: 'availableQuantity', label: t('dashboard.available'), searchable: false },
              { key: 'reorderLevel', label: t('dashboard.reorderAt'), searchable: false },
              { key: 'shortageQuantity', label: t('dashboard.shortage'), searchable: false }
            ]}
            rows={stockAlertRows}
            searchable={false}
            pageSize={5}
            emptyMessage={t('dashboard.noStockAlerts')}
          />
          : <div className="empty">{t('dashboard.noStockAlerts')}</div>}
      </section>}

      {gettingStartedActions.length > 0 && <section className="dashboard-start-panel" aria-labelledby="dashboard-start-title">
        <div><h2 id="dashboard-start-title">{t('dashboard.getStarted')}</h2><p>{t('dashboard.emptyDashboardHint', { type: t(`businessTypes.${businessType.id}`) })}</p></div>
        <div className="dashboard-start-actions">{gettingStartedActions.map(action =>
          <SectionLink key={action.to} to={action.to}>{action.label}</SectionLink>
        )}</div>
      </section>}

      <section className="dashboard-quick-access" aria-label={t('dashboard.quickAccess')}>
        <h2>{t('dashboard.quickAccess')}</h2>
        <div>
          {canOpen(session, 'product', data, businessProfile) && <SectionLink to="/module/product">{t('navigation.products')}</SectionLink>}
          {canOpen(session, 'purchase-order', data, businessProfile) && <SectionLink to="/module/purchase-order">{t('navigation.purchaseOrders')}</SectionLink>}
          {canOpen(session, 'report-stocks', data, businessProfile) && <SectionLink to="/module/report-stocks">{t('navigation.stockReports')}</SectionLink>}
          {hasPermission(session, 'calendar', 'view', data) && <SectionLink to="/calendar">{t('calendar.title')}</SectionLink>}
        </div>
      </section>

      <div className="dashboard-grid">
        {canViewInventory && features.inventory && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.stockOverview')}</h2>{canOpen(session, 'report-stocks', data, businessProfile) && <SectionLink to="/module/report-stocks">{t('dashboard.viewStock')}</SectionLink>}</div>
          {stockOverview.length
            ? <DataTable
              columns={[
                { key: 'name', label: t('dashboard.productItem') },
                { key: 'code', label: t('common.code') },
                { key: 'availableQuantity', label: t('dashboard.available'), searchable: false }
              ]}
              rows={stockOverview}
              searchable={false}
              pageSize={5}
              emptyMessage={t('dashboard.noStock')}
            />
            : <div className="empty">{t('dashboard.noStock')}</div>}
        </section>}

        {canViewInventory && features.stockMovements && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.inventoryMovement')}</h2>{canOpen(session, 'report-stock-transactions', data, businessProfile) && <SectionLink to="/module/report-stock-transactions">{t('common.viewAll')}</SectionLink>}</div>
          {movements.length
            ? <DataTable
              columns={[
                { key: 'date', label: t('common.date') },
                { key: 'item', label: t('dashboard.productItem') },
                { key: 'transactionType', label: t('dashboard.movement') },
                { key: 'signedQuantity', label: t('dashboard.quantity') },
                { key: 'location', label: t('dashboard.location') }
              ]}
              rows={movements}
              searchable={false}
              pageSize={5}
              emptyMessage={t('dashboard.noMovements')}
            />
            : <div className="empty">{t('dashboard.noMovements')}</div>}
        </section>}

        {features.expirationDates && canViewInventory && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.expiryAlerts')}</h2>{canOpen(session, 'report-expiry', data, businessProfile) && <SectionLink to="/module/report-expiry">{t('common.viewAll')}</SectionLink>}</div>
          {expiring.length
            ? <DataTable
              columns={[
                { key: 'item', label: t('dashboard.productItem') },
                { key: 'batchNumber', label: t('dashboard.batch') },
                { key: 'expiryDate', label: t('dashboard.expiryDate') },
                { key: 'location', label: t('dashboard.location') },
                { key: 'status', label: t('common.status'), status: true }
              ]}
              rows={expiring}
              searchable={false}
              pageSize={5}
              emptyMessage={t('dashboard.noExpiry')}
            />
            : <div className="empty">{t('dashboard.noExpiry')}</div>}
        </section>}

        {features.procurement && hasPermission(session, 'purchase-order', 'view', data) && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.recentPurchaseOrders')}</h2><SectionLink to="/module/purchase-order">{t('common.viewAll')}</SectionLink></div>
          {purchaseOrders.length
            ? <DataTable
              columns={[
                { key: 'reference', label: t('dashboard.reference') },
                { key: 'supplier', label: t('dashboard.supplier') },
                { key: 'item', label: t('dashboard.productItem') },
                { key: 'orderDate', label: t('dashboard.orderDate') },
                { key: 'status', label: t('common.status'), status: true }
              ]}
              rows={purchaseOrders}
              searchable={false}
              pageSize={5}
              emptyMessage={t('dashboard.noPurchaseOrders')}
            />
            : <div className="empty">{t('dashboard.noPurchaseOrders')}</div>}
        </section>}

        {hasPermission(session, 'activity-log', 'view', data) && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.recentActivities')}</h2><SectionLink to="/activity-log">{t('common.viewAll')}</SectionLink></div>
          {recentActivities.length
            ? <DataTable
              columns={[
                { key: 'date', label: t('common.date') },
                { key: 'employeeName', label: t('dashboard.user') },
                { key: 'moduleName', label: t('dashboard.module') },
                { key: 'description', label: t('dashboard.activity') }
              ]}
              rows={recentActivities}
              searchable={false}
              pageSize={5}
              emptyMessage={t('dashboard.noDashboardActivities')}
            />
            : <div className="empty">{t('dashboard.noDashboardActivities')}</div>}
        </section>}

        {hasPermission(session, 'notifications', 'view', data) && <section className="panel">
          <div className="panel-head"><h2>{t('dashboard.importantNotifications')}</h2><SectionLink to="/module/notifications">{t('common.viewAll')}</SectionLink></div>
          {notifications.length
            ? <div className="dashboard-notifications">{notifications.map(notification => <article key={notification.id}>
              <b>{notification.subject}</b><span>{notification.body}</span><time>{String(notification.date || '').slice(0, 10)}</time>
            </article>)}</div>
            : <div className="empty">{t('dashboard.noUnreadNotifications')}</div>}
        </section>}

        {hasPermission(session, 'dashboard', 'view', data) && <section className="panel task-panel">
          <div className="panel-head"><div><h2>{t('dashboard.tasks')}</h2><small>{formatNumber(openTasks.length)} {t('dashboard.open')}</small></div>{canAddTask && <button onClick={() => { setEditingTask(null); setTaskOpen(true); }}>+ {t('dashboard.addTask')}</button>}</div>
          <DataTable
            columns={[
              { key: 'task', label: t('dashboard.task') },
              { key: 'status', label: t('common.status'), status: true },
              { key: 'remark', label: t('dashboard.remark') },
              { key: 'actions', label: t('common.actions'), searchable: false, sortable: false, render: (_, row) => <div className="row-actions">
                {canEditTask && <button onClick={() => editTask(row)}>{t('common.edit')}</button>}
                {canDeleteTask && <button className="danger" onClick={() => deleteTask(row)}>{t('common.delete')}</button>}
              </div> }
            ]}
            rows={visibleTasks}
            searchPlaceholder={t('dashboard.searchTasks')}
            emptyMessage={t('dashboard.noTasks')}
          />
        </section>}
      </div>

      {taskOpen && <div className="modal-backdrop"><form className="modal" onSubmit={saveTask}>
        <div className="modal-head"><h2>{editingTask ? t('dashboard.editTask') : t('dashboard.addTask')}</h2><button type="button" aria-label={t('common.close')} onClick={() => { setTaskOpen(false); setEditingTask(null); }}>×</button></div>
        <label>{t('dashboard.task')}<input required value={task.task} onChange={event => setTask({ ...task, task: event.target.value })}/></label>
        <label>{t('common.status')}<select value={task.status} onChange={event => setTask({ ...task, status: event.target.value })}><option>Pending</option><option>In Progress</option><option>Completed</option></select></label>
        <label>{t('dashboard.assignEmployee')}<select value={task.employee} onChange={event => setTask({ ...task, employee: event.target.value })}><option value="">{t('dashboard.unassigned')}</option>{data.employees?.map(employee => <option key={employee.id}>{employee.fullName}</option>)}</select></label>
        <label>{t('dashboard.remark')}<textarea value={task.remark} onChange={event => setTask({ ...task, remark: event.target.value })}/></label>
        <div className="form-actions"><button type="button" onClick={() => { setTaskOpen(false); setEditingTask(null); }}>{t('common.cancel')}</button><button className="primary">{t('common.save')}</button></div>
      </form></div>}
    </div>
  );
}
