# CIMA Phase 2 — browser release acceptance

PR #57. Never alter live customer data or send messages to verify these features.

## Preview-only read-only fixture

Open `/cima-qa/phase2` on the **exact Vercel preview deployment for the current PR head SHA**. This route returns 404 on an ordinary production build. It contains four synthetic profiles, cannot write records, and makes no Supabase or Zernio requests.

| Profile | Expected |
| --- | --- |
| آزمایشی ۱ — اطلاعات تأییدشده | Confirmed memory **رنگ مورد علاقه: آبی**, source quote **رنگ آبی می‌خواهم**. Conversation overview has inbound and outbound, status last outbound. |
| آزمایشی ۲ — اصلاح پیشنهادی | Existing **سایز مورد نیاز: ۴۲** remains, proposed **۴۳** shown separately under review, with source quote. Latest message needs review. |
| آزمایشی ۳ — اطلاعات تکمیلی | Optional question **چه سایزی مناسب شماست؟** shown, incoming message needs review. |
| آزمایشی ۴ — عدم تماس | Opt-out badge and blocked next action. No missing-information suggestion, no unanswered-message alert, excluded from **پیگیری** and **منتظر پاسخ** filters despite inbound message and scheduled task. |

## Browser checks

1. Desktop: open all four synthetic profiles and capture status, relevant memory cards, and follow-up output.
2. **Mobile, 390x844 and 430x932**: select each customer from list; detail and insights appear; back button returns list; no horizontal clipping of memory cards. Check dark and light mode and RTL.
3. Test filter `منتظر پاسخ`: profiles ۲ and ۳ included; opt-out profile ۴ excluded; previously answered profile ۱ excluded.
4. Test `پیگیری`: opt-out profile ۴ excluded even though it has a scheduled task.
5. The fixture has no add/edit/note/send/advance-lead actions and no history-sync operation. Confirm no write requests and no outbound customer messages.
6. Confirm the real authenticated CRM still renders existing customer profiles, conversation overview, Persian RTL, dark/light, and does not expose synthetic fixture records.
7. Production verification: `https://www.delsaai.ir/cima-qa/phase2` must be 404 after release. Automatic customer replies remain disabled.

## Release gate

- Exact PR head: all relevant CI checks and Vercel preview ready.
- Both browser suites: authenticated real CRM (read-only checks) and all four synthetic scenarios, including **mobile**.
- Any failure or uncertain result: **hold release**, report evidence, fix and recheck.
- Once passed, perform the protected staged-production deployment flow and live smoke check; never claim deployment before live SHA verified.

Fixture scenarios validate presentation and logic, **not** production tenant isolation or the accuracy of real historical data. Those require separate authenticated/real-data validation.
