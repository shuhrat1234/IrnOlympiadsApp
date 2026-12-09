import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import { Check, Compass, ExternalLink, MapPin, Navigation, Search, X } from 'lucide-react-native';
import { fetchAllPages } from '../api/client';
import E from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Card, Field, Pill, SelectField, T, Tap } from './ui';
import BtsMapView from './BtsMapView';
import { colors, fonts, radius } from '../theme';

const MAX_POINTS = 40;

const L = {
	bts: { uz: 'BTS topshirish punkti', ru: 'Пункт выдачи BTS', en: 'BTS pickup point' },
	btsSelected: { uz: 'Tanlandi', ru: 'Выбран', en: 'Selected' },
	btsFindNearest: { uz: 'Eng yaqin filiallarni topish', ru: 'Найти ближайшие отделения', en: 'Find nearest branches' },
	btsLocating: { uz: 'Aniqlanmoqda...', ru: 'Определяем...', en: 'Locating...' },
	btsLocationActive: { uz: 'Joylashuvingiz aniqlandi', ru: 'Местоположение определено', en: 'Location detected' },
	btsLocationDenied: { uz: 'Geolokatsiyaga ruxsat berilmadi', ru: 'Доступ к геопозиции отклонён', en: 'Location permission denied' },
	btsLocationErr: { uz: "Joylashuvni aniqlab bo'lmadi", ru: 'Не удалось определить геопозицию', en: 'Could not determine location' },
	btsSearch: { uz: "Filial, shahar bo'yicha qidirish", ru: 'Поиск по филиалу, город', en: 'Search branch, city' },
	region: { uz: 'Viloyat', ru: 'Регион', en: 'Region' },
	allRegions: { uz: 'Barcha viloyatlar', ru: 'Все регионы', en: 'All regions' },
	btsEmpty: { uz: 'Punktlar topilmadi', ru: 'Пункты не найдены', en: 'No pickup points found' },
	btsMore: { uz: 'Yana {n} ta punkt — qidiruvni aniqlashtiring', ru: 'Ещё {n} пунктов — уточните поиск', en: '{n} more points — refine the search' },
	map: { uz: 'Xaritada', ru: 'На карте', en: 'Map' },
};

