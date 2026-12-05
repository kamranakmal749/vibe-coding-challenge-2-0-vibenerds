// client/src/app/api/trial-squads/candidates/route.ts
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { getEligibleRankedCandidates, normalizeSquadDateKey } from '@/lib/trialSquadService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/trial-squads/candidates?sport=Football&date=2026-12-05
 * Returns all eligible Ready players for the selected sport and date,
 * ranked by sport-specific average match score.
 */
export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'coach']);
    if (auth.errorResponse) return auth.errorResponse;

    await connectToDatabase();

    const url = new URL(req.url);
    const sport = (url.searchParams.get('sport') || '').trim();
    const rawDate = (url.searchParams.get('date') || '').trim();

    if (!sport) {
      return NextResponse.json({ error: 'sport query parameter is required' }, { status: 400 });
    }
    if (!rawDate) {
      return NextResponse.json({ error: 'date query parameter is required' }, { status: 400 });
    }

    const dateKey = normalizeSquadDateKey(rawDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return NextResponse.json({ error: 'Invalid date provided' }, { status: 400 });
    }

    const coachId = auth.user.role === 'coach' ? auth.user.id : url.searchParams.get('coachId');
    const { candidates, isShort } = await getEligibleRankedCandidates({
      sport,
      dateKey,
      coachId,
    });

    return NextResponse.json({
      sport,
      dateKey,
      isShort,
      totalEligible: candidates.length,
      selectedCount: candidates.filter((c) => c.status === 'in').length,
      candidates,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to load candidates' }, { status: 500 });
  }
}
