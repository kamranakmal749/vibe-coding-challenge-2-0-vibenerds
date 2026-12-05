require('dns').setServers(['8.8.8.8', '1.1.1.1']);
// scripts/seed-cricket-demo.js
// Safe, idempotent production demo seeder for the 6-player Cricket cohort (5 Ready, 1 Not Ready).
// Never drops collections, never syncs/drops indexes, and never modifies existing staff accounts.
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
  if (process.env.CONFIRM_DEMO_SEED !== 'I_CONFIRM_CRICKET_DEMO_SEED') {
    throw new Error('Refused: CONFIRM_DEMO_SEED=I_CONFIRM_CRICKET_DEMO_SEED is required');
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
  const sess1Date = new Date('2026-12-01T10:00:00+05:30');
  const sess2Date = new Date('2026-12-02T10:00:00+05:30');
  const squadDateKey = '2026-12-05';
  const squadDate = new Date('2026-12-05T10:00:00+05:30');

  const cohortSpec = [
    { playerId: 'md260001', name: 'Aarav Sharma', age: 18, scores: [18, 18], present2: true, ready: true },
    { playerId: 'md260002', name: 'Vihaan Patel', age: 19, scores: [15, 15], present2: true, ready: true },
    { playerId: 'md260003', name: 'Kabir Verma', age: 17, scores: [14, 14], present2: true, ready: true },
    { playerId: 'md260004', name: 'Rohan Mehta', age: 18, scores: [12, 12], present2: true, ready: true },
    { playerId: 'md260005', name: 'Ishaan Gupta', age: 20, scores: [11, 11], present2: true, ready: true },
    { playerId: 'md260006', name: 'Devendra Das', age: 19, scores: [9], present2: false, ready: false },
  ];

  const players = [];
  for (const spec of cohortSpec) {
    let player = await Player.findOne({ playerId: spec.playerId });
    if (!player) {
      player = await Player.create({
        name: spec.name,
        age: spec.age,
        sport: 'Cricket',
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

  // Upsert 2 closed Cricket attendance sessions on 2026-12-01 and 2026-12-02
  let s1 = await Session.findOne({ coach: coach._id, sport: 'Cricket', date: sess1Date });
  if (!s1) {
    s1 = await Session.create({
      date: sess1Date,
      sport: 'Cricket',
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

  let s2 = await Session.findOne({ coach: coach._id, sport: 'Cricket', date: sess2Date });
  if (!s2) {
    s2 = await Session.create({
      date: sess2Date,
      sport: 'Cricket',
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

  // Clean up any prior mismatched-date demo matches (2026-12-03 / 2026-12-04) owned by this demo
  const oldMatches = await Match.find({
    coach: coach._id,
    sport: 'Cricket',
    title: { $in: ['Cricket Trial Match 1', 'Cricket Trial Match 2'] },
    date: { $nin: [sess1Date, sess2Date] },
  });
  for (const om of oldMatches) {
    await MatchParticipation.deleteMany({ match: om._id });
    await Match.findByIdAndDelete(om._id);
  }

  // Match 1 on exact date of Session 1 (2026-12-01), linked to s1
  let m1 = await Match.findOne({
    coach: coach._id,
    date: sess1Date,
    time: '15:00',
    sport: 'Cricket',
    opponent: 'Ranchi Royals',
  });
  if (!m1) {
    m1 = await Match.create({
      title: 'Cricket Trial Match 1',
      sport: 'Cricket',
      date: sess1Date,
      time: '15:00',
      opponent: 'Ranchi Royals',
      venue: 'Dumka Main Ground',
      status: 'completed',
      coach: coach._id,
      sessionId: s1._id,
      selectedPlayers: players.map((p) => p.doc._id),
    });
  }

  // Match 2 on exact date of Session 2 (2026-12-02), linked to s2 (only 5 present players)
  const readyOnly = players.filter((p) => p.ready);
  let m2 = await Match.findOne({
    coach: coach._id,
    date: sess2Date,
    time: '15:00',
    sport: 'Cricket',
    opponent: 'Bokaro Blasters',
  });
  if (!m2) {
    m2 = await Match.create({
      title: 'Cricket Trial Match 2',
      sport: 'Cricket',
      date: sess2Date,
      time: '15:00',
      opponent: 'Bokaro Blasters',
      venue: 'Dumka Main Ground',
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

  // Compute Trial Squad candidates and ranking via the real backend service
  const { candidates, isShort } = await getEligibleRankedCandidates({
    sport: 'Cricket',
    dateKey: squadDateKey,
    coachId: coach._id.toString(),
  });
  const selectedPlayerIds = candidates.filter((c) => c.status === 'in').map((c) => c.player);

  let squad = await TrialSquad.findOne({
    coach: coach._id,
    sportNormalized: 'cricket',
    dateKey: squadDateKey,
  });
  if (!squad) {
    squad = await TrialSquad.create({
      name: 'Cricket Trial Squad',
      sport: 'Cricket',
      sportNormalized: 'cricket',
      date: squadDate,
      dateKey: squadDateKey,
      coach: coach._id,
      candidates: candidates.map(({ alreadyAssignedOnDate, ...c }) => c),
      selectedPlayerIds,
      isShort,
      locked: true,
      lockedAt: new Date(),
    });
  }

  // Always repair/ensure TrialSquadAssignment rows exist for selected players
  for (const pid of squad.selectedPlayerIds || selectedPlayerIds) {
    await TrialSquadAssignment.findOneAndUpdate(
      { player: pid, dateKey: squadDateKey },
      { $setOnInsert: { squad: squad._id, sport: 'Cricket' } },
      { upsert: true }
    );
  }

  const db = mongoose.connection.db;
  console.log('Seeded academy_final counts:', {
    users: await db.collection('users').countDocuments(),
    players: await db.collection('players').countDocuments(),
    sessions: await db.collection('sessions').countDocuments(),
    matches: await db.collection('matches').countDocuments(),
    matchparticipations: await db.collection('matchparticipations').countDocuments(),
    trialsquads: await db.collection('trialsquads').countDocuments(),
    trialsquadassignments: await db.collection('trialsquadassignments').countDocuments(),
  });

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
