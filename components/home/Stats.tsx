'use client';

import { ContactRound, Layers3, MessagesSquare } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

export default function Stats() {
  const { t, intl } = useI18n();
  const format = new Intl.NumberFormat(intl);
  const items = [
    [MessagesSquare, 7, t('کانال پیام‌رسان در یک پنل')],
    [Layers3, 3, t('گام از پرسش محصول تا کد رهگیری')],
    [ContactRound, 1, t('پروندهٔ یکپارچه برای هر مشتری')],
  ] as const;

  return (
    <dl className="hx-stats">
      {items.map(([Icon, count, label]) => (
        <div className="hx-stat" key={count}>
          <dt><Icon size={20} aria-hidden="true" />{label}</dt>
          <dd className="hx-grad">{format.format(count)}</dd>
        </div>
      ))}
    </dl>
  );
}
