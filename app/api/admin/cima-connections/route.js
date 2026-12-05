import {createClient} from '../../../../lib/supabase/server';
import {serverDatabase} from '../../../../lib/crm/instagram';
import {profileIdValid,publicAccount,zernioConfigured,zernioRequest} from '../../../../lib/crm/zernio.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request) {
  const db = await createClient();
  const {data:{user}} = await db.auth.getUser();
  if (!user) return json({error:'ورود مدیر لازم است.'},401);
  const admin = await db.from('profiles').select('role').eq('id',user.id).maybeSingle();
  if (admin.error || admin.data?.role !== 'admin') return json({error:'دسترسی مدیر لازم است.'},403);

  const id = new URL(request.url).searchParams.get('customerId') ?? '';
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    return json({error:'مشتری نامعتبر است.'},400);
  }
  try {
    const {data,error} = await serverDatabase().from('crm_zernio_profiles')
      .select('profile_id').eq('tenant_id',id).maybeSingle();
    if (error) throw error;
    if (!data) return json({accounts:[]});
    if (!zernioConfigured() || !profileIdValid(data.profile_id)) throw Error('Unavailable');
    const result = await zernioRequest('GET','/v1/accounts',{query:{profileId:data.profile_id}});
    if (!Array.isArray(result.accounts)) throw Error('Invalid accounts');
    const accounts = result.accounts.map(account => publicAccount(account,data.profile_id))
      .filter(Boolean).map(({id,platform,connected,needsReconnect})=>({id,platform,connected,needsReconnect}));
    return json({accounts});
  } catch {
    return json({error:'وضعیت اتصال پیام‌رسان‌ها در دسترس نیست.'},503);
  }
}
