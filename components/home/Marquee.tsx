'use client';

import { BrandIcon } from './BrandIcon';
import { useI18n } from '../i18n/I18nProvider';
import { DEFAULT_LOCALE, MESSENGERS } from '../../lib/i18n/config';

export default function Marquee() {
  const { t, locale } = useI18n();
  const { marquee } = MESSENGERS[locale] ?? MESSENGERS[DEFAULT_LOCALE];
  return (
    <ul className="landing-channel-pills">
      {marquee.map(([name, color]) => (
        <li className="hx-ch" key={name}>
          <span style={{ color }}><BrandIcon name={name} size={19} /></span>
          {t(name)}
        </li>
      ))}
    </ul>
  );
}
