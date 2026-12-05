'use client';

import Link from '../i18n/Link';
import { useI18n } from '../i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import { GlassRim, LandingMenuButton } from './LandingGlass';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowUpLeft, Menu, Sparkles, X } from 'lucide-react';

const makeLinks = (t: (s: string) => string): { href: string; label: string; featured?: boolean }[] => [
  { href: '/builder', label: t('سایت‌ساز'), featured: true },
  { href: '#cima', label: 'CIMA · CRM' },
  { href: '#how', label: t('نحوهٔ کار') },
  { href: '#channels', label: t('کانال‌ها') },
  { href: '#apu', label: 'APU' },
  { href: '/store', label: t('فروشگاه') },
  { href: '/pricing', label: t('تعرفه') },
];

/** On the homepage hash links scroll in place; on other pages they point back to the homepage sections. */
const resolve = (href: string, home: boolean) => (href.startsWith('#') && !home ? '/' + href : href);

export default function HomeHeader({ home = true, liquid = false }: { home?: boolean; liquid?: boolean }) {
  const { t } = useI18n();
  const links = makeLinks(t);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const MenuControl = liquid ? LandingMenuButton : 'button';
  const [active, setActive] = useState('');

  useEffect(() => {
    if (!liquid) return;
    const sections = ['cima', 'how', 'channels', 'apu']
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    const observer = new IntersectionObserver((entries) => {
      const current = entries.find((entry) => entry.isIntersecting);
      if (current) setActive('#' + current.target.id);
      else setActive((previous) => entries.some((entry) => '#' + entry.target.id === previous) ? '' : previous);
    }, { rootMargin: '-24% 0px -65% 0px' });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [liquid]);

  useEffect(() => {
    if (!liquid || !open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      menu.current?.focus();
    }
    const desktop = window.matchMedia('(min-width: 1101px)');
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [liquid, open]);

  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.2 });
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 24));

  return (
    <>
      <header className="hx-header" data-scrolled={scrolled}>
        {liquid && <GlassRim />}
        <Link href="/" className="hx-brand" aria-label={liquid ? `DELSA · ${t('دلسا، خانه')}` : t('دلسا، خانه')}>
          <img src="/delsa-mark.svg" alt="" width={34} height={34} />
          DELSA
        </Link>
        <nav className="hx-nav" aria-label={t('منوی اصلی')}>
          {links.map((l) => (
            <Link key={l.href} href={resolve(l.href, home)} className={l.featured ? 'hx-nav-feature' : undefined} aria-current={liquid && active === l.href ? "location" : undefined}>
              {l.featured && <Sparkles size={16} aria-hidden="true" />}
              {l.label}
              {l.featured && !liquid && <em className="hx-new">{t('جدید')}</em>}
            </Link>
          ))}
        </nav>
        <div className="hx-header-actions">
          <Link className="hx-btn hx-btn-primary sm" href="/login"> {t('ورود به پنل')} <ArrowUpLeft size={16} />
          </Link>
          <MenuControl
            type="button"
            className="hx-menu-btn"
            ref={menu}
            aria-controls={liquid && open ? "landing-drawer" : undefined}
            aria-label={open ? t('بستن منو') : t('باز کردن منو')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </MenuControl>
        </div>
        <motion.span className="hx-progress" style={{ scaleX: progress }} aria-hidden="true" />
      </header>
      <AnimatePresence>
        {open && (
          <motion.nav
            className="hx-drawer"
            id={liquid ? "landing-drawer" : undefined}
            aria-label={t('منوی موبایل')}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: liquid && reduce ? 0 : 0.22 }}
          >
            {liquid && <GlassRim />}
            <div className={liquid ? "hx-drawer-links" : undefined} style={liquid ? undefined : { display: "contents" }}>
            {links.map((l) => (
              <Link key={l.href} href={resolve(l.href, home)} className={l.featured ? 'hx-nav-feature' : undefined} aria-current={liquid && active === l.href ? "location" : undefined} onClick={() => setOpen(false)}>
                {l.featured && <Sparkles size={18} aria-hidden="true" />}
                {l.label}
                {l.featured && !liquid && <em className="hx-new">{t('جدید')}</em>}
              </Link>
            ))}
            </div>
            <Link className="hx-btn hx-btn-primary" href="/login" onClick={() => setOpen(false)}> {t('ورود به پنل')} <ArrowUpLeft size={16} />
            </Link>
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}
