// client/src/app/api/trial-squads/[id]/members/route.ts
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { bumpSync } from '@/lib/sync';
import { getEligibleRankedCandidates, TRIAL_SQUAD_SIZE } from '@/lib/trialSquadService';

const TrialSquad = require('@/lib/models/TrialSquad');
const TrialSquadAssignment = require('@/lib/models/TrialSquadAssignment');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PATCH /api/trial-squads/[id]/members
 * Updates selected players for an UNLOCKED Trial Squad.
 * - Rejects locked squads with 409 Conflict.
 * - Revalidates all selected players against authoritative Ready eligibility for squad.sport.
 * - Enforces min(5, eligibleCount) selection size.
 * - Enforces one squad per player per dateKey across all sports (excluding this squad's own assignments).
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'coach']);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid squad ID' }, { status: 400 });
    }

    await connectToDatabase();
    const squad = await TrialSquad.findById(id);
    if (!squad) {
      return NextResponse.json({ error: 'Trial squad not found' }, { status: 404 });
    }

    if (auth.user.role === 'coach' && String(squad.coach) !== String(auth.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (squad.locked) {
      return NextResponse.json(
        { error: 'Trial squad is locked and membership cannot be modified' },
        { status: 409 }
      );
    }

    const body = await req.json().catch(() => ({}));
    if (!Array.isArray(body.selectedPlayerIds)) {
      return NextResponse.json({ error: 'selectedPlayerIds array is required' }, { status: 400 });
    }

    const uniqueIds: string[] = Array.from(
      new Set<string>(body.selectedPlayerIds.map((pid: any) => String(pid?._id || pid)).filter(Boolean))
    );

    const { candidates: rankedCandidates } = await getEligibleRankedCandidates({
      sport: squad.sport,
      dateKey: squad.dateKey,
      coachId: String(squad.coach),
    });

    const eligibleSet = new Set(rankedCandidates.map((c) => c.player));
    const invalidIds = uniqueIds.filter((pid) => !eligibleSet.has(pid));
    if (invalidIds.length > 0) {
      return NextResponse.json(
        {
          error: 'One or more players are not eligible Ready candidates for this sport',
          invalidPlayerIds: invalidIds,
        },
        { status: 422 }
      );
    }

    const requiredCount = Math.min(TRIAL_SQUAD_SIZE, rankedCandidates.length);
    if (uniqueIds.length !== requiredCount) {
      return NextResponse.json(
        {
          error: `Exactly ${requiredCount} Ready player(s) must be selected for this squad`,
        },
        { status: 400 }
      );
    }

    // Check same-date assignments in OTHER squads across all sports
    const conflicts = await TrialSquadAssignment.find({
      player: { $in: uniqueIds },
      dateKey: squad.dateKey,
      squad: { $ne: squad._id },
    })
      .select('player sport')
      .lean();

    if (conflicts.length > 0) {
      return NextResponse.json(
        {
          error: `One or more selected players are already assigned to another Trial Squad on ${squad.dateKey}`,
          conflictingPlayerIds: conflicts.map((c: any) => String(c.player)),
        },
        { status: 409 }
      );
    }

    const selectedSet = new Set(uniqueIds);
    const updatedCandidates = rankedCandidates.map(({ alreadyAssignedOnDate, ...c }) => ({
      ...c,
      status: selectedSet.has(c.player) ? ('in' as const) : ('out' as const),
    }));
    const isShort = uniqueIds.length < TRIAL_SQUAD_SIZE;

    const previousAssignments = await TrialSquadAssignment.find({ squad: squad._id }).lean();

    const updatedSquad = await TrialSquad.findOneAndUpdate(
      { _id: squad._id, locked: false },
      {
        $set: {
          candidates: updatedCandidates,
          selectedPlayerIds: uniqueIds,
          isShort,
        },
      },
      { returnDocument: 'after' }
    );

    if (!updatedSquad) {
      return NextResponse.json(
        { error: 'Trial squad is locked and membership cannot be modified' },
        { status: 409 }
      );
    }

    try {
      await TrialSquadAssignment.deleteMany({ squad: squad._id });
      if (uniqueIds.length > 0) {
        await TrialSquadAssignment.insertMany(
          uniqueIds.map((pid) => ({
            player: pid,
            dateKey: squad.dateKey,
            squad: squad._id,
            sport: squad.sport,
          })),
          { ordered: true }
        );
      }
    } catch (assignErr: any) {
      // Restore previous assignments on failure
      await TrialSquadAssignment.deleteMany({ squad: squad._id }).catch(() => {});
      if (previousAssignments.length > 0) {
        await TrialSquadAssignment.insertMany(
          previousAssignments.map((a: any) => ({
            player: a.player,
            dateKey: a.dateKey,
            squad: a.squad,
            sport: a.sport,
          }))
        ).catch(() => {});
      }
      if (assignErr?.code === 11000) {
        return NextResponse.json(
          { error: `One or more selected players are already assigned to another Trial Squad on ${squad.dateKey}` },
          { status: 409 }
        );
      }
      throw assignErr;
    }

    await bumpSync('trial-squad:updated');
    return NextResponse.json(updatedSquad);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update squad membership' }, { status: 500 });
  }
}
