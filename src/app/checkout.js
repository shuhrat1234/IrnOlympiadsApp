import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Location from 'expo-location';
import { AlertCircle, Check, CheckCircle2, Clock, Compass, Copy, CreditCard, ExternalLink, ImagePlus, MapPin, Navigation, Search, Truck, X } from 'lucide-react-native';
import api, { fetchAllPages } from '../api/client';
import E from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Screen, StackHeader } from '../components/layout';
import { Button, Card, EmptyState, Field, IconBadge, Pill, SelectField, T, Tap } from '../components/ui';
import { TextArea } from '../components/form';
import { pickImage } from '../components/support';
import BtsMapView from '../components/BtsMapView';
import { colors, fonts, radius } from '../theme';
import { formatMoney } from '../utils/format';
import { cart, useCart } from '../utils/cart';

// Same requisites as the website's CartDrawer.
const PAYMENT_CARD_NUMBER = '5614 6821 1883 6255';
const PAYMENT_CARD_HOLDER = 'Мамасидиков Жахонгир';
const MAX_POINTS = 40;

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

const L = {
	title: { uz: 'Buyurtmani rasmiylashtirish', ru: 'Оформление заказа', en: 'Order checkout' },
	emptyCart: { uz: "Savatingiz bo'sh", ru: 'Ваша корзина пуста', en: 'Your cart is empty' },
	toShop: { uz: "Do'konga qaytish", ru: 'Вернуться в магазин', en: 'Back to the shop' },
	order: { uz: 'Buyurtma', ru: 'Ваш заказ', en: 'Your order' },
	address: { uz: "Yetkazib berish manzili (uy / ko'cha)", ru: 'Точный адрес получателя', en: 'Delivery address' },
	addressPh: { uz: "Tuman, ko'cha, uy raqami", ru: 'Город/район, улица, номер дома/квартиры', en: 'District, street, building number' },
	bts: { uz: 'BTS topshirish punkti', ru: 'Пункт выдачи BTS', en: 'BTS pickup point' },
	btsSelected: { uz: 'Tanlandi', ru: 'Выбран', en: 'Selected' },
	btsFindNearest: { uz: "Eng yaqin filiallarni topish", ru: 'Найти ближайшие отделения', en: 'Find nearest branches' },
	btsLocating: { uz: 'Aniqlanmoqda...', ru: 'Определяем...', en: 'Locating...' },
	btsLocationActive: { uz: 'Joylashuvingiz aniqlandi', ru: 'Местоположение определено', en: 'Location detected' },
	btsLocationDenied: { uz: 'Geolokatsiyaga ruxsat berilmadi', ru: 'Доступ к геопозиции отклонён', en: 'Location permission denied' },
	btsLocationErr: { uz: "Joylashuvni aniqlab bo'lmadi", ru: 'Не удалось определить геопозицию', en: 'Could not determine location' },
	btsSearch: { uz: "Filial, shahar bo'yicha qidirish", ru: 'Поиск по филиалу, город', en: 'Search branch, city' },
	region: { uz: 'Viloyat', ru: 'Регион', en: 'Region' },
	allRegions: { uz: 'Barcha viloyatlar', ru: 'Все регионы', en: 'All regions' },
	btsEmpty: { uz: 'Punktlar topilmadi', ru: 'Пункты не найдены', en: 'No pickup points found' },
	btsMore: { uz: "Yana {n} ta punkt — qidiruvni aniqlashtiring", ru: 'Ещё {n} пунктов — уточните поиск', en: '{n} more points — refine the search' },
	map: { uz: 'Xaritada', ru: 'На карте', en: 'Map' },
	deliveryNotice: {
		uz: "Yetkazib berish muddati hududga bog'liq va odatda 2 dan 5 ish kunigacha davom etadi. Bayram va dam olish kunlarida yetkazib berish muddati oshishi mumkin.",
		ru: 'Срок доставки зависит от региона и обычно составляет от 2 до 5 рабочих дней. В праздничные и выходные дни срок доставки может увеличиться.',
		en: 'Delivery time depends on the region and usually takes 2 to 5 business days. During holidays and weekends, delivery may take longer.',
	},
	deliveryPaymentTitle: { uz: "Yetkazib berish to'lovi", ru: 'Оплата доставки', en: 'Delivery Payment' },
	deliveryPaymentOnDelivery: { uz: 'BTS orqali yetkazib berish', ru: 'Доставка через BTS', en: 'BTS Delivery' },
	deliveryPaymentOnDeliveryDesc: {
		uz: "Yetkazib berish to'lovi saytda olinmaydi. Posilkani BTS punktida olayotganda BTS tariflari bo'yicha to'lanadi.",
		ru: 'Оплата за доставку на сайте не взимается. Доставка оплачивается при получении посылки в отделении BTS по тарифам BTS.',
		en: 'Delivery is not charged on the site. Shipping fee is paid upon parcel pickup at the BTS branch according to BTS rates.',
	},
	onDeliveryBadge: { uz: 'Olganda to\'lanadi (BTS)', ru: 'При получении (BTS)', en: 'Pay at BTS on pickup' },
	payAtBts: { uz: "BTSda to'lanadi", ru: 'Оплата в BTS', en: 'Paid at BTS' },
	payInfo: { uz: "Kitoblar uchun to'lov rekvizitlari", ru: 'Реквизиты для оплаты заказа', en: 'Payment details' },
	cardHolder: { uz: 'Karta egasi', ru: 'Получатель', en: 'Cardholder' },
	transfer: { uz: "O'tkazma summasi", ru: 'Сумма к переводу', en: 'Transfer amount' },
	copied: { uz: 'Karta raqami nusxalandi', ru: 'Номер карты скопирован', en: 'Card number copied' },
	receipt: { uz: "To'lov cheki (skrinshot)", ru: 'Чек об оплате (скриншот или фото)', en: 'Payment receipt (screenshot)' },
	receiptHint: { uz: "To'lovni amalga oshirgach, chek rasmini yuklang", ru: 'Прикрепите скриншот подтверждения перевода', en: 'Upload a payment receipt photo' },
	booksTotal: { uz: 'Kitoblar summasi', ru: 'Стоимость книг', en: 'Books subtotal' },
	deliveryFee: { uz: 'BTS yetkazib berish', ru: 'Доставка BTS', en: 'BTS delivery' },
	total: { uz: 'Jami', ru: 'Итого к оплате', en: 'Total' },
	submit: { uz: 'Buyurtmani tasdiqlash', ru: 'Подтвердить заказ', en: 'Place order' },
	needAddress: { uz: 'Iltimos, manzilingizni kiriting', ru: 'Пожалуйста, введите адрес доставки', en: 'Please enter your delivery address' },
	needBts: { uz: 'Iltimos, BTS topshirish punktini tanlang', ru: 'Пожалуйста, выберите пункт выдачи BTS', en: 'Please choose a BTS pickup point' },
	needReceipt: { uz: "Iltimos, to'lov chekini yuklang", ru: 'Пожалуйста, прикрепите чек оплаты', en: 'Please upload the payment receipt' },
	failed: { uz: "Buyurtmani rasmiylashtirishda xatolik. Qayta urinib ko'ring.", ru: 'Ошибка при оформлении заказа. Попробуйте ещё раз.', en: 'Could not place the order. Please try again.' },
	photoDenied: { uz: 'Galereyaga ruxsat berilmagan', ru: 'Нет доступа к галерее', en: 'Photo library access was denied' },
	doneTitle: { uz: 'Buyurtma qabul qilindi!', ru: 'Заказ успешно оформлен!', en: 'Order placed successfully!' },
	doneText: {
		uz: "Buyurtmangiz tizimga kiritildi. Administrator to'lovni tekshirib, BTS orqali jo'natish holatini yangilaydi.",
		ru: 'Заказ принят! Администратор проверит оплату и передаст заказ в выбранный пункт BTS. Статус можно отслеживать в разделе «Заказы книг».',
		en: 'Your order has been received. Our manager will verify the payment and dispatch it to the BTS branch.',
	},
	myOrders: { uz: 'Buyurtmalarim', ru: 'Мои заказы', en: 'My orders' },
};

