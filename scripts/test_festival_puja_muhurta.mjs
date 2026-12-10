import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { describePujaCoverage, listPujaCities, nextPujaMidnightDelay, selectPujaMuhurta } from '../docs/assets/festivals/puja-muhurta.mjs';

const registry = JSON.parse(readFileSync(new URL('../docs/assets/festivals/puja-muhurta-registry.json', import.meta.url)));
const shiva = 'maha-shivaratri';
const delhi = 'new-delhi';
const muhurta = (now, cityId = delhi, festivalId = shiva) => selectPujaMuhurta(registry, { now, cityId, festivalId });

test('Nishita opens exactly seven local civil days before the after-midnight puja, and lasts through the festival end', () => {
  assert.deepEqual(muhurta('2027-02-27T18:29:59Z'), []);
  const [record] = muhurta('2027-02-27T18:30:00Z');
  assert.equal(record.observanceDate, '2027-03-06');
  assert.equal(record.pujaDate, '2027-03-07');
  assert.equal(record.festivalEnd, '2027-03-07');
  assert.equal(record.startAt, '2027-03-07T00:07:00+05:30');
  assert.equal(record.endAt, '2027-03-07T00:57:00+05:30');
  assert.equal(record.recommendedStart, null, 'A sourced interval does not imply one best instant');
  assert.equal(muhurta('2027-03-07T18:29:59Z').length, 1);
  assert.deepEqual(muhurta('2027-03-07T18:30:00Z'), []);
});

test('same zone does not mean same puja time: never substitute nearby cities or another tradition', () => {
  const now = '2027-03-03T01:00:00Z';
  const [mumbai] = muhurta(now, 'mumbai');
  assert.equal(mumbai.startAt, '2027-03-07T00:25:00+05:30');
  assert.equal(mumbai.endAt, '2027-03-07T01:14:00+05:30');
  assert.deepEqual(muhurta(now, 'noida'), []);
  assert.deepEqual(selectPujaMuhurta(registry, { now }), []);
  assert.deepEqual(selectPujaMuhurta(registry, { now, cityId: delhi, traditionId: 'different-tradition' }), []);
  assert.equal(selectPujaMuhurta(registry, { now, cityId: delhi, traditionId: 'nishita-kaal' }).length, 1);
});

test('city chooser can remain hidden before and after the publish window', () => {
  const cities = now => listPujaCities(registry, { now, openOnly: true });
  assert.deepEqual(cities('2027-02-27T18:29:59Z'), []);
  assert.deepEqual(cities('2027-02-27T18:30:00Z').map(c => c.id), ['mumbai', 'new-delhi']);
  assert.deepEqual(cities('2027-03-07T18:30:00Z'), []);
  assert.deepEqual(cities('2027-10-21T18:30:00Z').map(c => c.id), ['new-delhi']);
});

test('Diwali timing is visible through the separately sourced Bhaiya Dooj end date', () => {
  const select = now => muhurta(now, delhi, 'diwali');
  assert.deepEqual(select('2027-10-21T18:29:59Z'), []);
  const [diwali] = select('2027-10-21T18:30:00Z');
  assert.equal(diwali.startAt, '2027-10-29T18:34:00+05:30');
  assert.equal(diwali.endAt, '2027-10-29T19:05:00+05:30');
  assert.equal(diwali.festivalEnd, '2027-10-31');
  assert.equal(select('2027-10-31T18:29:59Z').length, 1);
  assert.deepEqual(select('2027-10-31T18:30:00Z'), []);
});

test('missing/ambiguous evidence, unrelated recommendation or local timestamp drift fails closed', () => {
  const [record] = registry.records;
  const now = '2027-03-03T12:00:00Z';
  const get = records => selectPujaMuhurta({ ...registry, records }, { now, cityId: delhi });
  for (const bad of [
    { status: 'unreviewed' }, { sources: [] }, { sources: [{ url: 'http://example.invalid', label: 'Not HTTPS', pinpoint: 'row 2' }] },
    { pujaDate: '2027-02-31' }, { startAt: '2027-03-07T00:07:00Z' }, { startAt: '2027-03-07T01:07:00+05:30' },
    { festivalEnd: '2027-03-06' }, { recommendedStart: { at: record.startAt, rule: 'No evidence' } },
    { recommendedStart: { at: record.endAt, rule: 'Outside', source: record.sources[0] } }
  ]) assert.deepEqual(get([{ ...record, ...bad }]), [], JSON.stringify(bad));
  assert.deepEqual(get([record, record]), []);
  assert.deepEqual(get([record, { ...record, id: 'ambiguous-second-record' }]), []);
  assert.deepEqual(selectPujaMuhurta(null, { now, cityId: delhi }), []);
  assert.deepEqual(selectPujaMuhurta(registry, { now: '2027-03-03', cityId: delhi }), []);
  const publishedRecommendation = { at: record.startAt, rule: 'Test rule', source: record.sources[0] };
  assert.deepEqual(get([{ ...record, recommendedStart: publishedRecommendation }])[0].recommendedStart, publishedRecommendation);
});

test('next refresh follows the venue date, including a DST transition and milliseconds', () => {
  assert.equal(nextPujaMidnightDelay('2027-03-07T18:29:59Z'), 1000);
  assert.equal(nextPujaMidnightDelay(new Date('2027-03-07T18:29:59.712Z')), 288);
  assert.equal(nextPujaMidnightDelay('2027-03-07T18:30:00Z'), 24 * 3600000);
  assert.equal(nextPujaMidnightDelay('2027-03-14T05:00:00Z', 'America/New_York'), 23 * 3600000);
  assert.equal(nextPujaMidnightDelay('2027-03-07'), null);
  assert.equal(nextPujaMidnightDelay('2027-03-07T18:30:00Z', 'NoSuch/City'), null);
});

test('public coverage description contains no dates, timing values or unverified records', () => {
  const data = structuredClone(registry);
  data.records.push({ ...data.records[0], id: 'unverified-extra', status: 'draft' });
  const coverage = describePujaCoverage(data);
  assert.equal(coverage.recordCount, 3);
  assert.deepEqual(coverage.cities.map(c => c.label), ['Mumbai', 'New Delhi']);
  assert.doesNotMatch(JSON.stringify(coverage), /2027|startAt|endAt|observanceDate/);
});
