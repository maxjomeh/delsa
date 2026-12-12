'use client';

import { BrandIcon } from './BrandIcon';
import { useI18n } from '../i18n/I18nProvider';
import { DEFAULT_LOCALE, MESSENGERS } from '../../lib/i18n/config';
import { GlassRim } from './LandingGlass';

export default function ChannelOrbit() {
  const { t, locale } = useI18n();
  const { outer, inner } = MESSENGERS[locale] ?? MESSENGERS[DEFAULT_LOCALE];
  const channels = [...outer, ...inner];
  return (
    <div className="landing-orbit" aria-hidden="true">
      <div className="landing-orbit-lens"><GlassRim /><img src="/delsa-mark.svg" width={76} height={76} alt="" /></div>
      <ul className="landing-orbit-platforms">
        {channels.map((name, index) => {
          const angle = (index / channels.length) * Math.PI * 2 - Math.PI / 2;
          const style = { insetInlineStart: `${50 + 34 * Math.cos(angle)}%`, top: `${50 + 36 * Math.sin(angle)}%` };
          return <li key={name} style={style}><BrandIcon name={name} size={22} />{t(name)}</li>;
        })}
      </ul>
    </div>
  );
}
