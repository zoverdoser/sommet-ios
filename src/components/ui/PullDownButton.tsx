import React from 'react';
import { Platform, requireNativeComponent, type ColorValue, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { useThemeMode } from '../../theme/ThemeModeContext';
import { useV3Theme } from '../../theme/v3';

type ChoiceValue = string | number;
export type PullDownChoice<Value extends ChoiceValue> = {
  value: Value;
  label: string;
  disabled?: boolean;
  destructive?: boolean;
};

type NativeProps = ViewProps & {
  choices: PullDownChoice<ChoiceValue>[];
  selectedValue?: ChoiceValue;
  label: string;
  menuTitle?: string;
  compact?: boolean;
  enabled: boolean;
  foregroundColor: ColorValue;
  darkAppearance: boolean;
  onChoiceSelect: (event: NativeSyntheticEvent<{ value: ChoiceValue }>) => void;
};
const NativePullDownButton = Platform.OS === 'ios'
  ? requireNativeComponent<NativeProps>('SommetPullDownButton')
  : null;

export function PullDownButton<Value extends ChoiceValue>({
  choices, selectedValue, label, menuTitle, compact, disabled, onSelect, style,
}: Pick<NativeProps, 'label' | 'menuTitle' | 'compact' | 'style'> & {
  choices: PullDownChoice<Value>[];
  selectedValue?: Value;
  disabled?: boolean;
  onSelect: (value: Value) => void;
}) {
  const { isDark } = useThemeMode();
  const theme = useV3Theme();
  if (!NativePullDownButton) return null;

  return <NativePullDownButton
    style={style}
    label={label}
    choices={choices}
    selectedValue={selectedValue}
    menuTitle={menuTitle}
    compact={compact}
    enabled={!disabled && choices.length > 0}
    foregroundColor={theme.text}
    darkAppearance={isDark}
    onChoiceSelect={({ nativeEvent }) => {
      const choice = choices.find(item => item.value === nativeEvent.value);
      if (choice && !choice.disabled && !disabled) onSelect(choice.value);
    }}
  />;
}
