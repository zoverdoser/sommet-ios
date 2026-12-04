import React, { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { LockableScrollView } from '../components/ScrollLock';
import Icon from '../components/ui/Icon';
import { NativeSegmentedControl } from '../components/ui/NativeSegmentedControl';
import { Button } from '../components/ui/primitives';
import { useNavigationWatch } from '../navigation/MainTabs';
import { t } from '../i18n';
import { useReducedMotion } from '../theme/motion';
import { useV3Theme } from '../theme/v3';
import RouteScreen from './RouteScreen';

export default function RoutesAndPoisScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const theme = useV3Theme();
  const reduceMotion = useReducedMotion();
  const [section, setSection] = useState(0);
  const [openedPois, setOpenedPois] = useState(false);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const pager = useRef<ScrollView>(null);
  const selectedSection = useRef(0);
  const waitingForMomentum = useRef(false);
  const watch = useNavigationWatch();
  const isRoutes = section === 0;

  function selectSection(next: number) {
    selectedSection.current = next;
    if (next === 1) setOpenedPois(true);
    setSection(next);
  }

  function tapSection(next: number) {
    waitingForMomentum.current = false;
    selectSection(next);
    pager.current?.scrollTo({ x: next * pageSize.width, animated: !reduceMotion });
  }

  function selectPageAtOffset(x: number) {
    if (pageSize.width > 0) selectSection(x >= pageSize.width / 2 ? 1 : 0);
  }

  function endDrag({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    // iOS reports the snapped destination even if releasing the drag produces no momentum.
    const target = nativeEvent.targetContentOffset;
    waitingForMomentum.current = !target;
    if (target) selectPageAtOffset(target.x);
  }

  useLayoutEffect(() => {
    if (pageSize.width > 0) {
      pager.current?.scrollTo({ x: selectedSection.current * pageSize.width, animated: false });
    }
  }, [pageSize.width]);

  useLayoutEffect(() => {
    if (!isRoutes) return;
    navigation.setOptions({
      headerRight: () => (
        <Pressable accessibilityRole="button" accessibilityLabel={t.routeImportTitle} style={styles.headerButton}
          onPress={() => navigation.navigate('RouteImport')}>
          <Icon name="routeAddStop" size={26} color={theme.text} />
        </Pressable>
      ),
    });
  }, [isRoutes, navigation, theme.text]);

  function openGarmin() {
    if (!watch.garmin) return;
    navigation.navigate(isRoutes ? 'GarminRoute' : 'GarminPoi', { info: watch.garmin });
  }

  const PoiScreen = !openedPois ? null : require('./PoiScreen').default;
  return (
    <View style={styles.root}>
      <View style={styles.controls}>
        <NativeSegmentedControl options={[t.routeScreenTitle, 'POIs']} index={section} onChange={tapSection} style={styles.segment} />
        {watch.garmin && (
          <Button label={isRoutes ? 'Garmin routes' : 'Garmin POIs'} icon="watch" variant="outline" onPress={openGarmin} />
        )}
      </View>
      <LockableScrollView
        ref={pager}
        style={styles.root}
        horizontal
        pagingEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        contentInsetAdjustmentBehavior="never"
        onLayout={({ nativeEvent: { layout: { width, height } } }) => {
          setPageSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
        }}
        onScrollBeginDrag={() => {
          waitingForMomentum.current = false;
          setOpenedPois(true);
        }}
        onScrollEndDrag={endDrag}
        onMomentumScrollEnd={({ nativeEvent }) => {
          if (!waitingForMomentum.current) return;
          waitingForMomentum.current = false;
          selectPageAtOffset(nativeEvent.contentOffset.x);
        }}
      >
        <View style={pageSize} accessibilityElementsHidden={!isRoutes}
          importantForAccessibility={isRoutes ? 'auto' : 'no-hide-descendants'}>
          <RouteScreen active={isRoutes} />
        </View>
        <View style={pageSize} accessibilityElementsHidden={isRoutes}
          importantForAccessibility={isRoutes ? 'no-hide-descendants' : 'auto'}>
          {PoiScreen && <PoiScreen watch={watch.watch} active={!isRoutes} embedded />}
        </View>
      </LockableScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  controls: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 4, gap: 6 },
  segment: { height: 44, alignSelf: 'stretch' },
  headerButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
