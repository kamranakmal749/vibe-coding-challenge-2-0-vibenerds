// client/src/lib/trialSquadService.ts
import { enrichPlayersBatch } from './statsService';
import { sportRegex } from './utils/sport';
import { istDateString } from './ist';

const Player = require('./models/Player');
const TrialSquadAssignment = require('./models/TrialSquadAssignment');

export const TRIAL_SQUAD_SIZE = 5;

export interface RankedCandidate {
  player: string;
  playerId: string;
  name: string;
  sport: string;
  averageScore: number | null;
  attendanceRate: number;
  matchesPlayed: number;
  rank: number;
  status: 'in' | 'out';
  alreadyAssignedOnDate?: boolean;
}

/**
 * Computes the sport-specific average match score for a player from their enriched matchHistory.
 * - Uses ONLY completed, played, non-conflicted matches in the target sport.
 * - Returns null if the player has no valid scored matches in that sport.
 */
export function computeSportAverageScore(enrichedPlayer: any, targetSport: string): number | null {
  const normalizedTarget = (targetSport || '').trim().toLowerCase();
  if (!normalizedTarget) return null;

  const history = Array.isArray(enrichedPlayer?.matchHistory) ? enrichedPlayer.matchHistory : [];
  const validScoredMatches = history.filter((m: any) => {
    const mSport = (m.sport || '').trim().toLowerCase();
    return (
      mSport === normalizedTarget &&
      m.played === true &&
      !m.attendanceConflict &&
      m.score !== null &&
      m.score !== undefined &&
      Number.isFinite(Number(m.score))
    );
  });

  if (validScoredMatches.length === 0) {
    return null;
  }

  const total = validScoredMatches.reduce((acc: number, m: any) => acc + Number(m.score), 0);
  return Math.round((total / validScoredMatches.length) * 10) / 10;
}

/**
 * Pure ranking function for eligible Ready players:
 * - Highest sport-specific average first.
 * - Players without a valid average (null) rank last.
 * - Deterministic tie-breaking by name, playerId, then _id.
 * - Top 5 are marked 'in'; remaining eligible candidates are marked 'out'.
 */
export function rankTrialSquadCandidates(
  eligiblePlayers: Array<{
    _id: any;
    playerId?: string;
    username?: string;
    name: string;
    sport: string;
    attendanceRate?: number;
    matchesPlayed?: number;
    averageScore: number | null;
    alreadyAssignedOnDate?: boolean;
  }>
): { candidates: RankedCandidate[]; isShort: boolean } {
  const sorted = [...eligiblePlayers].sort((a, b) => {
    const aHasAvg = a.averageScore !== null && a.averageScore !== undefined && Number.isFinite(a.averageScore);
    const bHasAvg = b.averageScore !== null && b.averageScore !== undefined && Number.isFinite(b.averageScore);

    if (aHasAvg && !bHasAvg) return -1;
    if (!aHasAvg && bHasAvg) return 1;

    if (aHasAvg && bHasAvg && b.averageScore !== a.averageScore) {
      return (b.averageScore as number) - (a.averageScore as number);
    }

    const nameCmp = (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;

    const pidCmp = (a.playerId || a.username || '').localeCompare(b.playerId || b.username || '', 'en', {
      sensitivity: 'base',
    });
    if (pidCmp !== 0) return pidCmp;

    return String(a._id).localeCompare(String(b._id));
  });

  const candidates: RankedCandidate[] = sorted.map((p, idx) => ({
    player: String(p._id),
    playerId: p.playerId || p.username || '',
    name: p.name,
    sport: p.sport,
    averageScore: p.averageScore,
    attendanceRate: p.attendanceRate ?? 0,
    matchesPlayed: p.matchesPlayed ?? 0,
    rank: idx + 1,
    status: idx < TRIAL_SQUAD_SIZE ? 'in' : 'out',
    ...(p.alreadyAssignedOnDate !== undefined ? { alreadyAssignedOnDate: p.alreadyAssignedOnDate } : {}),
  }));

  const selectedCount = candidates.filter((c) => c.status === 'in').length;
  return {
    candidates,
    isShort: selectedCount < TRIAL_SQUAD_SIZE,
  };
}

/**
 * Normalizes a date input to an IST YYYY-MM-DD key.
 */
export function normalizeSquadDateKey(dateInput: string | Date): string {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim();
  }
  return istDateString(dateInput);
}

