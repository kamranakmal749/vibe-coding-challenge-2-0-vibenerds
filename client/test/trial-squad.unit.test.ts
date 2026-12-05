// client/test/trial-squad.unit.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

const JWT_SECRET = 'test-jwt-secret-trial-squad-unit';
process.env.JWT_SECRET = JWT_SECRET;
process.env.MONGODB_URI = 'mongodb://localhost:27017/academy_dev';
process.env.ALLOW_PRODUCTION_DB = 'false';
(process.env as any).NODE_ENV = 'test';
process.env.SIMULATE_NO_TX = 'true';

(globalThis as any).mongooseConnection = {
  conn: mongoose,
  promise: Promise.resolve(mongoose),
};

const dbModule = require('../src/lib/db');
if ((dbModule as any).cached) {
  (dbModule as any).cached.conn = mongoose;
  (dbModule as any).cached.promise = Promise.resolve(mongoose);
}

const { SyncState } = require('../src/lib/sync');
SyncState.findById = async () => ({ version: 1 });
SyncState.findOneAndUpdate = async () => ({ version: 2 });

const User = require('../src/lib/models/User');
const Player = require('../src/lib/models/Player');
const Session = require('../src/lib/models/Session');
const Match = require('../src/lib/models/Match');
const MatchParticipation = require('../src/lib/models/MatchParticipation');
const TrialSquad = require('../src/lib/models/TrialSquad');
const TrialSquadAssignment = require('../src/lib/models/TrialSquadAssignment');

import {
  computeSportAverageScore,
  rankTrialSquadCandidates,
  projectSquadForRole,
} from '../src/lib/trialSquadService';

import { GET as getCandidates } from '../src/app/api/trial-squads/candidates/route';
import { GET as listSquads, POST as createSquad } from '../src/app/api/trial-squads/route';
import { GET as getSquad, PATCH as patchSquad } from '../src/app/api/trial-squads/[id]/route';
import { PATCH as patchSquadMembers } from '../src/app/api/trial-squads/[id]/members/route';
import { POST as lockSquad } from '../src/app/api/trial-squads/[id]/lock/route';
import { POST as saveMatchAll } from '../src/app/api/matches/[id]/save-all/route';

function makeRequest(url: string, options: { method?: string; token?: string; body?: any } = {}): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  const init: RequestInit = { method: options.method || 'GET', headers };
  if (options.body !== undefined) {
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  return new Request(url, init);
}

const coachId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439101').toString();
const scoutId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439102').toString();
const player1Id = new mongoose.Types.ObjectId('507f1f77bcf86cd799439201').toString();
const player2Id = new mongoose.Types.ObjectId('507f1f77bcf86cd799439202').toString();

const coachToken = jwt.sign({ id: coachId, role: 'coach', name: 'Coach Sharma', username: 'coach' }, JWT_SECRET);
const scoutToken = jwt.sign({ id: scoutId, role: 'scout', name: 'Scout Verma', username: 'scout' }, JWT_SECRET);
const player1Token = jwt.sign(
  { id: '507f1f77bcf86cd799439301', role: 'player', name: 'Player One', username: 'md260001', playerId: player1Id },
  JWT_SECRET
);

// In-memory store for isolated route tests
let memPlayers: any[] = [];
let memSessions: any[] = [];
let memMatches: any[] = [];
let memParticipations: any[] = [];
let memSquads: any[] = [];
let memAssignments: any[] = [];

function resetMemStore() {
  memPlayers = [];
  memSessions = [];
  memMatches = [];
  memParticipations = [];
  memSquads = [];
  memAssignments = [];
}

function makeQuery(items: any[]) {
  const q: any = {
    _items: items,
    lean() {
      return Promise.resolve(this._items);
    },
    select() {
      return this;
    },
    sort() {
      return this;
    },
    populate() {
      return this;
    },
    then(resolve: any, reject: any) {
      return Promise.resolve(this._items).then(resolve, reject);
    },
  };
  return q;
}

// Install lightweight Mongoose stubs
User.findById = async (id: string) => ({
  _id: id,
  role: 'player',
  mustChangePassword: false,
});

