import { notFound } from 'next/navigation';
import ApuBookstoreSetupPreview from '../../components/ApuBookstoreSetupPreview';

export const dynamic = 'force-dynamic';

export default function Page() {
  if (process.env.VERCEL_ENV !== 'preview') notFound();
  return <main className="customer-main" dir="rtl" style={{maxWidth:760,margin:'2rem auto',padding:'1rem'}}>
    <h1>پیش‌نمایش فرم راه‌اندازی APU</h1>
    <p>این صفحه آزمایشی است. انتخاب‌ها فقط تا وقتی این صفحه باز است می‌مانند؛ هیچ حساب یا فروشگاهی تغییر نمی‌کند.</p>
    <ApuBookstoreSetupPreview/>
  </main>;
}
