import React from 'react';
import { useTranslation } from '../i18n';

export default function PlatformAdmin() {
  const { t } = useTranslation();

  return <div className="platform-admin">
    <div className="page-heading">
      <div>
        <p>{t('platformAdmin.workspace')}</p>
        <h1>{t('platformAdmin.title')}</h1>
      </div>
    </div>
    <section className="panel">
      <div className="empty">{t('platformAdmin.backendRequired')}</div>
    </section>
  </div>;
}