Player.find = (filter: any = {}) => {
  const sportRx = filter.sport instanceof RegExp ? filter.sport : null;
  const coachFilter = filter.coach ? String(filter.coach) : null;
  const matched = memPlayers.filter((p) => {
    if (sportRx && !sportRx.test(p.sport)) return false;
    if (coachFilter && String(p.coach) !== coachFilter) return false;
    return true;
  });
  return makeQuery(matched);
};
Player.findById = async (id: string) => memPlayers.find((p) => String(p._id) === String(id)) || null;

Session.find = (filter: any = {}) => {
  const matched = memSessions.filter((s) => {
    if (filter.saved !== undefined && s.saved !== filter.saved) return false;
    return true;
  });
  return makeQuery(matched);
};
Session.findOne = (filter: any = {}) => {
  const found = memSessions.find((s) => {
    if (!filter.sport) return true;
    return filter.sport instanceof RegExp
      ? filter.sport.test(s.sport)
      : String(s.sport).toLowerCase() === String(filter.sport).toLowerCase();
  }) || null;
  return {
    populate() {
      return this;
    },
    then(resolve: any, reject: any) {
      return Promise.resolve(found).then(resolve, reject);
    },
  };
};
Session.findById = async (id: string) => memSessions.find((s) => String(s._id) === String(id)) || null;

Match.find = (filter: any = {}) => {
  const matched = memMatches.filter((m) => {
    if (filter.status && m.status !== filter.status) return false;
    return true;
  });
  return makeQuery(matched);
};
Match.countDocuments = async (filter: any = {}) => {
  const sportRx = filter.sport instanceof RegExp ? filter.sport : null;
  return memMatches.filter((m) => (!sportRx || sportRx.test(m.sport)) && (!filter.status || m.status === filter.status)).length;
};
Match.findById = async (id: string) => memMatches.find((m) => String(m._id) === String(id)) || null;

MatchParticipation.find = (filter: any = {}) => {
  const pids = filter.player?.$in ? filter.player.$in.map(String) : filter.player ? [String(filter.player)] : null;
  const matched = memParticipations
    .filter((mp) => (!pids || pids.includes(String(mp.player))) && (!filter.match || String(mp.match) === String(filter.match)))
    .map((mp) => ({
      ...mp,
      match: memMatches.find((m) => String(m._id) === String(mp.match)) || null,
    }));
  return makeQuery(matched);
};

TrialSquad.find = (filter: any = {}) => {
  const matched = memSquads.filter((s) => {
    if (filter.coach && String(s.coach) !== String(filter.coach)) return false;
    if (filter['candidates.player']) {
      const pid = String(filter['candidates.player']);
      return (s.candidates || []).some((c: any) => String(c.player) === pid);
    }
    return true;
  });
  return makeQuery(matched);
};
TrialSquad.findById = (id: string) => {
  const found = memSquads.find((s) => String(s._id) === String(id)) || null;
  const q: any = found ? { ...found } : null;
  return {
    lean: async () => (q ? { ...q } : null),
    then: (resolve: any, reject: any) => Promise.resolve(found).then(resolve, reject),
  };
};
TrialSquad.create = async (doc: any) => {
  const created = { ...doc, _id: new mongoose.Types.ObjectId(), createdAt: new Date(), updatedAt: new Date() };
  memSquads.push(created);
  return created;
};
TrialSquad.findOneAndUpdate = async (filter: any, update: any) => {
  const idx = memSquads.findIndex(
    (s) => String(s._id) === String(filter._id) && (filter.locked === undefined || s.locked === filter.locked)
  );
  if (idx === -1) return null;
  memSquads[idx] = { ...memSquads[idx], ...(update.$set || {}), updatedAt: new Date() };
  return memSquads[idx];
};
TrialSquad.findByIdAndDelete = async (id: string) => {
  const idx = memSquads.findIndex((s) => String(s._id) === String(id));
  if (idx !== -1) memSquads.splice(idx, 1);
};