/**
 * Fetches and ranks all eligible Ready players for a sport (and optional coach) on a given dateKey.
 * Uses statsService.enrichPlayersBatch as the single source of truth for Ready status.
 */
export async function getEligibleRankedCandidates(options: {
  sport: string;
  dateKey: string;
  coachId?: string | null;
}) {
  const trimmedSport = (options.sport || '').trim();
  const query: any = { sport: sportRegex(trimmedSport) };
  if (options.coachId) {
    query.coach = options.coachId;
  }

  const players = await Player.find(query).lean();
  const enriched = await enrichPlayersBatch(players);

  // Only players who satisfy the existing Ready requirement (Attendance >= 75% AND Matches >= 2)
  const readyPlayers = enriched.filter((p: any) => Boolean(p.isReady));

  const readyIds = readyPlayers.map((p: any) => p._id);
  const existingAssignments = readyIds.length
    ? await TrialSquadAssignment.find({
        player: { $in: readyIds },
        dateKey: options.dateKey,
      })
        .select('player')
        .lean()
    : [];
  const assignedSet = new Set(existingAssignments.map((a: any) => String(a.player)));

  const withSportAvg = readyPlayers.map((p: any) => ({
    _id: p._id,
    playerId: p.playerId || p.username || '',
    username: p.username || p.playerId || '',
    name: p.name,
    sport: p.sport,
    attendanceRate: p.attendanceRate,
    matchesPlayed: p.matchesPlayed,
    averageScore: computeSportAverageScore(p, trimmedSport),
    alreadyAssignedOnDate: assignedSet.has(String(p._id)),
  }));

  return rankTrialSquadCandidates(withSportAvg);
}

/**
 * Projects a TrialSquad document according to the caller's role:
 * - 'admin' / 'coach': full squad with all ranked candidates.
 * - 'scout': squad metadata + selected ('in') Ready players and their averages only.
 * - 'player': only the squad metadata + that specific player's In/Out result and average; null if not in candidates.
 */
export function projectSquadForRole(
  squad: any,
  role: string,
  playerObjectId?: string | null,
  playerSportFallback?: { sport?: string; averageScore?: number | null }
) {
  const s = squad.toObject ? squad.toObject() : squad;
  const candidates = Array.isArray(s.candidates) ? s.candidates : [];

  if (role === 'scout') {
    const selectedPlayers = candidates.filter((c: any) => c.status === 'in');
    return {
      _id: s._id,
      name: s.name,
      sport: s.sport,
      date: s.date,
      dateKey: s.dateKey,
      isShort: Boolean(s.isShort),
      locked: Boolean(s.locked),
      lockedAt: s.lockedAt || null,
      createdAt: s.createdAt,
      selectedPlayers,
    };
  }

  if (role === 'player') {
    if (!playerObjectId) return null;
    const pidStr = String(playerObjectId);
    const mine = candidates.find((c: any) => String(c.player?._id || c.player) === pidStr);
    if (!mine) {
      const sameSport =
        playerSportFallback?.sport &&
        String(s.sport || '').trim().toLowerCase() === playerSportFallback.sport.trim().toLowerCase();
      if (!sameSport) return null;
      return {
        _id: s._id,
        name: s.name,
        sport: s.sport,
        date: s.date,
        dateKey: s.dateKey,
        isShort: Boolean(s.isShort),
        locked: Boolean(s.locked),
        myResult: {
          status: 'out',
          averageScore: playerSportFallback?.averageScore ?? null,
          rank: null,
        },
      };
    }

    return {
      _id: s._id,
      name: s.name,
      sport: s.sport,
      date: s.date,
      dateKey: s.dateKey,
      isShort: Boolean(s.isShort),
      locked: Boolean(s.locked),
      myResult: {
        status: mine.status,
        averageScore: mine.averageScore,
        rank: mine.rank,
      },
    };
  }

  // admin or coach
  return s;
}
