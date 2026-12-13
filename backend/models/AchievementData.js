const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema({
  roomCode: { type: String, index: true },
  id: String,
  title: String,
  desc: String,
  description: String,
  unlocked: { type: Boolean, default: false },
  unlockedBy: { type: String, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.AchievementData || mongoose.model("AchievementData", achievementSchema);