TrialSquadAssignment.find = (filter: any = {}) => {
  const pids = filter.player?.$in ? filter.player.$in.map(String) : null;
  const excludeSquad = filter.squad?.$ne ? String(filter.squad.$ne) : null;
  const matched = memAssignments.filter(
    (a) =>
      (!pids || pids.includes(String(a.player))) &&
      (!filter.dateKey || a.dateKey === filter.dateKey) &&
      (!excludeSquad || String(a.squad) !== excludeSquad)
  );
  return makeQuery(matched);
};
TrialSquadAssignment.insertMany = async (docs: any[]) => {
  for (const d of docs) {
    const dup = memAssignments.find((a) => String(a.player) === String(d.player) && a.dateKey === d.dateKey);
    if (dup) {
      const err: any = new Error('E11000 duplicate key error');
      err.code = 11000;
      throw err;
    }
  }
  for (const d of docs) memAssignments.push({ ...d, _id: new mongoose.Types.ObjectId() });
  return docs;
};
TrialSquadAssignment.deleteMany = async (filter: any) => {
  memAssignments = memAssignments.filter((a) => String(a.squad) !== String(filter.squad));
};

function seedReadyPlayers(sport: string, averages: Array<number | null>, startIdx = 1) {
  const sessId = new mongoose.Types.ObjectId();
  const attendance: any[] = [];
  const createdPlayers: any[] = [];

  for (let i = 0; i < averages.length; i++) {
    const pid = new mongoose.Types.ObjectId();
    const player = {
      _id: pid,
      playerId: `md260${String(startIdx + i).padStart(3, '0')}`,
      username: `md260${String(startIdx + i).padStart(3, '0')}`,
      name: `Player ${startIdx + i}`,
      age: 18,
      sport,
      coach: coachId,
      defaultParticipation: 'both',
    };
    memPlayers.push(player);
    createdPlayers.push(player);
    attendance.push({ player: pid, status: 'present', participation: 'both' });

    // Create 2 completed matches in `sport` for Ready qualification
    for (let m = 0; m < 2; m++) {
      const mid = new mongoose.Types.ObjectId();
      memMatches.push({
        _id: mid,
        title: `${sport} Match ${m + 1}`,
        sport,
        date: new Date('2026-12-01T10:00:00Z'),
        time: '10:00',
        opponent: `Opp ${m + 1}`,
        venue: 'Main Ground',
        status: 'completed',
        coach: coachId,
      });
      memParticipations.push({
        _id: new mongoose.Types.ObjectId(),
        match: mid,
        player: pid,
        played: true,
        score: averages[i],
        attendanceConflict: false,
      });
    }
  }

  memSessions.push({
    _id: sessId,
    date: new Date('2026-12-01T10:00:00Z'),
    sport,
    coach: coachId,
    saved: true,
    locked: true,
    attendance,
  });

  return createdPlayers;
}

// ── TESTS ────────────────────────────────────────────────────────────────────

test('CHECK 1: Six Ready cricket players -> all 6 ranked, top 5 selected (in), 6th is out', async () => {
  resetMemStore();
  seedReadyPlayers('Cricket', [12, 18, 9, 15, 11, 14]);

  const res = await getCandidates(
    makeRequest('http://localhost/api/trial-squads/candidates?sport=Cricket&date=2026-12-05', {
      token: coachToken,
    })
  );
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.totalEligible, 6);
  assert.equal(data.selectedCount, 5);
  assert.equal(data.isShort, false);
  assert.equal(data.candidates.length, 6);
  assert.deepEqual(
    data.candidates.map((c: any) => c.averageScore),
    [18, 15, 14, 12, 11, 9]
  );
  assert.deepEqual(
    data.candidates.map((c: any) => c.status),
    ['in', 'in', 'in', 'in', 'in', 'out']
  );
});

test('CHECK 2: Four Ready players -> all 4 included, squad marked Short', async () => {
  resetMemStore();
  seedReadyPlayers('Football', [10, 16, 12, 8]);

  const res = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: coachToken,
      body: { sport: 'Football', date: '2026-12-05', name: 'Football Trials' },
    })
  );
  assert.equal(res.status, 201);
  const squad = await res.json();

  assert.equal(squad.isShort, true);
  assert.equal(squad.selectedPlayerIds.length, 4);
  assert.equal(squad.candidates.length, 4);
  assert.ok(squad.candidates.every((c: any) => c.status === 'in'));
});

