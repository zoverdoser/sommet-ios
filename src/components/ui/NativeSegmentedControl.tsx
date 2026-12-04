import React from 'react';
import { Platform, requireNativeComponent, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { useThemeMode } from '../../theme/ThemeModeContext';
import { SegmentedControl } from './primitives';

type NativeProps = ViewProps & {
  segmentTitles: string[];
  activeIndex: number;
  darkAppearance: boolean;
  onSegmentChange: (event: NativeSyntheticEvent<{ index: number }>) => void;
};

const NativeControl = Platform.OS === 'ios'
  ? requireNativeComponent<NativeProps>('SommetSegmentedControl')
  : null;

export function NativeSegmentedControl({ options, index, onChange, style }: Pick<ViewProps, 'style'> & {
  options: string[];
  index: number;
  onChange: (index: number) => void;
}) {
  const { isDark } = useThemeMode();
  if (!NativeControl) {
    return <SegmentedControl tabs options={options} index={index} onChange={onChange} style={style} />;
  }
  return <NativeControl
    style={style}
    segmentTitles={options}
    activeIndex={index}
    darkAppearance={isDark}
    onSegmentChange={({ nativeEvent }) => onChange(nativeEvent.index)}
  />;
}
