'use strict';

function publicSkill(skill) {
  return {
    name: skill.name,
    category: skill.category,
    status: skill.status,
    proficiency: skill.proficiency,
    startedOn: skill.startedOn || null,
    lastPracticedOn: skill.lastPracticedOn || null,
    evidence: (skill.evidence || []).map((item) => ({
      label: item.label,
      url: item.url,
      kind: item.kind,
    })),
  };
}

module.exports = { publicSkill };