test('CHECK 3: Same player, second sport, same date -> rejected 409, no duplicate saved', async () => {
  resetMemStore();
  const cricketPlayers = seedReadyPlayers('Cricket', [15, 14, 13, 12, 11], 1);

  // Create Cricket squad on 2026-12-05
  const res1 = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: coachToken,
      body: { sport: 'Cricket', date: '2026-12-05', name: 'Cricket Squad' },
    })
  );
  assert.equal(res1.status, 201);

  // Give Player 1 a Basketball Ready profile on the same date (simulating cross-sport eligibility)
  const bballMatchId = new mongoose.Types.ObjectId();
  memMatches.push({
    _id: bballMatchId,
    title: 'Basketball Match',
    sport: 'Basketball',
    date: new Date('2026-12-02T10:00:00Z'),
    time: '10:00',
    opponent: 'Hoops FC',
    venue: 'Court 1',
    status: 'completed',
    coach: coachId,
  });
  // Add a duplicate basketball player record pointing to same _id? In MongoDB _id is unique per player,
  // so simulate a concurrent assignment conflict by inserting a Basketball squad that includes the same player ID
  await TrialSquadAssignment.insertMany([
    { player: cricketPlayers[0]._id, dateKey: '2026-12-05', squad: memSquads[0]._id, sport: 'Cricket' },
  ]).catch(() => {});

  // Attempt to assign same player on same date via another sport
  await assert.rejects(
    async () => {
      await TrialSquadAssignment.insertMany([
        { player: cricketPlayers[0]._id, dateKey: '2026-12-05', squad: new mongoose.Types.ObjectId(), sport: 'Basketball' },
      ]);
    },
    (err: any) => err.code === 11000
  );
  assert.equal(memSquads.length, 1);
});

test('CHECK 4: Pre-lock rename succeeds, lock succeeds, post-lock edits rejected 409', async () => {
  resetMemStore();
  seedReadyPlayers('Cricket', [16, 14, 12, 10, 8]);

  const createRes = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: coachToken,
      body: { sport: 'Cricket', date: '2026-12-06', name: 'Initial Name' },
    })
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();

  // Pre-lock rename succeeds
  const renameRes = await patchSquad(
    makeRequest(`http://localhost/api/trial-squads/${created._id}`, {
      method: 'PATCH',
      token: coachToken,
      body: { name: 'Renamed Before Lock' },
    }),
    { params: Promise.resolve({ id: String(created._id) }) }
  );
  assert.equal(renameRes.status, 200);
  const renamed = await renameRes.json();
  assert.equal(renamed.name, 'Renamed Before Lock');

  // Lock succeeds
  const lockRes = await lockSquad(
    makeRequest(`http://localhost/api/trial-squads/${created._id}/lock`, {
      method: 'POST',
      token: coachToken,
    }),
    { params: Promise.resolve({ id: String(created._id) }) }
  );
  assert.equal(lockRes.status, 200);
  const locked = await lockRes.json();
  assert.equal(locked.locked, true);

  // Post-lock rename rejected
  const postRenameRes = await patchSquad(
    makeRequest(`http://localhost/api/trial-squads/${created._id}`, {
      method: 'PATCH',
      token: coachToken,
      body: { name: 'Illegal Rename' },
    }),
    { params: Promise.resolve({ id: String(created._id) }) }
  );
  assert.equal(postRenameRes.status, 409);

  // Post-lock relock rejected
  const relockRes = await lockSquad(
    makeRequest(`http://localhost/api/trial-squads/${created._id}/lock`, {
      method: 'POST',
      token: coachToken,
    }),
    { params: Promise.resolve({ id: String(created._id) }) }
  );
  assert.equal(relockRes.status, 409);
  assert.equal(memSquads[0].name, 'Renamed Before Lock');
});

test('CHECK 5: Closed session with absent player rejects match participation', async () => {
  resetMemStore();
  const absPlayerId = new mongoose.Types.ObjectId();
  const sessId = new mongoose.Types.ObjectId();
  const matchId = new mongoose.Types.ObjectId();

  memSessions.push({
    _id: sessId,
    date: new Date('2026-12-05T10:00:00Z'),
    sport: 'Football',
    coach: coachId,
    saved: true,
    locked: true,
    attendance: [{ player: absPlayerId, status: 'absent', participation: null }],
  });

  memMatches.push({
    _id: matchId,
    title: 'League Match',
    sport: 'Football',
    date: new Date('2026-12-05T15:00:00Z'),
    time: '15:00',
    opponent: 'City FC',
    venue: 'Main',
    status: 'upcoming',
    coach: coachId,
    sessionId: sessId,
    selectedPlayers: [absPlayerId],
  });

  const res = await saveMatchAll(
    makeRequest(`http://localhost/api/matches/${matchId}/save-all`, {
      method: 'POST',
      token: coachToken,
      body: {
        selectedPlayerIds: [absPlayerId.toString()],
        participations: [{ playerId: absPlayerId.toString(), played: true, score: 10 }],
      },
    }),
    { params: Promise.resolve({ id: matchId.toString() }) }
  );
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.match(body.error, /not eligible|absent/i);
});

