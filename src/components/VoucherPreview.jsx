import React from 'react';
import { Printer } from 'lucide-react';
import { getCompanies, getSession } from '../services/storage';

export default function VoucherPreview({
  title,
  voucherNumber,
  companyName,
  company,
  preparedBy,
  checkedBy,
  approvedBy,
  receivedBy,
  partyLabel,
  partyName,
  fields = [],
  columns = [],
  lines = [],
  total,
  summary = [],
  landscape = false,
  formatCurrency = value => String(value ?? ''),
  onClose,
  canPrint = true
}) {
  const session = getSession();
  const registeredCompany = getCompanies().find(item => item.id === (session?.companyId || company?.companyId));
  const companyDetails = {
    name: company?.name || registeredCompany?.name || companyName || 'NEXORA',
    address: company?.address || registeredCompany?.address || '',
    branch: company?.branch || '',
    phone: company?.phone || registeredCompany?.phone || '',
    email: company?.email || registeredCompany?.email || '',
    website: company?.website || '',
    taxId: company?.taxId || registeredCompany?.tinNumber || '',
    logo: company?.logo || registeredCompany?.logo || ''
  };
  const summaryRows = summary.length ? summary : (total !== undefined ? [{ label: 'Total', value: formatCurrency(total), emphasized: true }] : []);

  return (
    <>
      <style>{`@media print { @page { size: ${landscape ? 'A4 landscape' : 'A4 portrait'}; margin: ${landscape ? '10mm' : '12mm'}; } }`}</style>
      <div className="modal-backdrop sales-voucher-preview-overlay" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={`modal wide sales-voucher-preview a4-document${landscape ? ' a4-landscape' : ''}`} role="dialog" aria-modal="true" aria-labelledby="voucher-preview-title">
        <div className="sales-voucher-preview-actions">
          <button type="button" disabled={!canPrint} onClick={() => window.print()}><Printer aria-hidden="true" /> Print</button>
          <button type="button" onClick={onClose}>Close</button>
          </div>
        <header className="a4-company-header">
          <div className="a4-company-identity">
            {companyDetails.logo
              ? <img className="a4-company-logo" src={companyDetails.logo} alt="" />
              : <div className="a4-company-logo a4-logo-mark">N</div>}
            <div>
              <strong>{companyDetails.name}</strong>
              {companyDetails.branch && <span>{companyDetails.branch}</span>}
              {companyDetails.address && <span>{companyDetails.address}</span>}
              <span>{[companyDetails.phone, companyDetails.email, companyDetails.website].filter(Boolean).join('  |  ')}</span>
              {companyDetails.taxId && <span>TIN: {companyDetails.taxId}</span>}
            </div>
          </div>
          <div className="a4-document-heading">
            <h2 id="voucher-preview-title">{title}</h2>
            <dl>
              <div><dt>Voucher No.</dt><dd>{voucherNumber || '—'}</dd></div>
              <div><dt>Date</dt><dd>{fields.find(field => /date/i.test(field.label))?.value || '—'}</dd></div>
            </dl>
          </div>
        </header>
        <dl className="sales-voucher-preview-details a4-document-information">
          {partyLabel && <div><dt>{partyLabel}</dt><dd>{partyName || '—'}</dd></div>}
          {fields.filter(field => !/voucher date|^date$/i.test(field.label)).map(field =>
            <div key={field.label}><dt>{field.label}</dt><dd>{field.value ?? '—'}</dd></div>
          )}
        </dl>
        {columns.length > 0 && <div className="table-wrap">
          <table className="a4-transaction-table">
            <thead><tr><th className="a4-row-number">No.</th>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
            <tbody>{lines.map((line, index) => <tr key={line.id || index}>
              <td className="a4-row-number">{index + 1}</td>
              {columns.map(column => <td key={column.key}>{column.render
                ? column.render(line)
                : line[column.key] ?? '—'}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
        {summaryRows.length > 0 && <dl className="a4-calculation-summary">
          {summaryRows.map(row => <div key={row.label} className={row.emphasized ? 'a4-summary-emphasized' : ''}>
            <dt>{row.label}</dt><dd>{row.value}</dd>
          </div>)}
        </dl>}
        <div className="a4-signature-section">
          {[['Prepared By', preparedBy], ['Checked By', checkedBy], ['Approved By', approvedBy], ['Received By', receivedBy]]
            .filter(([, value], index) => index === 0 || value)
            .map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || '—'}</strong></div>)}
        </div>
        <footer className="a4-document-footer">
          <span>{companyDetails.name}</span>
          <span>{[companyDetails.address, companyDetails.phone, companyDetails.email].filter(Boolean).join(' | ')}</span>
        </footer>
      </section>
      </div>
    </>
  );
}
