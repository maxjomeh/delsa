'use client';

import { Check, CreditCard, Flag, Layers3, MessageCircle, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import AnimatedCimaInbox from '../AnimatedCimaInbox';
import { BrandName } from './BrandIcon';
import { ConsultationButton, GlassRim, LandingLink } from './LandingGlass';

export default function Hero() {
  const { t } = useI18n();

  return (
    <section className="hx-hero" aria-labelledby="hx-title">
      <div className="landing-horizon" aria-hidden="true">
        <i /><i /><i />
      </div>
      <div className="hx-wrap hx-hero-inner">
        <div className="hx-copy">
          <span className="hx-eyebrow">{t('DELSA / CIMA · CRM هوشمند')}</span>
          <h1 id="hx-title" className="hx-h1">
            {t('از اولین پیام')}<br />
            <span className="hx-grad">{t('تا فروش موفق.')}</span>
          </h1>
          <p className="hx-lead">{t('مکالمه‌های مشتری را به فروش تبدیل کن؛ از پاسخ‌گویی و انتخاب محصول تا ثبت سفارش و پیگیری، در یک پنل یکپارچه.')}</p>
          <div className="hx-actions">
            <LandingLink href="/signup" primary>{t('شروع با CIMA')}</LandingLink>
            <ConsultationButton>{t('دریافت مشاوره')}</ConsultationButton>
          </div>
          <div className="hx-chips">
            <span><MessageCircle size={16} aria-hidden="true" /> {t('مدیریت پیام‌ها')}</span>
            <span><Layers3 size={16} aria-hidden="true" /> {t('سبد خرید و سفارش')}</span>
            <span><ShieldCheck size={16} aria-hidden="true" /> {t('نظارت انسانی')}</span>
          </div>
        </div>

        <figure className="hx-stage">
          <div className="landing-inbox-stage">
          <div className="landing-stage-light" aria-hidden="true" />
            <div className="hx-device" aria-label={t('نمونهٔ نمایشی صندوق ورودی CIMA')}>
              <AnimatedCimaInbox keyboardScroll />
            </div>
            <div className="hx-chip a" aria-hidden="true">
              <GlassRim />
              <span className="ic"><Check size={18} /></span>
              <span><b>{t('سفارش ۴۸۳۱ ثبت شد')}</b><small>{t('از گفت‌وگوی')} <BrandName name={t('اینستاگرام')} size={15} /></small></span>
            </div>
            <div className="hx-chip b" aria-hidden="true">
              <GlassRim />
              <span className="ic"><Flag size={17} /></span>
              <span><b>{t('نیازمند بررسی انسانی')}</b><small>{t('تأیید پیش از پاسخ نهایی')}</small></span>
            </div>
            <div className="hx-chip c" aria-hidden="true">
              <GlassRim />
              <span className="ic"><CreditCard size={17} /></span>
              <span><b>{t('فیش به سفارش وصل شد')}</b><small>{t('پیگیری پرداخت')}</small></span>
            </div>
          </div>
          <figcaption className="hx-demo-note">{t('نمونهٔ نمایشی از رابط CIMA؛ مکالمه‌ها واقعی نیستند.')}</figcaption>
        </figure>
      </div>
    </section>
  );
}
