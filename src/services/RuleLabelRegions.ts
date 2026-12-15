import { readCustomModesRaw, readRegion } from '../native/AmbitUsbModule';
import { appsUsedLength } from './AppsCodec';
import { base64ToBytes } from './Base64';
import { resolveRegion } from './MemoryMap';
import { resolveRuleLabels, type RuleLabels } from './RuleOutputs';

/** Read only the used portion of the connected watch's Apps region. */
export async function readWatchAppsRegion(): Promise<Uint8Array | undefined> {
  const region = await resolveRegion('Apps');
  if (!region) return undefined;
  const probe = base64ToBytes(await readRegion(region.base, Math.min(region.size, 8192)));
  const used = appsUsedLength(probe);
  if (!used || used > region.size) return undefined;
  return used <= probe.length ? probe.subarray(0, used) : base64ToBytes(await readRegion(region.base, used));
}

/** Read only regions declared by the connected watch. Models without Apps return no labels. */
export async function readRuleLabels(): Promise<RuleLabels | undefined> {
  const apps = await readWatchAppsRegion();
  if (!apps) return undefined;
  const customModes = base64ToBytes(await readCustomModesRaw());
  return resolveRuleLabels(customModes, apps);
}
