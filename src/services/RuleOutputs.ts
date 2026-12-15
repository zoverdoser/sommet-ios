import { decodeApps } from './AppsCodec';
import { decode } from './SportModeCodec';

const SLOTS = ['ruleoutput1', 'ruleoutput2', 'ruleoutput3', 'ruleoutput4', 'ruleoutput5'] as const;
type Slot = typeof SLOTS[number];

interface Samples {
  times: number[];
  values: number[];
}

export interface LoggedRuleOutputs {
  sportmode: number | null;
  series: Partial<Record<Slot, Samples>>;
}

export interface RuleSeries extends Samples {
  label: string;
}

export type RuleOutputMap = Partial<Record<Slot, RuleSeries>>;
export type RuleLabels = ReadonlyMap<number, readonly string[]>;

/** A logged slot is the next enabled LogRule for that mode, in watch order. An app missing
 * from the current Apps region still occupies its slot, so later rules keep their labels. */
export function resolveRuleLabels(customModes: Uint8Array, apps: Uint8Array): RuleLabels {
  const entries = decodeApps(apps);
  return new Map(decode(customModes).exercise_modes.map(mode => [
    mode.Settings.CustomModeID,
    mode.Rules.filter(rule => rule.LogRule).map(rule => entries[rule.RuleIdx]?.name ?? ''),
  ]));
}

export function labelRuleOutputs(log: LoggedRuleOutputs, labels?: RuleLabels): RuleOutputMap {
  const names = log.sportmode === null ? undefined : labels?.get(log.sportmode);
  const out: RuleOutputMap = {};
  SLOTS.forEach((slot, index) => {
    const samples = log.series[slot];
    if (samples) out[slot] = { ...samples, label: names?.[index] || `App output ${index + 1}` };
  });
  return out;
}

/** Validate persisted samples before using them as chart coordinates. */
export function ruleSeriesList(data: unknown): Array<RuleSeries & { slot: Slot }> {
  if (!data || typeof data !== 'object') return [];
  const map = data as RuleOutputMap;
  return SLOTS.flatMap(slot => {
    const series = map[slot];
    if (!series || typeof series.label !== 'string' || !Array.isArray(series.times) ||
        !Array.isArray(series.values) || !series.values.length || series.values.length !== series.times.length ||
        !series.times.every(time => Number.isFinite(time) && time >= 0) ||
        !series.values.every(Number.isFinite)) return [];
    return [{ ...series, slot }];
  });
}