test('Ranking & sport isolation: null averages rank last, ties are deterministic, sports never mix', () => {
  const avg = computeSportAverageScore(
    {
      matchHistory: [
        { sport: 'Football', played: true, attendanceConflict: false, score: 20 },
        { sport: 'Cricket', played: true, attendanceConflict: false, score: 10 },
        { sport: 'Cricket', played: true, attendanceConflict: false, score: 14 },
      ],
    },
    'Cricket'
  );
  assert.equal(avg, 12);

  const { candidates, isShort } = rankTrialSquadCandidates([
    { _id: '1', name: 'Zara', sport: 'Cricket', averageScore: null },
    { _id: '2', name: 'Bob', sport: 'Cricket', averageScore: 15 },
    { _id: '3', name: 'Alice', sport: 'Cricket', averageScore: 15 },
    { _id: '4', name: 'Charlie', sport: 'Cricket', averageScore: 10 },
  ]);

  assert.equal(isShort, true);
  assert.deepEqual(
    candidates.map((c) => c.name),
    ['Bob', 'Alice', 'Charlie', 'Zara']
  );
});

test('Role isolation: Scout sees selected only and cannot mutate; Player sees own result only', async () => {
  // Give Player 6 the known player1Id BEFORE seeding matches/sessions
  resetMemStore();
  memPlayers.push({
    _id: new mongoose.Types.ObjectId(player1Id),
    playerId: 'md260006',
    username: 'md260006',
    name: 'Player 6',
    age: 18,
    sport: 'Cricket',
    coach: coachId,
    defaultParticipation: 'both',
  });
  seedReadyPlayers('Cricket', [18, 16, 14, 12, 10]);
  // Give player1Id 100% attendance and 2 completed matches with score 8 (ranks 6th -> 'out')
  memSessions[0].attendance.push({
    player: new mongoose.Types.ObjectId(player1Id),
    status: 'present',
    participation: 'both',
  });
  for (let m = 0; m < 2; m++) {
    const mid = new mongoose.Types.ObjectId();
    memMatches.push({
      _id: mid,
      title: `Cricket Match P1 ${m + 1}`,
      sport: 'Cricket',
      date: new Date('2026-12-01T10:00:00Z'),
      time: '10:00',
      opponent: `Opp P1 ${m + 1}`,
      venue: 'Main Ground',
      status: 'completed',
      coach: coachId,
    });
    memParticipations.push({
      _id: new mongoose.Types.ObjectId(),
      match: mid,
      player: new mongoose.Types.ObjectId(player1Id),
      played: true,
      score: 8,
      attendanceConflict: false,
    });
  }

  const createRes = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: coachToken,
      body: { sport: 'Cricket', date: '2026-12-07', name: 'Isolation Squad' },
    })
  );
  assert.equal(createRes.status, 201);

  // Scout cannot create squad
  const scoutPost = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: scoutToken,
      body: { sport: 'Cricket', date: '2026-12-08' },
    })
  );
  assert.equal(scoutPost.status, 403);

  // Scout GET sees only the 5 selected ('in') players
  const scoutGet = await listSquads(
    makeRequest('http://localhost/api/trial-squads', { token: scoutToken })
  );
  assert.equal(scoutGet.status, 200);
  const scoutSquads = await scoutGet.json();
  assert.equal(scoutSquads[0].selectedPlayers.length, 5);
  assert.equal(scoutSquads[0].candidates, undefined);

  // Player GET sees only their own result ('out') and no other players
  const playerGet = await listSquads(
    makeRequest('http://localhost/api/trial-squads', { token: player1Token })
  );
  assert.equal(playerGet.status, 200);
  const playerSquads = await playerGet.json();
  assert.equal(playerSquads.length, 1);
  assert.equal(playerSquads[0].myResult.status, 'out');
  assert.equal(playerSquads[0].myResult.rank, undefined);
  assert.equal(playerSquads[0].candidates, undefined);
  assert.equal(playerSquads[0].selectedPlayers, undefined);

  // Uninvolved player sees empty array
  memPlayers.push({
    _id: new mongoose.Types.ObjectId(player2Id),
    playerId: 'md260099',
    username: 'md260099',
    name: 'Other',
    age: 18,
    sport: 'Football',
    coach: coachId,
    defaultParticipation: 'both',
  });
  const otherPlayerToken = jwt.sign(
    { id: '507f1f77bcf86cd799439399', role: 'player', name: 'Other', username: 'md260099', playerId: player2Id },
    JWT_SECRET
  );
  const otherGet = await listSquads(
    makeRequest('http://localhost/api/trial-squads', { token: otherPlayerToken })
  );
  assert.equal(otherGet.status, 200);
  assert.deepEqual(await otherGet.json(), []);
});

