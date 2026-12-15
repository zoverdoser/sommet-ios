import {
  connect, disconnect, readCustomModesRaw, readMemoryMapRaw, readRegion, writeCustomModesRaw,
} from '../../native/AmbitUsbModule';
import { buildAppsRegion } from '../AppsCodec';
import { base64ToBytes, bytesToBase64 } from '../Base64';
import { clearCustomModesCache, getCustomModesCache } from '../CustomModesCache';
import { decode as readModes } from '../CustomModesReader';
import { readCustomModes, type ReadCustomModesState, writeCustomModeAppLogging } from '../CustomModesService';
import type { AppLoggingTarget } from '../CustomModesWriter';
import { decode, encodeRegion } from '../SportModeCodec';
import capture from './sportmode_capture.json';

jest.mock('../../native/AmbitUsbModule', () => ({
  connect: jest.fn(),
  disconnect: jest.fn(async () => undefined),
  readCustomModesRaw: jest.fn(),
  readMemoryMapRaw: jest.fn(),
  readRegion: jest.fn(),
  writeCustomModesRaw: jest.fn(),
}));
jest.mock('../AmbitSettingsService', () => ({ isAmbit12: () => false }));
jest.mock('../AmbitLegacySportModes', () => ({}));

let watch: Uint8Array;
let target: AppLoggingTarget;

beforeEach(() => {
  jest.clearAllMocks();
  clearCustomModesCache();
  const region = decode(base64ToBytes(capture['0']));
  const rule = { RuleIdx: 0, UseRule: true, LogRule: false };
  region.exercise_modes[2].Rules = [{ ...rule, UseRule: false }, { ...rule }];
  region.exercise_modes[3].Rules = [{ ...rule }];
  watch = encodeRegion(region, 12288);
  target = {
    modeIndex: 2,
    modeId: region.exercise_modes[2].Settings.CustomModeID >>> 0,
    modeName: region.exercise_modes[2].Settings.Name,
    slot: 1,
    appIndex: 0,
  };
  jest.mocked(readCustomModesRaw).mockImplementation(async () => bytesToBase64(watch));
  jest.mocked(writeCustomModesRaw).mockImplementation(async data => {
    watch = base64ToBytes(data);
    return true;
  });
});

test('resolves installed app names and reads each mode’s own switch value', async () => {
  const apps = buildAppsRegion([], { name: 'Grade', binary: new Uint8Array([1]) });
  const map = Uint8Array.from([
    ...Array.from('Apps\0a\0', ch => ch.charCodeAt(0)),
    0xc0, 0x27, 0x09, 0, 0x40, 0x0d, 0x03, 0,
  ]);
  jest.mocked(readMemoryMapRaw).mockResolvedValue(bytesToBase64(map));
  jest.mocked(readRegion).mockResolvedValue(bytesToBase64(apps));
  let loaded: ReadCustomModesState | undefined;

  await readCustomModes(state => { if (state.phase === 'done') loaded = state; }, true, true);

  expect(loaded?.appNames).toEqual(['Grade']);
  expect(loaded?.modes?.[2].appRules).toMatchObject([
    { appIndex: 0, enabled: false, logging: false },
    { appIndex: 0, enabled: true, logging: false },
  ]);
  expect(loaded?.modes?.[3].appRules).toMatchObject([{ appIndex: 0, enabled: true, logging: false }]);
  expect(connect).not.toHaveBeenCalled();
});

test('writes just the selected mode and app’s LogRule byte and verifies both directions', async () => {
  const original = watch;
  const offset = readModes(original).exerciseModes[2].appRules[1].logOffset;
  expect(await writeCustomModeAppLogging(target, true, true)).toEqual({ ok: true });

  const expected = new Uint8Array(original);
  expected[offset] = 1;
  expect(watch).toEqual(expected);
  expect(getCustomModesCache()).toEqual(expected);
  const changed = decode(watch).exercise_modes;
  expect(changed[2].Rules.map(rule => rule.LogRule)).toEqual([false, true]);
  expect(changed[3].Rules.map(rule => rule.LogRule)).toEqual([false]);
  expect(readCustomModesRaw).toHaveBeenCalledTimes(2);

  expect(await writeCustomModeAppLogging(target, false, true)).toEqual({ ok: true });
  expect(watch).toEqual(original);
  expect(connect).not.toHaveBeenCalled();
  expect(disconnect).not.toHaveBeenCalled();
});

test('skips unchanged values and refuses disabled or stale selections', async () => {
  expect(await writeCustomModeAppLogging(target, false, true)).toEqual({ ok: true });
  expect(await writeCustomModeAppLogging({ ...target, slot: 0 }, true, true)).toMatchObject({ ok: false });
  expect(await writeCustomModeAppLogging({ ...target, appIndex: 2 }, true, true)).toMatchObject({ ok: false });
  expect(await writeCustomModeAppLogging({ ...target, modeId: target.modeId + 1 }, true, true)).toMatchObject({ ok: false });
  expect(writeCustomModesRaw).not.toHaveBeenCalled();
});

test('reports a readback mismatch without caching the requested change', async () => {
  jest.mocked(writeCustomModesRaw).mockResolvedValueOnce(true);

  await expect(writeCustomModeAppLogging(target, true, true)).resolves.toMatchObject({
    ok: false, error: expect.stringContaining('did not confirm'),
  });
  expect(getCustomModesCache()).toBeNull();
  expect(readModes(watch).exerciseModes[2].appRules[1].logging).toBe(false);
});
