import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { Toggle } from '../../components/ui/primitives';
import type { ExerciseMode } from '../../services/CustomModesReader';
import { readCustomModes, writeCustomModeAppLogging } from '../../services/CustomModesService';
import SportModesScreen from '../SportModesScreen';

const { act, create } = require('react-test-renderer');

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
  useNavigation: () => ({}),
  useRoute: () => ({ params: { variant: 'Loon', overBle: true } }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null }));
jest.mock('../../components/ui/AdaptiveModal', () => ({ AdaptiveModal: () => null }));
jest.mock('../../components/ui/Icon', () => () => null);
jest.mock('../../components/WatchFacePreview', () => ({ WatchFacePreview: () => null }));
jest.mock('../../services/AmbitLegacySportModes', () => ({}));
jest.mock('../../services/CustomModesService', () => ({
  readCustomModes: jest.fn(),
  writeCustomModeAppLogging: jest.fn(),
}));
jest.mock('../../services/SportModeManage', () => ({ readSportModes: async () => null }));

function mode(name: string, customModeId: number, appRules: ExerciseMode['appRules']): ExerciseMode {
  return {
    settings: {
      name, customModeId, activityId: 1, useHw: 0, altiBaroMode: 0, recordingInterval: 1,
      autolap: 0, hrHigh: 170, hrLow: 120, hrLimitsUse: 0,
    },
    displays: [],
    appRules,
  };
}

test('App logging appears inside the selected mode and uses the checked state read back from the watch', async () => {
  const hiking = mode('徒步', 2, [
    { appIndex: 0, enabled: true, logging: false, logOffset: 0 },
    { appIndex: 1, enabled: false, logging: false, logOffset: 0 },
  ]);
  const running = mode('跑步', 3, []);
  jest.mocked(readCustomModes).mockImplementation(async (onState, _overBle, includeAppNames) => {
    onState({ phase: 'done', modes: [hiking, running], appNames: includeAppNames ? ['Grade', 'Other'] : undefined });
  });
  jest.mocked(writeCustomModeAppLogging).mockImplementation(async (_target, logging) => {
    hiking.appRules[0] = { ...hiking.appRules[0], logging };
    return { ok: true };
  });

  let tree: ReturnType<typeof create>;
  await act(async () => { tree = create(<SportModesScreen />); });
  const loggingToggles = () => tree.root.findAllByType(Toggle)
    .filter((node: any) => node.props.accessibilityLabel?.startsWith('Record output from'));
  const openMode = async (name: string) => {
    const row = tree.root.findAllByType(TouchableOpacity).find((node: any) =>
      node.findAllByType(Text).some((text: any) => text.props.children === name));
    await act(async () => row.props.onPress());
  };

  expect(loggingToggles()).toHaveLength(0);
  await openMode('徒步');
  expect(loggingToggles()).toHaveLength(1);
  expect(loggingToggles()[0].props).toMatchObject({ value: false, accessibilityLabel: 'Record output from Grade' });
  await act(async () => loggingToggles()[0].props.onValueChange(true));
  expect(writeCustomModeAppLogging).toHaveBeenCalledWith({
    modeIndex: 0, modeId: 2, modeName: '徒步', slot: 0, appIndex: 0,
  }, true, true);
  expect(loggingToggles()[0].props.value).toBe(true);

  const back = tree.root.findAllByType(TouchableOpacity).find((node: any) =>
    node.findAllByType(Text).some((text: any) => text.props.children === 'Sport Modes'));
  await act(async () => back.props.onPress());
  await openMode('跑步');
  expect(loggingToggles()).toHaveLength(0);
  expect(tree.root.findAllByType(Text).some((node: any) =>
    node.props.children === 'Add a Suunto App to a display in this mode to record its output.')).toBe(true);
  await act(async () => tree.unmount());
});
