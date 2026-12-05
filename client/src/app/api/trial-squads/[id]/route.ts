// client/src/app/api/trial-squads/[id]/route.ts
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { bumpSync } from '@/lib/sync';
import { projectSquadForRole } from '@/lib/trialSquadService';

const TrialSquad = require('@/lib/models/TrialSquad');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/trial-squads/[id]
 */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'coach', 'scout', 'player']);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid squad ID' }, { status: 400 });
    }

    await connectToDatabase();
    const squad = await TrialSquad.findById(id).lean();
    if (!squad) {
      return NextResponse.json({ error: 'Trial squad not found' }, { status: 404 });
    }

    if (auth.user.role === 'coach' && String(squad.coach) !== String(auth.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const projected = projectSquadForRole(squad, auth.user.role, auth.user.playerId);
    if (!projected) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(projected);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

/**
 * PATCH /api/trial-squads/[id]
 * Renames an unlocked Trial Squad. Rejects any edits once locked (409 Conflict).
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
    const existing = await TrialSquad.findById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Trial squad not found' }, { status: 404 });
    }

    if (auth.user.role === 'coach' && String(existing.coach) !== String(auth.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (existing.locked) {
      return NextResponse.json(
        { error: 'Trial squad is locked and cannot be modified' },
        { status: 409 }
      );
    }

    const body = await req.json().catch(() => ({}));

    // Reject attempts to directly mutate membership, ranking, or score snapshots
    if (
      body.candidates !== undefined ||
      body.selectedPlayerIds !== undefined ||
      body.selectedPlayers !== undefined ||
      body.sport !== undefined ||
      body.date !== undefined ||
      body.dateKey !== undefined
    ) {
      return NextResponse.json(
        { error: 'Squad membership, ranking, sport, and date cannot be modified directly' },
        { status: 400 }
      );
    }

    const newName = typeof body.name === 'string' ? body.name.trim() : '';
    if (!newName) {
      return NextResponse.json({ error: 'Squad name is required' }, { status: 400 });
    }

    const updated = await TrialSquad.findOneAndUpdate(
      { _id: id, locked: false },
      { $set: { name: newName } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return NextResponse.json(
        { error: 'Trial squad is locked and cannot be modified' },
        { status: 409 }
      );
    }

    await bumpSync('trial-squad:updated');
    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
