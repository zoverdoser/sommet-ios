import { decode, encodeBody } from '../SportModeCodec';
import { labelRuleOutputs, resolveRuleLabels, ruleSeriesList } from '../RuleOutputs';
import { appsUsedLength } from '../AppsCodec';
import modesFixture from './appinstall_fixture.json';
import appsFixture from './apps_fixture.json';

declare const Buffer: { from(data: string, encoding: string): Uint8Array };
const bytes = (data: string) => new Uint8Array(Buffer.from(data, 'base64'));

test('labels use the logged rules in slot order and keep numbering across a missing app', () => {
  const modes = decode(bytes(modesFixture.before));
  const mode = modes.exercise_modes[0];
  mode.Rules = [
    { RuleIdx: 2, UseRule: true, LogRule: false },
    { RuleIdx: 4, UseRule: true, LogRule: true },
    { RuleIdx: 999, UseRule: true, LogRule: true },
    { RuleIdx: 10, UseRule: true, LogRule: true },
  ];
  const apps = bytes(appsFixture.dumpUsed);
  expect(appsUsedLength(apps)).toBe(apps.length);
  expect(appsUsedLength(new Uint8Array(10).fill(0xff))).toBe(0);
  const labels = resolveRuleLabels(encodeBody(modes), apps);
  const sample = { times: [0, 2.5], values: [-3, 6] };
  expect(labelRuleOutputs({
    sportmode: mode.Settings.CustomModeID,
    series: { ruleoutput1: sample, ruleoutput2: sample, ruleoutput3: sample },
  }, labels)).toEqual({
    ruleoutput1: { ...sample, label: 'Half-marathon time' },
    ruleoutput2: { ...sample, label: 'App output 2' },
    ruleoutput3: { ...sample, label: 'Current incline' },
  });
});

test('the chart list preserves slot order and single samples and skips invalid coordinates', () => {
  const single = { label: 'One sample', times: [8], values: [0] };
  expect(ruleSeriesList({
    ruleoutput2: single,
    ruleoutput1: { label: 'Broken', times: [0], values: [0, 4] },
    ruleoutput3: { label: 'Time is missing', times: [null], values: [1] },
    ruleoutput5: { label: 'Valid', times: [3, 4], values: [-3, 7] },
  })).toEqual([
    { slot: 'ruleoutput2', ...single },
    { slot: 'ruleoutput5', label: 'Valid', times: [3, 4], values: [-3, 7] },
  ]);
});
