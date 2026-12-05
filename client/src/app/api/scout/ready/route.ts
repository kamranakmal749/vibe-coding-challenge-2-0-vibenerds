// client/src/app/api/scout/ready/route.ts
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { enrichPlayersBatch } from '@/lib/statsService';

const Player = require('@/lib/models/Player');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const auth = await authenticateRequest(req, ['admin', 'scout']);
    if (auth.errorResponse) return auth.errorResponse;

    await connectToDatabase();

    const allPlayers = await Player.find().populate('coach', 'name').lean();
    const enriched = await enrichPlayersBatch(allPlayers);
    const readyPlayers = enriched.filter((p: any) => p.isReady);

    return NextResponse.json(readyPlayers, {
      headers: {
        'Cache-Control': 'private, max-age=15, stale-while-revalidate=30',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

