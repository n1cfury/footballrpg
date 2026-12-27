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
  const list = Array.isArray(teams.teams) ? teams.teams : [];
  const seen = new Set();
  list.forEach((t, i) => {
    if (typeof t !== 'string' || !t.trim()) { console.error(`✗ teams.json: team #${i + 1} needs a name.`); failed = true; return; }
    if (seen.has(t)) { console.error(`✗ teams.json: "${t}" is listed twice.`); failed = true; }
    seen.add(t);
    if (i && typeof list[i - 1] === 'string' && list[i - 1].toLowerCase() > t.toLowerCase()) {
      console.error(`✗ teams.json: "${t}" is out of order. Keep the list A to Z.`); failed = true;
    }
  });
  if (list.length < 2) { console.error('✗ teams.json needs a "teams" list with at least 2 teams.'); failed = true; }
  else if (!failed) console.log(`✓ data/teams.json: ${list.length} teams, A to Z.`);
}

process.exit(failed ? 1 : 0);
