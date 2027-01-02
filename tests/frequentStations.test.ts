import assert from 'node:assert/strict';
import test from 'node:test';
import { addStationAnalysis, frequentStations, loadStationCounts } from '../src/utils/frequentStations';

test('starts with the four popular hubs and ranks analyzed stations', () => {
  assert.deepEqual(frequentStations({}), ['CSMT', 'Dadar', 'Andheri', 'Thane']);
  const afterFirst = addStationAnalysis({}, ['Kurla', 'Bhandup'], null);
  const afterSecond = addStationAnalysis(afterFirst, ['Kurla', 'Dadar'], null);
  assert.deepEqual(frequentStations(afterSecond), ['Kurla', 'Bhandup', 'Dadar', 'CSMT']);
  assert.deepEqual(afterFirst, { Kurla: 1, Bhandup: 1 });
});

test('persists counts and ignores unknown stations or malformed values', () => {
  let value: string | null = '{"Dadar":2,"CSMT":"12","Unknown":300,"Thane":-1}';
  const storage = {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next; },
  };
  assert.deepEqual(loadStationCounts(storage), { Dadar: 2 });
  addStationAnalysis(loadStationCounts(storage), ['Andheri', 'Andheri', 'Unknown'], storage);
  assert.deepEqual(loadStationCounts(storage), { Dadar: 2, Andheri: 1 });
  value = '{';
  assert.deepEqual(loadStationCounts(storage), {});
});

test('localStorage failures never prevent analysis or in-memory suggestions', () => {
  const blocked = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  assert.deepEqual(loadStationCounts(blocked), {});
  const counts = addStationAnalysis({}, ['Bhandup', 'Kurla'], blocked);
  assert.deepEqual(frequentStations(counts), ['Bhandup', 'Kurla', 'CSMT', 'Dadar']);
});

test('counts the extra destinations offered by the route planner', () => {
  const stations = ['BKC', 'Lokmanya Tilak Terminus'];
  assert.deepEqual(frequentStations(addStationAnalysis({}, stations, null)).slice(0, 2), stations);
});
