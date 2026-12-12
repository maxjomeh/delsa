'use client';

import { CreditCard, MessagesSquare, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

export default function Steps() {
  const { t, intl } = useI18n();
  const format = new Intl.NumberFormat(intl);
  const steps = [
    {
      icon: MessagesSquare,
      title: t('نیاز مشتری را از گفت‌وگو بفهم'),
      copy: t('هوش مصنوعی دلسا منظور مشتری و زمینهٔ مکالمه را دنبال می‌کند؛ حتی وقتی انتخاب محصول در چند پیام شکل می‌گیرد.'),
      tag: t('فهم گفت‌وگو'),
    },
    {
      icon: ShoppingBag,
      title: t('انتخاب را به سفارش تبدیل کن'),
      copy: t('محصول، رنگ، سایز و تعداد در سبد خرید جمع می‌شوند و اطلاعات لازم برای ثبت سفارش دریافت می‌شود.'),
      tag: t('سبد و سفارش'),
    },
    {
      icon: CreditCard,
      title: t('پرداخت تا ارسال را پیگیری کن'),
      copy: t('پرداخت، وضعیت سفارش و کد رهگیری به همان گفت‌وگو و پروندهٔ مشتری متصل می‌مانند.'),
      tag: t('پرداخت و رهگیری'),
    },
  ];

  return (
    <>
      <ol className="landing-timeline">
        {steps.map(({ icon: Icon, title, copy, tag }, index) => (
          <li className="hx-step" key={title}>
            <span className="landing-step-icon" aria-hidden="true"><Icon size={22} />{format.format(index + 1)}</span>
            <span className="hx-step-tag">{tag}</span>
            <h3>{title}</h3>
            <p>{copy}</p>
          </li>
        ))}
      </ol>
      <p className="hx-trust"><ShieldCheck size={17} aria-hidden="true" /> {t('هرجا تصمیم یا بررسی صاحب کسب‌وکار لازم باشد، گفت‌وگو از پنل برای رسیدگی انسانی در دسترس است.')}</p>
    </>
  );
}
