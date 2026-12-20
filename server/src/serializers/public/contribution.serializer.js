'use strict';

function publicContribution(contribution) {
  return {
    programme: contribution.programmeName,
    organisation: contribution.organisationName,
    kind: contribution.kind,
    title: contribution.title,
    url: contribution.url || null,
    dayKey: contribution.dayKey,
    mergedOn: contribution.mergedOn || null,
  };
}

module.exports = { publicContribution };
