'use strict';

// A milestone is a contest result the user chose to publish, not every contest they
// entered. Rank and rating are the only numbers that leave; notes and times stay in.
function publicMilestone(record) {
  return {
    platform: record.platformName,
    title: record.name,
    dayKey: record.dayKey,
    ratingAfter: record.ratingAfter === null || record.ratingAfter === undefined ? null : record.ratingAfter,
    rank: record.rank === null || record.rank === undefined ? null : record.rank,
    url: record.contestUrl || null,
  };
}

module.exports = { publicMilestone };
