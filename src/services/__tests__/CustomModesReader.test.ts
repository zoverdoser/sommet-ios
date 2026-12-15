// Which sport-mode displays are the user's screens: the Sport Modes screen must count them as
// the desktop does (tools/custom_modes.py user_display_count).
// Android used to match the end of the display list against two known built-in "tails"; a
// mode whose list ended any other way had its built-in views counted as screens ("8/8" for a
// mode with 5). The images are the SuuntoLink capture SportModeCodec.test.ts replays.

import { decode as readModes } from '../CustomModesReader';
import { renameMode, writeField } from '../CustomModesWriter';
import { createSportMode, decode as decodeRegion, encodeBody } from '../SportModeCodec';
import { clearCustomModesCache } from '../CustomModesCache';
import { base64ToBytes as mockDecodeBase64, bytesToBase64 as mockEncodeBase64 } from '../Base64';
import capture from './sportmode_capture.json';

let mockWatchModes: Uint8Array;
jest.mock('../../native/AmbitUsbModule', () => ({
  readCustomModesRaw: async () => mockEncodeBase64(mockWatchModes),
  writeCustomModesRaw: async (payload: string) => { mockWatchModes = mockDecodeBase64(payload); },
}));

declare const Buffer: { from(data: string, encoding: string): Uint8Array };

const img = (i: number) => new Uint8Array(Buffer.from((capture as Record<string, string>)[String(i)], 'base64'));

// tools/custom_modes.py user_display_count() for every mode of every image, in order
// (generated 2026-10-24 from this same fixture).
const DESKTOP_COUNTS: Record<string, number[]> = {
  0: [3, 1, 5, 5, 4, 3, 4, 3, 3], 1: [3, 1, 5, 5, 4, 3, 4, 3, 3, 0], 2: [3, 1, 5, 5, 4, 3, 4, 3, 3, 1],
  3: [3, 1, 5, 5, 4, 3, 4, 3, 3, 1], 4: [3, 5, 5, 4, 3, 4, 3, 3, 1], 5: [3, 5, 5, 4, 3, 4, 3, 3, 1],
  6: [3, 5, 5, 4, 3, 4, 3, 3], 7: [3, 5, 5, 4, 3, 4, 3, 3], 8: [3, 5, 5, 4, 3, 4, 3, 3],
  9: [3, 5, 5, 4, 3, 4, 3, 3], 10: [3, 5, 5, 4, 3, 4, 3, 3], 11: [3, 5, 5, 4, 3, 4, 3, 3],
  12: [3, 5, 5, 4, 3, 4, 3, 3, 0], 13: [3, 5, 5, 4, 3, 4, 3, 3, 1], 14: [3, 5, 5, 4, 3, 4, 3, 3, 1],
  15: [3, 5, 5, 4, 3, 4, 3, 3, 1], 16: [3, 5, 5, 4, 3, 4, 3, 3, 1],
};

const userCount = (bytes: Uint8Array) =>
  readModes(bytes).exerciseModes.map(m => m.displays.filter(d => !d.isBuiltIn).length);

describe('CustomModesReader user screens', () => {
  test('every capture image counts the same screens as the desktop', () => {
    for (let i = 0; i <= 16; i++) expect(userCount(img(i))).toEqual(DESKTOP_COUNTS[i]);
  });

  test('screens are numbered from 1 and built-in views have no number', () => {
    for (const mode of readModes(img(0)).exerciseModes) {
      mode.displays.forEach((d, i) => {
        expect(d.isBuiltIn).toBe(d.type !== 10);
        expect(d.screenNumber).toBe(d.isBuiltIn ? null : i + 1);
      });
    }
  });

  test('a mode whose list ends in an unknown way still counts only its own screens', () => {
    // Drop the last built-in view of every mode: no list ends in a known tail any more, which
    // is the case the old rule got wrong.
    const region = decodeRegion(img(0));
    for (const mode of region.exercise_modes) mode.Displays.pop();
    expect(userCount(encodeBody(region))).toEqual(DESKTOP_COUNTS[0]);
  });

  test('a Type 33 screen is editable and keeps its original display index', () => {
    const region = decodeRegion(img(0));
    region.exercise_modes[0].Displays[1].Type = 33;

    const { displays } = readModes(encodeBody(region)).exerciseModes[0];
    expect(displays[1]).toMatchObject({ type: 33, isBuiltIn: false, screenNumber: 2 });
    expect(displays.filter(d => !d.isBuiltIn)).toHaveLength(DESKTOP_COUNTS[0][0]);
  });
});