function calcDistanceKm(lat1, lon1, lat2, lon2) {
	const R = 6371;
	const dLat = ((lat2 - lat1) * Math.PI) / 180;
	const dLon = ((lon2 - lon1) * Math.PI) / 180;
	const a =
		Math.sin(dLat / 2) * Math.sin(dLat / 2) +
		Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
	return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function fmtDist(km) {
	if (km < 1) return `${Math.round(km * 1000)} m`;
	return `${km.toFixed(1)} km`;
}

export default function BtsPointPicker({ value, onChange, bare = false }) {
	const { tx, pick } = useLanguage();
	const { regions } = useAuth();
	const toast = useToast();
	const [points, setPoints] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [region, setRegion] = useState('all');
	const [userCoords, setUserCoords] = useState(null);
	const [locating, setLocating] = useState(false);

	useEffect(() => {
		let alive = true;
		fetchAllPages(E.BTS_POINTS, { page_size: 100 })
			.then((list) => alive && setPoints(list.filter((p) => p.is_active !== false)))
			.catch(() => {})
			.finally(() => alive && setLoading(false));
		return () => { alive = false; };
	}, []);

	const pointsWithDistance = useMemo(() => {
		return points.map((p) => {
			const lat = Number(p.latitude);
			const lng = Number(p.longitude);
			const distance =
				userCoords && !Number.isNaN(lat) && !Number.isNaN(lng) && lat !== 0 && lng !== 0
					? calcDistanceKm(userCoords.lat, userCoords.lng, lat, lng)
					: null;
			return { ...p, distance };
		});
	}, [points, userCoords]);

	const applyLocatedCoords = useCallback((coords) => {
		setUserCoords(coords);
		setRegion('all');
		const nearest = points
			.map((p) => {
				const lat = Number(p.latitude);
				const lng = Number(p.longitude);
				if (Number.isNaN(lat) || Number.isNaN(lng) || lat === 0 || lng === 0) return null;
				return { id: p.id, dist: calcDistanceKm(coords.lat, coords.lng, lat, lng) };
			})
			.filter(Boolean)
			.sort((a, b) => a.dist - b.dist)[0];
		if (nearest && !value && onChange) {
			onChange(nearest.id);
		}
	}, [points, value, onChange]);

	const handleFindNearest = useCallback(async () => {
		setLocating(true);
		try {
			if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
				navigator.geolocation.getCurrentPosition(
					(pos) => {
						applyLocatedCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
						setLocating(false);
					},
					(err) => {
						toast.error(err?.code === 1 ? tx(L.btsLocationDenied) : tx(L.btsLocationErr));
						setLocating(false);
					},
					{ enableHighAccuracy: true, timeout: 10000 }
				);
				return;
			}
			const { status } = await Location.requestForegroundPermissionsAsync();
			if (status !== 'granted') {
				toast.error(tx(L.btsLocationDenied));
				setLocating(false);
				return;
			}
			const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
			applyLocatedCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
		} catch {
			toast.error(tx(L.btsLocationErr));
		} finally {
			if (Platform.OS !== 'web') setLocating(false);
		}
	}, [applyLocatedCoords, toast, tx]);

	const regionOptions = useMemo(() => {
		const ids = [...new Set(points.map((p) => p.region).filter(Boolean))];
		const named = ids.map((id) => {
			const r = regions.find((x) => Number(x.id) === Number(id));
			return { value: String(id), label: (r && pick(r, 'name')) || points.find((p) => p.region === id)?.region_name || String(id) };
		});
		return [{ value: 'all', label: tx(L.allRegions) }, ...named.sort((a, b) => a.label.localeCompare(b.label))];
	}, [points, regions, pick, tx]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		const list = pointsWithDistance.filter(
			(p) => (region === 'all' || String(p.region) === region) && (!q || `${p.name || ''} ${p.address || ''} ${p.region_name || ''}`.toLowerCase().includes(q))
		);
		if (userCoords) {
			return [...list].sort((a, b) => {
				if (a.distance === null) return 1;
				if (b.distance === null) return -1;
				return a.distance - b.distance;
			});
		}
		return list;
	}, [pointsWithDistance, region, search, userCoords]);

	const selected = pointsWithDistance.find((p) => String(p.id) === String(value));
	const shown = filtered.slice(0, MAX_POINTS);

	const inner = (
		<>
			{!bare ? (
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
					<Navigation size={16} color={colors.amber} />
					<T v="h3" style={{ flex: 1 }}>{tx(L.bts)}</T>
					{selected ? <Pill icon={Check} label={tx(L.btsSelected)} color={colors.green} bg={colors.greenSoft} /> : null}
				</View>
			) : null}

			{!userCoords ? (
				<Tap onPress={handleFindNearest} disabled={locating} style={[styles.nearestBtn, locating && { opacity: 0.7 }]}>
					{locating ? <ActivityIndicator size="small" color="#fff" /> : <Compass size={16} color="#fff" />}
					<T style={styles.nearestBtnText}>{locating ? tx(L.btsLocating) : tx(L.btsFindNearest)}</T>
				</Tap>
			) : (
				<View style={styles.locActiveRow}>
					<Compass size={14} color={colors.green} />
					<T v="small" style={{ flex: 1, color: colors.green, fontFamily: fonts.bold }}>{tx(L.btsLocationActive)}</T>
					<Tap onPress={() => setUserCoords(null)} style={styles.clear}><X size={13} color={colors.ink2} /></Tap>
				</View>
			)}

			<View style={{ gap: 8 }}>
				<Field icon={Search} value={search} onChangeText={setSearch} placeholder={tx(L.btsSearch)} autoCorrect={false} autoCapitalize="none" />
				<SelectField icon={MapPin} title={tx(L.region)} value={region} options={regionOptions} onChange={setRegion} />
			</View>

			{!loading && filtered.length > 0 ? (
				<BtsMapView points={filtered} selectedId={value} userCoords={userCoords} onSelect={onChange} />
			) : null}

			{selected ? (
				<View style={[styles.point, styles.pointOn]}>
					<View style={{ flex: 1 }}>
						<T v="strong" style={{ fontSize: 13.5 }}>{selected.name}</T>
						<T v="small" style={{ fontSize: 12 }}>{selected.address}</T>
					</View>
					{onChange ? <Tap onPress={() => onChange(null)} style={styles.clear}><X size={14} color={colors.ink2} /></Tap> : null}
				</View>
			) : null}

			{loading ? <ActivityIndicator color={colors.goldDeep} style={{ marginVertical: 12 }} /> : !filtered.length ? <T v="small" style={{ textAlign: 'center' }}>{tx(L.btsEmpty)}</T> : (
				<ScrollView style={styles.pointsList} nestedScrollEnabled showsVerticalScrollIndicator>
					<View style={{ gap: 6 }}>
						{shown.map((p) => {
							const on = String(p.id) === String(value);
							return (
								<Tap key={p.id} onPress={() => onChange?.(p.id)} scale={0.99} style={[styles.point, on && styles.pointOn]}>
									<View style={{ flex: 1 }}>
										<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
											<T v="strong" style={{ fontSize: 13.5 }}>{p.name}</T>
											{p.distance !== null ? (
												<View style={styles.distBadge}><T style={styles.distBadgeText}>{fmtDist(p.distance)}</T></View>
											) : null}
										</View>
										<T v="small" style={{ fontSize: 12 }}>{p.address}</T>
									</View>
									{p.latitude && p.longitude ? (
										<Tap onPress={() => Linking.openURL(`https://yandex.uz/maps/?pt=${p.longitude},${p.latitude}&z=16&l=map`).catch(() => {})} hitSlop={6} style={styles.clear} accessibilityLabel={tx(L.map)}>
											<ExternalLink size={13} color={colors.blue} />
										</Tap>
									) : null}
									{on ? <Check size={16} color={colors.green} /> : null}
								</Tap>
							);
						})}
						{filtered.length > shown.length ? <T v="small" style={{ textAlign: 'center', fontSize: 12, paddingVertical: 4 }}>{tx(L.btsMore).replace('{n}', filtered.length - shown.length)}</T> : null}
					</View>
				</ScrollView>
			)}
		</>
	);

	if (bare) {
		return <View style={{ gap: 10 }}>{inner}</View>;
	}
	return <Card style={{ gap: 10 }}>{inner}</Card>;
}

const styles = StyleSheet.create({
	point: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
	pointOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
	clear: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.cardMuted, alignItems: 'center', justifyContent: 'center' },
	nearestBtn: { height: 42, borderRadius: radius.md, backgroundColor: '#F59E0B', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
	nearestBtnText: { fontFamily: fonts.bold, fontSize: 13.5, color: '#fff' },
	locActiveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.greenSoft },
	pointsList: { maxHeight: 240 },
	distBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: colors.goldTint },
	distBadgeText: { fontFamily: fonts.bold, fontSize: 10.5, color: colors.amber },
});