// BTS pickup points: GPS nearest finder + region filter + search + interactive Leaflet map + list.
const BtsPointPicker = ({ value, onChange }) => {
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

	const handleFindNearest = useCallback(async () => {
		setLocating(true);
		try {
			const { status } = await Location.requestForegroundPermissionsAsync();
			if (status !== 'granted') {
				toast.error(tx(L.btsLocationDenied));
				setLocating(false);
				return;
			}
			const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
			const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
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
			if (nearest && !value) {
				onChange(nearest.id);
			}
		} catch {
			toast.error(tx(L.btsLocationErr));
		} finally {
			setLocating(false);
		}
	}, [points, value, onChange, toast, tx]);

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

	return (
		<Card style={{ gap: 10 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<Navigation size={16} color={colors.amber} />
				<T v="h3" style={{ flex: 1 }}>{tx(L.bts)}</T>
				{selected ? <Pill icon={Check} label={tx(L.btsSelected)} color={colors.green} bg={colors.greenSoft} /> : null}
			</View>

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
					<Tap onPress={() => onChange(null)} style={styles.clear}><X size={14} color={colors.ink2} /></Tap>
				</View>
			) : null}

			{loading ? <ActivityIndicator color={colors.goldDeep} style={{ marginVertical: 12 }} /> : !filtered.length ? <T v="small" style={{ textAlign: 'center' }}>{tx(L.btsEmpty)}</T> : (
				<ScrollView style={styles.pointsList} nestedScrollEnabled showsVerticalScrollIndicator>
					<View style={{ gap: 6 }}>
						{shown.map((p) => {
							const on = String(p.id) === String(value);
							return (
								<Tap key={p.id} onPress={() => onChange(p.id)} scale={0.99} style={[styles.point, on && styles.pointOn]}>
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
		</Card>
	);
};

// Website CartDrawer checkout: address + BTS point + delivery payment + card transfer receipt.
export default function CheckoutScreen() {
	const { tx, pick } = useLanguage();
	const toast = useToast();
	const { items, total } = useCart();
	const [address, setAddress] = useState('');
	const [btsPoint, setBtsPoint] = useState(null);
	const [receipt, setReceipt] = useState(null);
	const [error, setError] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [done, setDone] = useState(false);

	const finalTotal = total;

	const attach = async () => {
		try {
			const img = await pickImage();
			if (img) setReceipt(img);
		} catch {
			toast.error(tx(L.photoDenied));
		}
	};

	const submit = async () => {
		const problem = !address.trim() ? L.needAddress : !btsPoint ? L.needBts : !receipt ? L.needReceipt : null;
		if (problem) {
			setError(tx(problem));
			toast.error(tx(problem));
			return;
		}
		setError('');
		setSubmitting(true);
		try {
			const fd = new FormData();
			fd.append('items', JSON.stringify(items.map((i) => ({ book: i.book.id, amount: i.quantity }))));
			fd.append('delivery_address', address.trim());
			fd.append('bts_point', String(btsPoint));
			fd.append('delivery_payment_method', 'on_delivery');
			fd.append('receipt_image', { uri: receipt.uri, name: receipt.name || 'receipt.jpg', type: receipt.mimeType || 'image/jpeg' });
			await api.post(E.BOOK_ORDERS_CHECKOUT, fd);
			cart.clear();
			setDone(true);
		} catch (err) {
			const d = err.response?.data;
			const msg = d?.error || (d?.items ? JSON.stringify(d.items) : null) || d?.detail || tx(L.failed);
			setError(msg);
			toast.error(msg);
		}
		setSubmitting(false);
	};

	if (done) {
		return (
			<Screen header={<StackHeader onBack={() => router.replace('/books')} />}>
				<View style={{ alignItems: 'center', gap: 10, marginTop: 30 }}>
					<IconBadge icon={CheckCircle2} color={colors.green} bg={colors.greenSoft} size={84} />
					<T v="h1" style={{ textAlign: 'center' }}>{tx(L.doneTitle)}</T>
					<T v="body" style={{ textAlign: 'center' }}>{tx(L.doneText)}</T>
				</View>
				<View style={{ gap: 10, marginTop: 26 }}>
					<Button title={tx(L.myOrders)} onPress={() => router.replace('/orders')} />
					<Button title={tx(L.toShop)} variant="light" onPress={() => router.replace('/books')} />
				</View>
			</Screen>
		);
	}

	if (!items.length) {
		return (
			<Screen header={<StackHeader title={tx(L.title)} />}>
				<EmptyState icon={CreditCard} title={tx(L.emptyCart)} action={<Button title={tx(L.toShop)} variant="dark" onPress={() => router.replace('/books')} />} />
			</Screen>
		);
	}

	return (
		<Screen header={<StackHeader title={tx(L.title)} />} keyboard>
			<Card style={{ gap: 8 }}>
				<T v="label">{tx(L.order)}</T>
				{items.map(({ book, quantity }) => (
					<View key={book.id} style={styles.line}>
						<T v="small" style={{ flex: 1, color: colors.ink2 }} numberOfLines={2}>{pick(book) || book.title}</T>
						<T v="strong" style={{ fontSize: 13 }}>{quantity} × {formatMoney(book.price)}</T>
					</View>
				))}
			</Card>

			<View style={{ marginTop: 14 }}>
				<TextArea rows={2} label={tx(L.address)} value={address} onChangeText={setAddress} placeholder={tx(L.addressPh)} />
			</View>

			<View style={{ marginTop: 14 }}><BtsPointPicker value={btsPoint} onChange={setBtsPoint} /></View>

			<View style={styles.notice}>
				<Clock size={16} color={colors.blue} />
				<T v="small" style={{ flex: 1, color: colors.ink2 }}>{tx(L.deliveryNotice)}</T>
			</View>

			<View style={styles.deliveryBanner}>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
					<View style={styles.truckIcon}>
						<Truck size={20} color={colors.amber} />
					</View>
					<View style={{ flex: 1 }}>
						<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
							<T v="strong" style={{ fontSize: 13.5 }}>{tx(L.deliveryPaymentOnDelivery)}</T>
							<Pill label={tx(L.onDeliveryBadge)} color={colors.amber} bg={colors.goldTint} />
						</View>
						<T v="small" color={colors.ink2} style={{ marginTop: 4, fontSize: 11.5, lineHeight: 16 }}>{tx(L.deliveryPaymentOnDeliveryDesc)}</T>
					</View>
				</View>
			</View>

			<Card style={{ marginTop: 16, backgroundColor: colors.navyDeep, borderColor: colors.navyDeep, gap: 6 }}>
				<T v="label" color="rgba(255,255,255,0.6)">{tx(L.payInfo)}</T>
				<Tap onPress={async () => { await Clipboard.setStringAsync(PAYMENT_CARD_NUMBER.replace(/\s/g, '')); toast.success(tx(L.copied)); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
					<T style={styles.cardNumber}>{PAYMENT_CARD_NUMBER}</T>
					<Copy size={16} color={colors.gold} />
				</Tap>
				<T v="small" color="rgba(255,255,255,0.7)">{tx(L.cardHolder)}: <T v="small" color="#fff" style={{ fontFamily: fonts.bold }}>{PAYMENT_CARD_HOLDER}</T></T>
				<View style={[styles.line, { marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' }]}>
					<T v="small" color="rgba(255,255,255,0.7)" style={{ flex: 1 }}>{tx(L.transfer)}:</T>
					<T style={[styles.cardNumber, { fontSize: 18, color: colors.gold }]}>{formatMoney(finalTotal)} UZS</T>
				</View>
			</Card>

			<T v="label" style={{ marginTop: 16, marginBottom: 8, marginLeft: 4 }}>{tx(L.receipt)}</T>
			<Tap onPress={attach} style={styles.receipt}>
				{receipt ? <Image source={{ uri: receipt.uri }} style={{ width: 52, height: 52, borderRadius: 12 }} /> : <IconBadge icon={ImagePlus} size={52} />}
				<T v="small" style={{ flex: 1, color: receipt ? colors.ink : colors.muted }} numberOfLines={2}>{receipt ? receipt.name : tx(L.receiptHint)}</T>
				{receipt ? <Tap onPress={() => setReceipt(null)} style={styles.clear}><X size={14} color={colors.ink2} /></Tap> : null}
			</Tap>

			{error ? (
				<View style={styles.error}>
					<AlertCircle size={16} color={colors.red} />
					<T v="small" color={colors.red} style={{ flex: 1, fontFamily: fonts.bold }}>{error}</T>
				</View>
			) : null}

			<Card style={{ marginTop: 16, gap: 8 }}>
				<View style={styles.line}><T v="small" style={{ flex: 1 }}>{tx(L.booksTotal)}</T><T v="strong">{formatMoney(total)} UZS</T></View>
				<View style={styles.line}>
					<T v="small" style={{ flex: 1 }}>{tx(L.deliveryPaymentTitle)}</T>
					<T v="strong" color={colors.amber}>{tx(L.payAtBts)}</T>
				</View>
				<View style={[styles.line, { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }]}><T v="strong" style={{ flex: 1 }}>{tx(L.total)}</T><T style={{ fontFamily: fonts.extrabold, fontSize: 20, color: colors.ink }}>{formatMoney(finalTotal)} UZS</T></View>
			</Card>
			<Button title={tx(L.submit)} icon={Check} loading={submitting} onPress={submit} style={{ marginTop: 14 }} />
		</Screen>
	);
}

const styles = StyleSheet.create({
	line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
	point: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
	pointOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
	clear: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.cardMuted, alignItems: 'center', justifyContent: 'center' },
	notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 14, padding: 12, borderRadius: radius.md, backgroundColor: colors.blueSoft },
	option: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white },
	optionOn: { borderColor: colors.goldDeep, backgroundColor: '#FFFCF1' },
	radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
	radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.goldDeep },
	cardNumber: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.white, letterSpacing: 1 },
	receipt: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lineStrong, backgroundColor: colors.white },
	error: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.redSoft },
	deliveryBanner: { marginTop: 14, padding: 14, borderRadius: radius.lg, backgroundColor: colors.goldTint, borderWidth: 1, borderColor: colors.goldSoft },
	truckIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
	nearestBtn: { height: 42, borderRadius: radius.md, backgroundColor: '#F59E0B', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
	nearestBtnText: { fontFamily: fonts.bold, fontSize: 13.5, color: '#fff' },
	locActiveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.greenSoft },
	pointsList: { maxHeight: 240 },
	distBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: colors.goldTint },
	distBadgeText: { fontFamily: fonts.bold, fontSize: 10.5, color: colors.amber },
});
