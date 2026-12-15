import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import ActivityPanel from '../activity/ActivityPanel';
import RuleOutputChart from '../activity/RuleOutputChart';
import { getStreams } from '../../services/ActivityStreamsService';
import { readRuleOutputs } from '../../services/GpxService';

const { act, create } = require('react-test-renderer');

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}) }));
jest.mock('react-native-webview', () => ({ WebView: 'MockActivityWebView' }));
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'svg', Circle: 'circle', Line: 'line', Path: 'path', Text: 'text',
}));
jest.mock('../../database/db', () => ({ getAllActivities: async () => [] }));
jest.mock('../../services/ActivityStreamsService', () => ({
  getStreams: jest.fn(), getZoneGroups: async () => [], getPlanned: async () => [],
}));
jest.mock('../../services/GpxService', () => ({ readRuleOutputs: jest.fn() }));
jest.mock('../../services/SplitMove', () => ({ splitMove: jest.fn() }));
jest.mock('../RouteElevationProfile', () => ({ RouteElevationProfile: () => null }));
jest.mock('../CompactMetricGrid', () => ({ CompactMetricGrid: () => null }));

const activity = {
  id: '20261213T104000', synced_at: 1, gpx_path: '', date: '2026-12-13T10:40:00Z',
  duration_s: 600, distance_m: 1800, d_plus: 0, activity_type: 'Running',
};

async function renderPanel() {
  let tree: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<ActivityPanel activity={activity} meta={null} hasMap={false} mapView={null}
      onHover={() => {}} onStretch={() => {}} onColoured={() => {}} />);
  });
  return tree!;
}

test('the Activity Charts card still shows logged app outputs without standard streams or a local GPX', async () => {
  jest.mocked(getStreams).mockResolvedValue(null);
  jest.mocked(readRuleOutputs).mockResolvedValue([
    { slot: 'ruleoutput1', label: 'Running efficiency', times: [2], values: [42] },
  ]);
  const tree = await renderPanel();

  expect(readRuleOutputs).toHaveBeenCalledWith(activity.id);
  expect(tree.root.findAllByType(Text).map((node: any) => node.props.children)).toContain('Activity Charts');
  expect(tree.root.findByType(RuleOutputChart).props.series.label).toBe('Running efficiency');
  await act(async () => tree.unmount());
});

test('chart metric checkboxes can be selected and cleared independently', async () => {
  jest.mocked(getStreams).mockResolvedValue({ streams: { t: [0, 1], hr: [128, 152], cad: [84, 93] } });
  jest.mocked(readRuleOutputs).mockResolvedValue([]);
  const tree = await renderPanel();
  const choices = () => tree.root.findAllByType(TouchableOpacity).filter((node: any) => node.props.accessibilityRole === 'checkbox');
  const checked = () => choices().map((node: any) => node.props.accessibilityState.checked);

  expect(checked()).toEqual([true, false]);
  await act(async () => choices()[1].props.onPress());
  expect(checked()).toEqual([true, true]);
  await act(async () => choices()[0].props.onPress());
  expect(checked()).toEqual([false, true]);
  await act(async () => tree.unmount());
});
