import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Defs, RadialGradient, Stop, Ellipse } from 'react-native-svg';
import { Snowflake } from 'lucide-react-native';

export const isNewYearSeason = (date = new Date()) => date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 15);
const hidden = { pointerEvents: 'none', accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };

export function WinterLights({ style }) {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={[styles.lights, style]}>
		<Svg width="100%" height="22" viewBox="0 0 340 22" preserveAspectRatio="none">
			<Path d="M0 2 Q42 23 85 2 Q127 23 170 2 Q212 23 255 2 Q297 23 340 2" stroke="#BA974D" strokeWidth=".65" fill="none" />
			{[17, 42, 68, 102, 127, 153, 187, 212, 238, 272, 297, 323].map((x, i) => <React.Fragment key={x}>
				<Circle cx={x} cy={i % 3 === 1 ? 14 : 9} r="5" fill="#F9C54D" opacity=".12" />
				<Circle cx={x} cy={i % 3 === 1 ? 14 : 9} r="2" fill="#F4C667" stroke="#FFF8D8" strokeWidth="1" />
			</React.Fragment>)}
		</Svg>
	</View>;
}

export function SantaHat({ style }) {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={[styles.hat, style]}>
		<Svg width="100%" height="100%" viewBox="0 0 60 48">
			<Path d="M12 31 Q13 6 36 5 Q52 5 55 25 Q45 14 36 18 L37 33Z" fill="#BE2034" />
			<Path d="M17 25 Q22 10 39 9 Q27 15 27 30Z" fill="#E43D48" />
			<Path d="M10 31 Q23 23 40 31" fill="none" stroke="#F6FAFE" strokeWidth="10" strokeLinecap="round" />
			<Circle cx="54" cy="26" r="6" fill="#F6FAFE" />
		</Svg>
	</View>;
}

export const WinterBackground = React.memo(function WinterBackground({ dark = false, top = 0, branches = true }) {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
		<LinearGradient colors={dark ? ['#132B42', '#0B1B30', '#081426'] : ['#EAF2F8', '#F5F8FC', '#FAFAF8']} locations={[0, .45, 1]} style={StyleSheet.absoluteFill} />
		<Svg width="100%" height="620" viewBox="0 0 400 620" preserveAspectRatio="xMidYMin slice" style={{ position: 'absolute', top: 0 }}>
			<Defs><RadialGradient id={dark ? 'winter-night-glow' : 'winter-day-glow'} cx="50%" cy="30%" rx="60%" ry="45%">
				<Stop offset="0" stopColor={dark ? '#528F9B' : '#FFFFFF'} stopOpacity={dark ? '.18' : '.75'} />
				<Stop offset="1" stopColor={dark ? '#528F9B' : '#FFFFFF'} stopOpacity="0" />
			</RadialGradient></Defs>
			<Ellipse cx="200" cy="180" rx="280" ry="300" fill={`url(#${dark ? 'winter-night-glow' : 'winter-day-glow'})`} />
			{Array.from({ length: 20 }, (_, i) => <Circle key={i} cx={(i * 79 + 23) % 400} cy={70 + (i * 61) % 490} r={i % 3 === 0 ? 1.4 : .8} fill={dark ? '#F2F7FC' : '#8BAFCB'} opacity={dark ? .28 : .2} />)}
		</Svg>
		{branches ? <WinterCorners top={top} /> : null}
		{[[5, 135, 18], [90, 200, 24], [50, 315, 15], [92, 440, 18], [3, 560, 22]].map(([left, y, size], i) => <Snowflake key={i} size={size} color={dark ? '#D9EAF7' : '#B8D2E8'} strokeWidth={1} style={{ position: 'absolute', left: `${left}%`, top: top + y, opacity: dark ? .28 : .45 }} />)}
	</View>;
});

export function WinterCorners({ top = 0, size = 80 }) {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
		<Image source={require('../../assets/seasonal/winter-pine.png')} style={[styles.pine, { left: -18, top, width: size, height: size }]} resizeMode="contain" />
		<Image source={require('../../assets/seasonal/winter-pine.png')} style={[styles.pine, { right: -18, top, width: size, height: size, transform: [{ scaleX: -1 }] }]} resizeMode="contain" />
	</View>;
}

export function WinterLogoFrame() {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={styles.logoFrame}>
		<Svg width="100%" height="100%" viewBox="0 0 190 130">
			<Defs><RadialGradient id="winter-logo-light" cx="50%" cy="50%" rx="50%" ry="50%">
				<Stop offset="0" stopColor="#F8CE68" stopOpacity=".13" /><Stop offset="1" stopColor="#F8CE68" stopOpacity="0" />
			</RadialGradient></Defs>
			<Ellipse cx="95" cy="65" rx="92" ry="63" fill="url(#winter-logo-light)" />
			{[[16, 46], [172, 40], [30, 98], [158, 100]].map(([x, y], i) => <Path key={i} d={`M${x - 3} ${y}h6 M${x} ${y - 3}v6`} stroke="#F3CF80" strokeWidth="1" opacity=".65" />)}
		</Svg>
	</View>;
}

export function WinterCardDecor({ lights = false }) {
	if (!isNewYearSeason()) return null;
	return <View {...hidden} style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 30 }]}>
		<View style={styles.snow} />
		{lights ? <WinterLights style={{ top: 4 }} /> : null}
		<Snowflake size={36} color="#CBE3F7" strokeWidth={1} style={styles.cardFlake} />
	</View>;
}

const styles = StyleSheet.create({
	pine: { position: 'absolute', width: 80, height: 80, opacity: .82 },
	logoFrame: { position: 'absolute', width: 190, height: 130, left: -25, top: -20 },
	lights: { position: 'absolute', top: 0, left: 0, right: 0, height: 22 },
	hat: { position: 'absolute', left: -4, top: -13, width: 35, height: 29, transform: [{ rotate: '-14deg' }], zIndex: 2 },
	snow: { position: 'absolute', top: 0, left: 28, right: 28, height: 2, borderRadius: 2, backgroundColor: '#EDF6FF' },
	cardFlake: { position: 'absolute', right: 56, top: 40, opacity: .09 },
});