function imageWithRunningName(nameBytes: Uint8Array): Uint8Array {
  const image = img(0);
  const originalName = Buffer.from('Running\0', 'ascii');
  let matches = 0;
  for (let offset = 4; offset <= image.length - 64; offset++) {
    const tag = image[offset - 4] | (image[offset - 3] << 8);
    if ((tag !== 0x103 && tag !== 0x215) || !originalName.every((byte, i) => image[offset + i] === byte)) continue;
    image.fill(0, offset, offset + 64);
    image.set(nameBytes, offset);
    matches++;
  }
  expect(matches).toBe(2);
  return image;
}

describe('CustomModes names', () => {
  beforeEach(clearCustomModesCache);

  test('reads UTF-8 names in the exercise settings and the watch menu', () => {
    const name = '山地跑步';
    const image = imageWithRunningName(Buffer.from(name, 'utf8'));
    const display = readModes(image);
    const region = decodeRegion(image);

    expect(display.exerciseModes[3].settings.name).toBe(name);
    expect(display.sportModes[0].name).toBe(name);
    expect(region.exercise_modes[3].Settings.Name).toBe(name);
    expect(region.sport_modes[0].Name).toBe(name);
    const encoded = encodeBody(region);
    expect(encoded).toEqual(image.subarray(0, encoded.length));
  });

  test('a Chinese name read from the watch can identify a mode when editing it', async () => {
    const name = '山地跑步';
    mockWatchModes = imageWithRunningName(Buffer.from(name, 'utf8'));

    await expect(writeField(name, { Autolap: 250 })).resolves.toMatchObject({ ok: true });
    expect(readModes(mockWatchModes).exerciseModes[3].settings).toMatchObject({ name, autolap: 250 });

    const newName = '户外跑步';
    await expect(renameMode(name, newName)).resolves.toMatchObject({ ok: true });
    expect(readModes(mockWatchModes).exerciseModes[3].settings.name).toBe(newName);
    expect(readModes(mockWatchModes).sportModes[0].name).toBe(newName);
  });

  test('a structural edit keeps old Latin-9 names byte-for-byte and writes new names as UTF-8', () => {
    const image = imageWithRunningName(new Uint8Array([0xc9, 0x74, 0xe9, 0x20, 0xa4]));
    const legacyName = 'Été €';
    expect(readModes(image).exerciseModes[3].settings.name).toBe(legacyName);
    const original = decodeRegion(image);
    const encoded = encodeBody(original);
    expect(encoded).toEqual(image.subarray(0, encoded.length));

    const [, , committed] = createSportMode(original, '山地跑步', 1, { variant: 'Emu' });
    const result = decodeRegion(encodeBody(committed));
    expect(result.exercise_modes[3].Settings.Name).toBe(legacyName);
    expect(result.sport_modes[0].Name).toBe(legacyName);
    const rebuilt = encodeBody(result);
    expect(Array.from(rebuilt).filter((byte, offset) =>
      byte === 0xc9 && rebuilt[offset + 1] === 0x74 && rebuilt[offset + 2] === 0xe9 &&
      rebuilt[offset + 3] === 0x20 && rebuilt[offset + 4] === 0xa4)).toHaveLength(2);
    expect(result.exercise_modes[result.exercise_modes.length - 1].Settings.Name).toBe('山地跑步');
    expect(result.sport_modes[result.sport_modes.length - 1].Name).toBe('山地跑步');
  });
});
