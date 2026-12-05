require('dns').setServers(['8.8.8.8', '1.1.1.1']);
// scripts/seed-football-demo.js
// Safe, idempotent production demo seeder for the 6-player Football cohort (4 Ready, 2 Not Ready).
// Creates an UNLOCKED / DRAFT Short (4/5) Football Trial Squad on 2026-12-06.
// Never drops collections, never modifies existing staff accounts, and never touches Cricket demo data.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('../client/node_modules/mongoose');

const User = require('../client/src/lib/models/User');
const Player = require('../client/src/lib/models/Player');
const Session = require('../client/src/lib/models/Session');
const Match = require('../client/src/lib/models/Match');
const MatchParticipation = require('../client/src/lib/models/MatchParticipation');
const TrialSquad = require('../client/src/lib/models/TrialSquad');
const TrialSquadAssignment = require('../client/src/lib/models/TrialSquadAssignment');
const { getEligibleRankedCandidates } = require('../client/src/lib/trialSquadService');

function extractDbName(uri) {
  if (!uri) return '';
  const withoutQuery = uri.split('?')[0];
  const parts = withoutQuery.split('/');
  return parts[parts.length - 1] || '';
}

async function main() {
  const uri = process.env.MONGODB_URI || '';
  const dbName = extractDbName(uri);

  if (process.env.ALLOW_PRODUCTION_DB !== 'true') {
    throw new Error('Refused: ALLOW_PRODUCTION_DB=true is required');
  }
  if (process.env.CONFIRM_DEMO_SEED !== 'I_CONFIRM_FOOTBALL_DEMO_SEED') {
    throw new Error('Refused: CONFIRM_DEMO_SEED=I_CONFIRM_FOOTBALL_DEMO_SEED is required');
  }
  if (dbName !== 'academy_final') {
    throw new Error(`Refused: expected database academy_final, got "${dbName}"`);
  }

  const playerPassword = process.env.DEMO_PLAYER_PASSWORD;
  if (!playerPassword || playerPassword.length < 6) {
    throw new Error('Refused: DEMO_PLAYER_PASSWORD (min 6 chars) must be explicitly provided');
  }

  await mongoose.connect(uri);

  const coach = await User.findOne({ role: 'coach' });
  if (!coach) {
    throw new Error('Existing coach account not found in academy_final');
  }

  const regDate = new Date('2026-11-15T10:00:00Z');
  const sess1Date = new Date('2026-12-01T14:00:00+05:30');
  const sess2Date = new Date('2026-12-02T14:00:00+05:30');
  const squadDateKey = '2026-12-06';
  const squadDate = new Date('2026-12-06T10:00:00+05:30');

  const cohortSpec = [
    { playerId: 'md260007', name: 'Arjun Nair', age: 18, scores: [17, 17], present2: true, ready: true },
    { playerId: 'md260008', name: 'Siddharth Rao', age: 19, scores: [14, 14], present2: true, ready: true },
    { playerId: 'md260009', name: 'Karan Malhotra', age: 17, scores: [11, 11], present2: true, ready: true },
    { playerId: 'md260010', name: 'Yashwant Singh', age: 20, scores: [8, 8], present2: true, ready: true },
    { playerId: 'md260011', name: 'Manish Pandey', age: 19, scores: [19], present2: false, ready: false },
    { playerId: 'md260012', name: 'Pranav Joshi', age: 18, scores: [6], present2: false, ready: false },
  ];

  const players = [];
  for (const spec of cohortSpec) {
    let player = await Player.findOne({ playerId: spec.playerId });
    if (!player) {
      player = await Player.create({
        name: spec.name,
        age: spec.age,
        sport: 'Football',
        registeredOn: regDate,
        defaultParticipation: 'both',
        playerId: spec.playerId,
        username: spec.playerId,
        coach: coach._id,
      });
    }

    const existingUser = await User.findOne({ username: spec.playerId });
    if (!existingUser) {
      await User.create({
        name: spec.name,
        username: spec.playerId,
        email: `${spec.playerId}@maidandesk.com`,
        password: playerPassword,
        role: 'player',
        playerId: player._id,
        mustChangePassword: false,
      });
    }

    players.push({ ...spec, doc: player });
  }

  // Upsert 2 closed Football attendance sessions on 2026-12-01 and 2026-12-02
  let s1 = await Session.findOne({ coach: coach._id, sport: 'Football', date: sess1Date });
  if (!s1) {
    s1 = await Session.create({
      date: sess1Date,
      sport: 'Football',
      coach: coach._id,
      saved: true,
      savedAt: sess1Date,
      locked: true,
      initialRosterPlayerIds: players.map((p) => p.doc._id),
      createdWithCount: players.length,
      attendance: players.map((p) => ({
        player: p.doc._id,
        status: 'present',
        participation: 'both',
      })),
    });
  }

  let s2 = await Session.findOne({ coach: coach._id, sport: 'Football', date: sess2Date });
  if (!s2) {
    s2 = await Session.create({
      date: sess2Date,
      sport: 'Football',
      coach: coach._id,
      saved: true,
      savedAt: sess2Date,
      locked: true,
      initialRosterPlayerIds: players.map((p) => p.doc._id),
      createdWithCount: players.length,
      attendance: players.map((p) => ({
        player: p.doc._id,
        status: p.present2 ? 'present' : 'absent',
        participation: p.present2 ? 'both' : null,
      })),
    });
  }

  // Match 1 on exact date of Session 1 (2026-12-01), linked to s1
  let m1 = await Match.findOne({
    coach: coach._id,
    date: sess1Date,
    time: '16:00',
    sport: 'Football',
    opponent: 'Jamshedpur FC',
  });
  if (!m1) {
    m1 = await Match.create({
      title: 'Football Trial Match 1',
      sport: 'Football',
      date: sess1Date,
      time: '16:00',
      opponent: 'Jamshedpur FC',
      venue: 'Dumka Turf',
      status: 'completed',
      coach: coach._id,
      sessionId: s1._id,
      selectedPlayers: players.map((p) => p.doc._id),
    });
  }

  // Match 2 on exact date of Session 2 (2026-12-02), linked to s2 (only 4 present players)
  const readyOnly = players.filter((p) => p.ready);
  let m2 = await Match.findOne({
    coach: coach._id,
    date: sess2Date,
    time: '16:00',
    sport: 'Football',
    opponent: 'Dhanbad United',
  });
  if (!m2) {
    m2 = await Match.create({
      title: 'Football Trial Match 2',
      sport: 'Football',
      date: sess2Date,
      time: '16:00',
      opponent: 'Dhanbad United',
      venue: 'Dumka Turf',
      status: 'completed',
      coach: coach._id,
      sessionId: s2._id,
      selectedPlayers: readyOnly.map((p) => p.doc._id),
    });
  }

  for (const p of players) {
    await MatchParticipation.findOneAndUpdate(
      { match: m1._id, player: p.doc._id },
      { $setOnInsert: { played: true, score: p.scores[0], remarks: '', attendanceConflict: false } },
      { upsert: true }
    );
    if (p.ready && p.scores[1] !== undefined) {
      await MatchParticipation.findOneAndUpdate(
        { match: m2._id, player: p.doc._id },
        { $setOnInsert: { played: true, score: p.scores[1], remarks: '', attendanceConflict: false } },
        { upsert: true }
      );
    }
  }

  // Compute Football Trial Squad candidates via real backend service; leave UNLOCKED (locked: false)
  const { candidates, isShort } = await getEligibleRankedCandidates({
    sport: 'Football',
    dateKey: squadDateKey,
    coachId: coach._id.toString(),
  });
  const selectedPlayerIds = candidates.filter((c) => c.status === 'in').map((c) => c.player);

  let squad = await TrialSquad.findOne({
    coach: coach._id,
    sportNormalized: 'football',
    dateKey: squadDateKey,
  });
  if (!squad) {
    squad = await TrialSquad.create({
      name: 'Football Trial Squad',
      sport: 'Football',
      sportNormalized: 'football',
      date: squadDate,
      dateKey: squadDateKey,
      coach: coach._id,
      candidates: candidates.map(({ alreadyAssignedOnDate, ...c }) => c),
      selectedPlayerIds,
      isShort,
      locked: false,
      lockedAt: null,
    });
  }

  // Always repair/ensure TrialSquadAssignment rows exist for selected players
  for (const pid of squad.selectedPlayerIds || selectedPlayerIds) {
    await TrialSquadAssignment.findOneAndUpdate(
      { player: pid, dateKey: squadDateKey },
      { $setOnInsert: { squad: squad._id, sport: 'Football' } },
      { upsert: true }
    );
  }

  console.log('Football Trial Squad:', {
    dateKey: squad.dateKey,
    isShort: squad.isShort,
    locked: squad.locked,
    selectedCount: squad.selectedPlayerIds.length,
  });

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
