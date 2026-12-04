'use client';

import { useI18n } from '../i18n/I18nProvider';

export default function Stats() {
  const { t, intl } = useI18n();
  const format = new Intl.NumberFormat(intl);
  const items = [
    [7, t('کانال پیام‌رسان در یک پنل')],
    [3, t('گام از پرسش محصول تا کد رهگیری')],
    [1, t('پروندهٔ یکپارچه برای هر مشتری')],
  ] as const;

  return (
    <div className="hx-stats">
      {items.map(([count, label]) => (
        <div className="hx-stat" key={count}>
          <b className="hx-grad">{format.format(count)}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
