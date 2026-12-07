import React, { useMemo, useState } from 'react';
import { getData, updateData } from '../services/storage';
import { ethiopianMonths, gregorianToEthiopian } from '../utils/calendar';
import { useTranslation } from '../i18n';

export default function CalendarPage() {
  const { t, locale, formatNumber } = useTranslation();
  const data = getData();
  const [mode, setMode] = useState(data.settings?.calendarMode || 'both');
  const [cursor, setCursor] = useState(new Date());
  const year = cursor.getFullYear(), month = cursor.getMonth();
  const today = new Date();
  const gregorianName = cursor.toLocaleString(locale,{month:'long'});
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const first = new Date(year, month, 1).getDay();
  const cells = Array.from({length: 42}, (_, i) => i-first+1);
  const changeMode = next => { setMode(next); updateData('settings', { ...(data.settings || {}), calendarMode: next }); };

  return (
    <div>
      <div className="page-heading"><div><p>{t('calendar.time')}</p><h1>{t('calendar.title')}</h1></div><div className="segment"><button className={mode==='gc'?'active':''} onClick={() => changeMode('gc')}>{t('calendar.gregorian')}</button><button className={mode==='ec'?'active':''} onClick={() => changeMode('ec')}>{t('calendar.ethiopian')}</button><button className={mode==='both'?'active':''} onClick={() => changeMode('both')}>{t('calendar.both')}</button></div></div>
      <section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <button onClick={() => setCursor(new Date(year-1,month,1))}>‹‹</button><button onClick={() => setCursor(new Date(year,month-1,1))}>‹</button>
          <select value={month} onChange={e => setCursor(new Date(year,Number(e.target.value),1))}>{Array.from({length:12},(_,i)=><option value={i} key={i}>{new Date(year,i,1).toLocaleString(locale,{month:'long'})}</option>)}</select>
          <select value={year} onChange={e => setCursor(new Date(Number(e.target.value),month,1))}>{Array.from({length:21},(_,i)=><option key={i} value={year-10+i}>{year-10+i}</option>)}</select>
          <button onClick={() => setCursor(new Date(year,month+1,1))}>›</button><button onClick={() => setCursor(new Date(year+1,month,1))}>››</button>
          <button className="today-button" onClick={() => setCursor(new Date())}>{t('calendar.today')}</button>
        </div>
        <div className="calendar-grid">
          {Array.from({length:7},(_,i)=>new Date(2023,0,1+i)).map(day => {
            const label = new Intl.DateTimeFormat(locale,{weekday:'short'}).format(day);
            return <b key={label}>{label}</b>;
          })}
          {cells.map((day,i) => {
            if (day < 1 || day > daysInMonth) return <div className="day outside" key={i}></div>;
            const g = new Date(year,month,day); const ec = gregorianToEthiopian(g);
            const current = g.toDateString() === today.toDateString();
            return <div className={`day ${current?'today':''}`} key={i}><strong>{formatNumber(day)}</strong>{(mode==='gc'||mode==='both') && <small>{gregorianName.slice(0,3)} {formatNumber(day)}</small>} {(mode==='ec'||mode==='both') && <em>{formatNumber(ec.day)} {ethiopianMonths[ec.month-1]} {formatNumber(ec.year)}</em>}</div>
          })}
        </div>
      </section>
    </div>
  );
}
