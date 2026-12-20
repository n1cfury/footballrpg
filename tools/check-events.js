#!/usr/bin/env node
// Checks data/events.json and data/teams.json. Run: node tools/check-events.js
'use strict';
const fs = require('fs');
const path = require('path');
const { validateEvents } = require('../validate.js');

const root = path.join(__dirname, '..');
let failed = false;

function readJson(rel) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  } catch (e) {
    console.error(`✗ ${rel} could not be read: ${e.message}`);
    failed = true;
    return null;
  }
}

const events = readJson('data/events.json');
if (events) {
  const { errors, warnings } = validateEvents(events);
  warnings.forEach((w) => console.warn(`! ${w}`));
  errors.forEach((e) => console.error(`✗ ${e}`));
  if (errors.length) failed = true;
  else console.log(`✓ data/events.json: ${events.events.length} events, all tables cover 1-20 at every chaos level.`);
}

const teams = readJson('data/teams.json');
if (teams) {
  const confs = Array.isArray(teams.conferences) ? teams.conferences : [];
  const seen = new Set();
  let count = 0;
  confs.forEach((c) => {
    if (!c.name || !Array.isArray(c.teams)) { console.error(`✗ teams.json: every conference needs a "name" and a "teams" list.`); failed = true; return; }
    c.teams.forEach((t) => {
      if (seen.has(t)) { console.error(`✗ teams.json: "${t}" is listed twice.`); failed = true; }
      seen.add(t); count++;
    });
  });
  if (count < 2) { console.error('✗ teams.json needs at least 2 teams.'); failed = true; }
  else console.log(`✓ data/teams.json: ${count} teams in ${confs.length} conferences.`);
}

process.exit(failed ? 1 : 0);
