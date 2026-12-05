// client/src/app/api/trial-squads/route.ts
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { bumpSync } from '@/lib/sync';
import { resolveCoachId } from '@/lib/utils/coach';
import { istDateTime } from '@/lib/ist';
import {
  computeSportAverageScore,
  getEligibleRankedCandidates,
  normalizeSquadDateKey,
  projectSquadForRole,
} from '@/lib/trialSquadService';
import { enrichPlayer } from '@/lib/statsService';

const Player = require('@/lib/models/Player');
const TrialSquad = require('@/lib/models/TrialSquad');
const TrialSquadAssignment = require('@/lib/models/TrialSquadAssignment');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/trial-squads
 * Role-isolated list of Trial Squads:
 * - coach: own squads (full candidate list)
 * - admin: all squads (full candidate list)
 * - scout: all squads (selected Ready players + averages only)
 * - player: only squads containing this player, stripped of all other players' data
 */
export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'coach', 'scout', 'player']);
    if (auth.errorResponse) return auth.errorResponse;

    await connectToDatabase();

    let filter: any = {};
    let playerFallback: { sport?: string; averageScore?: number | null } | undefined;

    if (auth.user.role === 'coach') {
      filter = { coach: auth.user.id };
    } else if (auth.user.role === 'player') {
      if (!auth.user.playerId) return NextResponse.json([]);
      const playerDoc = await Player.findById(auth.user.playerId);
      if (playerDoc) {
        const enriched = await enrichPlayer(playerDoc);
        const pSport = (playerDoc.sport || '').trim();
        playerFallback = {
          sport: pSport,
          averageScore: computeSportAverageScore(enriched, pSport),
        };
        filter = {
          $or: [
            { 'candidates.player': auth.user.playerId },
            ...(pSport ? [{ sportNormalized: pSport.toLowerCase() }] : []),
          ],
        };
      } else {
        filter = { 'candidates.player': auth.user.playerId };
      }
    }

    const squads = await TrialSquad.find(filter).sort({ dateKey: -1, createdAt: -1 }).lean();

    const projected = squads
      .map((s: any) => projectSquadForRole(s, auth.user.role, auth.user.playerId, playerFallback))
      .filter(Boolean);

    return NextResponse.json(projected, {
      headers: {
        'Cache-Control': 'private, max-age=15, stale-while-revalidate=30',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch trial squads' }, { status: 500 });
  }
}

/**
 * POST /api/trial-squads
 * Creates a Trial Squad for (sport, date) using backend-computed Ready eligibility and ranking.
 * Enforces one squad per player per date across all sports via TrialSquadAssignment unique index.
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'coach']);
    if (auth.errorResponse) return auth.errorResponse;

    await connectToDatabase();

    const body = await req.json().catch(() => ({}));
    const sport = typeof body.sport === 'string' ? body.sport.trim() : '';
    const rawDate = body.date;
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';

    if (!sport || !rawDate) {
      return NextResponse.json({ error: 'sport and date are required' }, { status: 400 });
    }

    const dateKey = normalizeSquadDateKey(rawDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return NextResponse.json({ error: 'Invalid date provided' }, { status: 400 });
    }

    const coachId = await resolveCoachId({ user: auth.user }, body.coachId);
    if (!coachId) {
      return NextResponse.json({ error: 'No coach account is available' }, { status: 400 });
    }

    // Always compute eligible Ready candidates & ranking on the backend
    const { candidates, isShort } = await getEligibleRankedCandidates({
      sport,
      dateKey,
      coachId: auth.user.role === 'coach' ? auth.user.id : coachId,
    });

    if (candidates.length === 0) {
      return NextResponse.json(
        { error: `No eligible Ready players found for ${sport} on ${dateKey}` },
        { status: 400 }
      );
    }

    const selectedCandidates = candidates.filter((c) => c.status === 'in');
    const selectedPlayerIds = selectedCandidates.map((c) => c.player);

    // Pre-check existing assignments on this date across all sports
    const conflicts = await TrialSquadAssignment.find({
      player: { $in: selectedPlayerIds },
      dateKey,
    })
      .select('player sport')
      .lean();

    if (conflicts.length > 0) {
      const conflictIds = new Set(conflicts.map((c: any) => String(c.player)));
      const conflictNames = selectedCandidates
        .filter((c) => conflictIds.has(c.player))
        .map((c) => c.name);
      return NextResponse.json(
        {
          error: `Player(s) already assigned to a Trial Squad on ${dateKey}: ${conflictNames.join(', ')}`,
          conflictingPlayerIds: Array.from(conflictIds),
        },
        { status: 409 }
      );
    }

    const squadName = rawName || `${sport} Trial Squad (${dateKey})`;
    const squadDate = istDateTime(dateKey, '10:00:00');

    const createdSquad = await TrialSquad.create({
      name: squadName,
      sport,
      sportNormalized: sport.toLowerCase(),
      date: squadDate,
      dateKey,
      coach: coachId,
      candidates: candidates.map(({ alreadyAssignedOnDate, ...c }) => c),
      selectedPlayerIds,
      isShort,
      locked: false,
      lockedAt: null,
    });

    // Atomically claim (player, dateKey) slots; rollback squad if a concurrent request won the race
    try {
      const assignmentDocs = selectedPlayerIds.map((pid) => ({
        player: pid,
        dateKey,
        squad: createdSquad._id,
        sport,
      }));
      await TrialSquadAssignment.insertMany(assignmentDocs, { ordered: true });
    } catch (assignErr: any) {
      await TrialSquadAssignment.deleteMany({ squad: createdSquad._id }).catch(() => {});
      await TrialSquad.findByIdAndDelete(createdSquad._id).catch(() => {});

      if (assignErr?.code === 11000) {
        return NextResponse.json(
          {
            error: `One or more selected players are already assigned to a Trial Squad on ${dateKey}`,
          },
          { status: 409 }
        );
      }
      throw assignErr;
    }

    await bumpSync('trial-squad:created');
    return NextResponse.json(createdSquad, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create trial squad' }, { status: 400 });
  }
}
