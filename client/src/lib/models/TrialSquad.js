// client/src/lib/models/TrialSquad.js
const mongoose = require('mongoose');

const trialSquadCandidateSchema = new mongoose.Schema(
  {
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    playerId: {
      type: String,
      default: '',
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    sport: {
      type: String,
      required: true,
      trim: true,
    },
    averageScore: {
      type: Number,
      default: null,
    },
    attendanceRate: {
      type: Number,
      default: 0,
    },
    matchesPlayed: {
      type: Number,
      default: 0,
    },
    rank: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ['in', 'out'],
      required: true,
    },
  },
  { _id: false }
);

const trialSquadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Squad name is required'],
      trim: true,
    },
    sport: {
      type: String,
      required: [true, 'Sport is required'],
      trim: true,
    },
    sportNormalized: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    date: {
      type: Date,
      required: [true, 'Squad date is required'],
    },
    dateKey: {
      type: String,
      required: [true, 'Squad dateKey is required'],
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    coach: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Coach reference is required'],
      index: true,
    },
    candidates: {
      type: [trialSquadCandidateSchema],
      default: [],
    },
    selectedPlayerIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Player',
      },
    ],
    isShort: {
      type: Boolean,
      default: false,
    },
    locked: {
      type: Boolean,
      default: false,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

trialSquadSchema.index({ coach: 1, dateKey: 1, sportNormalized: 1 });
trialSquadSchema.index({ dateKey: 1, sportNormalized: 1 });

module.exports = mongoose.models.TrialSquad || mongoose.model('TrialSquad', trialSquadSchema);
