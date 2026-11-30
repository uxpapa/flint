import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Rect } from 'react-native-svg';

import { Brand, Radius } from '@/constants/theme';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Dark grounds with a slight colour cast, so neighbouring venues are told apart at a glance. */
const GROUNDS: [string, string][] = [
  ['#101010', '#1E2A12'],
  ['#0E0E10', '#14243A'],
  ['#100E0E', '#3A1A14'],
  ['#0D100F', '#0F3328'],
  ['#0F0E12', '#2A1B3D'],
  ['#10100D', '#3A3110'],
];

/**
 * Venue cover drawn in code: a floodlit pitch seen at an angle. Stands in for
 * photography until venues upload their own, and stays the fallback after.
 * Always dark, in both themes — children sit on top and should use light text.
 */
export function PitchCover({
  seed,
  height = 168,
  children,
  style,
  rounded = true,
}: {
  seed: string;
  height?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  rounded?: boolean;
}) {
  const h = hash(seed);
  const [from, to] = GROUNDS[h % GROUNDS.length];
  const tilt = -18 + ((h >> 4) % 5) * 3;
  const shift = ((h >> 8) % 60) - 30;
  const line = { stroke: Brand.volt, strokeWidth: 2.5, fill: 'none' as const };

  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: from }, rounded && { borderRadius: Radius.lg }, style]}>
      <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg
        style={StyleSheet.absoluteFill}
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden>
        <G opacity={0.5} transform={`translate(${250 + shift} 100) rotate(${tilt}) skewX(-24)`}>
          <Rect x={-150} y={-95} width={300} height={190} {...line} />
          <Line x1={0} y1={-95} x2={0} y2={95} {...line} />
          <Circle cx={0} cy={0} r={34} {...line} />
          <Rect x={-150} y={-42} width={46} height={84} {...line} />
          <Rect x={104} y={-42} width={46} height={84} {...line} />
        </G>
      </Svg>
      {/* Scrim so text along the bottom keeps its contrast. */}
      <LinearGradient
        colors={['rgba(10,10,10,0)', 'rgba(10,10,10,0.88)']}
        start={{ x: 0, y: 0.25 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}
