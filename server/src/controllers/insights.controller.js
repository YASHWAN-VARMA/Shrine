'use strict';

const dateKey = require('../utils/dateKey');
const dashboardService = require('../services/dashboard.service');
const analyticsService = require('../services/analytics.service');
const searchService = require('../services/search.service');
const timelineService = require('../services/timeline.service');
const exportService = require('../services/export.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function weekStartsOn(req) {
  return req.user.weekStartsOn === undefined || req.user.weekStartsOn === null
    ? 1
    : req.user.weekStartsOn;
}

async function dashboard(req, res) {
  const result = await dashboardService.build(req.user._id, zone(req), {
    range: req.query.range || 'today',
    anchorDay: req.query.date || null,
    weekStartsOn: weekStartsOn(req),
  });
  res.json(result);
}

async function heatmap(req, res) {
  const today = dateKey.todayKey(zone(req));
  const result = await analyticsService.heatmap(req.user._id, {
    fromKey: req.query.from || dateKey.addDays(today, -365),
    toKey: req.query.to || today,
    metric: req.query.metric || 'activity',
  });
  res.json(result);
}

async function summary(req, res) {
  const today = dateKey.todayKey(zone(req));
  const result = await analyticsService.summary(req.user._id, zone(req), {
    fromKey: req.query.from || dateKey.startOfMonth(today),
    toKey: req.query.to || today,
    weekStartsOn: weekStartsOn(req),
  });
  res.json(result);
}

async function search(req, res) {
  const result = await searchService.search(req.user._id, {
    q: req.query.q,
    types: req.query.types,
    from: req.query.from,
    to: req.query.to,
    limit: req.query.limit,
    cursor: req.query.cursor,
    timeZone: zone(req),
  });
  res.json(result);
}

async function timeline(req, res) {
  const result = await timelineService.timeline(req.user._id, zone(req), {
    fromKey: req.query.from,
    toKey: req.query.to,
    before: req.query.cursor,
    limit: req.query.limit,
    types: req.query.types,
  });
  res.json(result);
}

// The file itself is streamed; the headers are set first so the browser starts a download
// instead of trying to render the body.
async function exportData(req, res) {
  const plan = exportService.plan(
    {
      format: req.query.format || 'json',
      types: req.query.types,
      from: req.query.from,
      to: req.query.to,
    },
    zone(req)
  );

  res.setHeader(
    'Content-Type',
    plan.format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="' + plan.filename + '"');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Export-Collections', plan.collections.join(','));
  if (plan.columns) res.setHeader('X-Export-Columns', plan.columns.join(','));

  await exportService.stream(res, req.user._id, plan);
}

module.exports = { dashboard, heatmap, summary, search, timeline, exportData };
