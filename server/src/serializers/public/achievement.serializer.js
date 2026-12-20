'use strict';

function publicAchievement(achievement) {
  return {
    slug: achievement.slug,
    title: achievement.title,
    description: achievement.description || null,
    dayKey: achievement.dayKey,
    category: achievement.category,
    evidence: (achievement.evidence || []).map((item) => ({
      label: item.label,
      url: item.url,
      kind: item.kind,
    })),
    featured: Boolean(achievement.featured),
  };
}

module.exports = { publicAchievement };
