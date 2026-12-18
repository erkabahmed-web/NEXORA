import React from 'react';
import { Printer, X } from 'lucide-react';
import { getCompanies, getSession } from '../services/storage';

export default function ProfessionalReportPreview({
  open,
  onClose,
  title,
  data,
  period = 'All available dates',
  filters = [],
  kpis = [],
  columns = [],
  rows = [],
  formatValue,
  landscape = true,
  preparedBy
}) {
  if (!open) return null;
  const session = getSession();
  const registeredCompany = getCompanies().find(item => item.id === (session?.companyId || data?.company?.companyId));
  const company = {
    name: data?.company?.name || registeredCompany?.name || 'NEXORA',
    address: data?.company?.address || registeredCompany?.address || '',
    branch: data?.company?.branch || '',
    phone: data?.company?.phone || registeredCompany?.phone || '',
    email: data?.company?.email || registeredCompany?.email || '',
    website: data?.company?.website || '',
    taxId: data?.company?.taxId || registeredCompany?.tinNumber || '',
    logo: data?.company?.logo || registeredCompany?.logo || ''
  };
  const generated = new Date();
  const format = value => formatValue ? formatValue(value) : String(value ?? '');

  return (
    <>
      <style>{`@media print { @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; } }`}</style>
      <div className="professional-report-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
        <section className="professional-report-preview" role="dialog" aria-modal="true" aria-labelledby="professional-report-title">
          <div className="professional-report-actions">
            <button type="button" onClick={() => window.print()}><Printer aria-hidden="true" /> Print Report</button>
            <button type="button" onClick={onClose} aria-label="Close report preview"><X aria-hidden="true" /> Close</button>
          </div>
          <header className="professional-report-header">
            <div className="professional-report-company">
              {company.logo
                ? <img src={company.logo} alt="" />
                : <div className="professional-report-logo">N</div>}
              <div>
                <strong>{company.name}</strong>
                <span>{company.branch}</span>
                {company.address && <span>{company.address}</span>}
                <span>{[company.phone, company.email, company.website].filter(Boolean).join(' | ')}</span>
                {company.taxId && <span>TIN: {company.taxId}</span>}
              </div>
            </div>
            <div className="professional-report-heading">
              <p>ERP Management Report</p>
              <h2 id="professional-report-title">{title}</h2>
            </div>
          </header>
          <dl className="professional-report-meta">
            <div><dt>Reporting Period</dt><dd>{period}</dd></div>
            <div><dt>Generated</dt><dd>{generated.toLocaleString()}</dd></div>
            <div><dt>Currency</dt><dd>ETB</dd></div>
            {filters.filter(Boolean).map((filter, index) => <div key={index}><dt>{filter.label}</dt><dd>{filter.value || 'All'}</dd></div>)}
          </dl>
          {kpis.length > 0 && <section className="professional-report-kpis">
            {kpis.map(kpi => <div key={kpi.label}><span>{kpi.label}</span><strong>{kpi.format ? kpi.format(kpi.value) : format(kpi.value)}</strong></div>)}
          </section>}
          <div className="professional-report-table-wrap">
            <table className="professional-report-table">
              <thead><tr>{columns.map(column => <th key={column.key || column.label}>{column.label}</th>)}</tr></thead>
              <tbody>{rows.map((row, rowIndex) => <tr key={row.id || rowIndex}>
                {columns.map(column => <td key={column.key || column.label} className={column.numeric ? 'numeric-cell' : ''}>
                  {column.render ? column.render(row) : format(row[column.key])}
                </td>)}
              </tr>)}</tbody>
            </table>
            {!rows.length && <div className="professional-report-empty">No report data available for the selected filters.</div>}
          </div>
          <div className="professional-report-signatures">
            <div><span>Prepared By</span><strong>{preparedBy || session?.employeeName || '—'}</strong></div>
            <div><span>Approved By</span><strong>—</strong></div>
          </div>
          <footer className="professional-report-footer">
            <span>{company.name}</span>
            <span>{[company.address, company.phone, company.email].filter(Boolean).join(' | ')}</span>
            <span className="professional-report-page">Page __ of __</span>
          </footer>
        </section>
      </div>
    </>
  );
}
