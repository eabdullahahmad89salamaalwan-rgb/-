import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules enforces global deny safety net and rules_version 2', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const requiredMatches = [
    'match /users/{uid}',
    'match /private/info',
    'match /prayerLogs/{logId}',
    'match /families/{familyId}',
    'match /members/{uid}',
  ];
  for (const m of requiredMatches) {
    assert.ok(rulesContent.includes(m), `Missing match block: ${m}`);
  }
  assert.ok(blueprint.firestore['/users/{uid}']);
  assert.ok(blueprint.firestore['/users/{uid}/private/info']);
  assert.ok(blueprint.firestore['/users/{uid}/prayerLogs/{logId}']);
  assert.ok(blueprint.firestore['/families/{familyId}']);
  assert.ok(blueprint.firestore['/families/{familyId}/members/{uid}']);
  assert.ok(blueprint.firestore['/families/{familyId}/prayerLogs/{logId}']);
});

test('firestore.rules enforces Eight Pillars guards against Dirty Dozen payloads', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /allow list: if false;/);
  assert.match(rulesContent, /isFamilyMember\(familyId\)/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesContent, /existsAfter\(/);
  assert.match(rulesContent, /request\.time/);
});
