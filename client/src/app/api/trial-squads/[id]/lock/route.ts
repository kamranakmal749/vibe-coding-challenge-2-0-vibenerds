// client/src/app/api/trial-squads/[id]/lock/route.ts
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { bumpSync } from '@/lib/sync';

const TrialSquad = require('@/lib/models/TrialSquad');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/trial-squads/[id]/lock
 * Atomically locks a Trial Squad so its name, membership, and score snapshot become immutable.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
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
        { error: 'Trial squad is already locked' },
        { status: 409 }
      );
    }

    const locked = await TrialSquad.findOneAndUpdate(
      { _id: id, locked: false },
      { $set: { locked: true, lockedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!locked) {
      return NextResponse.json(
        { error: 'Trial squad is already locked' },
        { status: 409 }
      );
    }

    await bumpSync('trial-squad:locked');
    return NextResponse.json(locked);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
