'use strict';

// A public shape is a list of field names written out by hand. Nothing spreads a
// model document, so a field added later is absent until someone deliberately
// publishes it here.
function publicProfile(user, counts) {
  return {
    handle: user.handle || null,
    displayName: user.displayName || null,
    headline: user.publicHeadline || null,
    bio: user.publicBio || null,
    links: (user.publicLinks || []).map((link) => ({
      label: link.label,
      url: link.url,
      kind: link.kind,
    })),
    counts,
  };
}

module.exports = { publicProfile };
