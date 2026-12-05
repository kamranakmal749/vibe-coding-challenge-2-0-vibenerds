// client/src/lib/models/TrialSquadAssignment.js
// Enforces at most one Trial Squad assignment per player per calendar date (regardless of sport).
const mongoose = require('mongoose');

const trialSquadAssignmentSchema = new mongoose.Schema(
  {
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    squad: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrialSquad',
      required: true,
      index: true,
    },
    sport: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

// Hard database invariant: one squad per player per date across all sports
trialSquadAssignmentSchema.index({ player: 1, dateKey: 1 }, { unique: true });

module.exports =
  mongoose.models.TrialSquadAssignment ||
  mongoose.model('TrialSquadAssignment', trialSquadAssignmentSchema);
