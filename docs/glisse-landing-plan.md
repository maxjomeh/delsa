# Landing page Liquid Glass redesign

Scope: public homepage only; preserve existing localized copy, URLs, signup/login/pricing links, consultation event, CIMA demo and section anchors. No CRM, auth, database or production changes.

## Source audit
- `app/(main)/page.tsx`: server-rendered localized homepage composition, `.hx` wrapper, CIMA/APU, FAQ and CTA.
- `components/home/HomeHeader.tsx`: shared client navigation, scroll progress and mobile drawer; also used outside homepage, so opt in explicitly rather than changing all callers.
- `components/home/Hero.tsx`: client Motion/GSAP animations, reduced-motion handling, localized signup link and `delsa:open-chat` event.
- `app/home.css`: existing homepage styling entry point; inspect cascade before changing it.
- Delsa React 19.2 / Next 16.3.6; Glisse source package 1.0.2 declares React and React DOM >=18. Verify published version, SSR/hydration, CSS scope and license before installing.

## Implementation sequence
1. Follow AGENTS.md: install dependencies and read relevant bundled Next.js documentation before writing application code. Read upstream Glisse agent skill and component docs.
2. Pin verified Glisse release; test client boundary and style imports. Preserve localized Link semantics (no nested interactive elements).
3. Add homepage-only opt-in styling and Glisse controls for navigation and hero actions. Keep brand and Persian typography. Use glass selectively over decorative backgrounds; keep text-heavy areas readable.
4. Extend to cards, FAQ and final CTA only after first preview review. Preserve existing behavior and content.
5. Run build, i18n checks and existing tests; verify desktop/mobile RTL, keyboard focus, contrast, reduced motion, fallback without backdrop filters, hydration and performance. Check signup/login/pricing links, anchors, consultation event and mobile menu. Check shared header on non-home routes for regressions.
6. Review isolated preview before merging or production deployment.

Status: preliminary source audit only; no runtime validation or application changes yet.
