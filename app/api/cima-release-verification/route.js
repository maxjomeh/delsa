export const dynamic = 'force-dynamic';

export function GET() {
  const mode = (process.env.CIMA_AUTO_MODE || 'off').trim().toLowerCase();
  return Response.json({
    sha: process.env.VERCEL_GIT_COMMIT_SHA || null,
    autoModeOff: mode === 'off',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
