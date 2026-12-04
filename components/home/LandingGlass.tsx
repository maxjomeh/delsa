'use client';

import type { ReactNode } from 'react';
import { Button, Glass } from 'glisse';
import { MessageCircle } from 'lucide-react';
import Link from '../i18n/Link';

export function GlassRim() {
  return <Glass variant="regular" className="landing-glass-rim" aria-hidden="true" />;
}

export function LandingLink({ href, primary, children }: {
  href: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="landing-link" data-primary={primary || undefined}>
      {!primary && <GlassRim />}
      <span>{children}</span>
    </Link>
  );
}

export function ConsultationButton({ children }: { children: ReactNode }) {
  return (
    <Button
      className="landing-consultation"
      size="lg"
      icon={<MessageCircle aria-hidden="true" />}
      onClick={() => window.dispatchEvent(new Event('delsa:open-chat'))}
    >
      {children}
    </Button>
  );
}