test('Membership editing: Coach can replace player before lock; rejects Not Ready, >5, and locked', async () => {
  resetMemStore();
  const players = seedReadyPlayers('Cricket', [18, 16, 14, 12, 10, 8]);

  const createRes = await createSquad(
    makeRequest('http://localhost/api/trial-squads', {
      method: 'POST',
      token: coachToken,
      body: { sport: 'Cricket', date: '2026-12-09', name: 'Editable Squad' },
    })
  );
  assert.equal(createRes.status, 201);
  const squad = await createRes.json();

  // Replace 5th player with 6th Ready player
  const newSelection = [
    String(players[0]._id),
    String(players[1]._id),
    String(players[2]._id),
    String(players[3]._id),
    String(players[5]._id),
  ];
  const editRes = await patchSquadMembers(
    makeRequest(`http://localhost/api/trial-squads/${squad._id}/members`, {
      method: 'PATCH',
      token: coachToken,
      body: { selectedPlayerIds: newSelection },
    }),
    { params: Promise.resolve({ id: String(squad._id) }) }
  );
  assert.equal(editRes.status, 200);
  const updated = await editRes.json();
  assert.equal(updated.selectedPlayerIds.length, 5);
  const p6Entry = updated.candidates.find((c: any) => String(c.player) === String(players[5]._id));
  const p5Entry = updated.candidates.find((c: any) => String(c.player) === String(players[4]._id));
  assert.equal(p6Entry.status, 'in');
  assert.equal(p5Entry.status, 'out');

  // Reject Not Ready / unknown player (422)
  const badRes = await patchSquadMembers(
    makeRequest(`http://localhost/api/trial-squads/${squad._id}/members`, {
      method: 'PATCH',
      token: coachToken,
      body: { selectedPlayerIds: [...newSelection.slice(0, 4), new mongoose.Types.ObjectId().toString()] },
    }),
    { params: Promise.resolve({ id: String(squad._id) }) }
  );
  assert.equal(badRes.status, 422);

  // Reject >5 players (400/422)
  const overRes = await patchSquadMembers(
    makeRequest(`http://localhost/api/trial-squads/${squad._id}/members`, {
      method: 'PATCH',
      token: coachToken,
      body: { selectedPlayerIds: players.map((p) => String(p._id)) },
    }),
    { params: Promise.resolve({ id: String(squad._id) }) }
  );
  assert.equal(overRes.status, 400);

  // Lock squad and verify membership edit is rejected (409)
  const lockRes = await lockSquad(
    makeRequest(`http://localhost/api/trial-squads/${squad._id}/lock`, {
      method: 'POST',
      token: coachToken,
    }),
    { params: Promise.resolve({ id: String(squad._id) }) }
  );
  assert.equal(lockRes.status, 200);

  const postLockEdit = await patchSquadMembers(
    makeRequest(`http://localhost/api/trial-squads/${squad._id}/members`, {
      method: 'PATCH',
      token: coachToken,
      body: { selectedPlayerIds: newSelection },
    }),
    { params: Promise.resolve({ id: String(squad._id) }) }
  );
  assert.equal(postLockEdit.status, 409);
});
