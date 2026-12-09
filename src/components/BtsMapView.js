import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors, radius } from '../theme';

const MAP_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eef2f6; }
  .bts-pin { background: transparent; border: none; }
  .leaflet-popup-content { margin: 8px 10px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  .leaflet-popup-content b { font-size: 12px; color: #111827; display: block; }
  .leaflet-popup-content span { font-size: 11px; color: #4b5563; display: block; margin-top: 2px; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var map = L.map('map', { zoomControl: true }).setView([41.2995, 69.2401], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 18
  }).addTo(map);

  var markersLayer = L.layerGroup().addTo(map);
  var userLayer = L.layerGroup().addTo(map);

  function makeIcon(selected) {
    return L.divIcon({
      className: 'bts-pin',
      html: selected
        ? '<div style="width:26px;height:26px;border-radius:9999px;background:#f59e0b;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(245,158,11,0.55);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div></div>'
        : '<div style="width:18px;height:18px;border-radius:9999px;background:#1f2937;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>',
      iconSize: selected ? [26, 26] : [18, 18],
      iconAnchor: selected ? [13, 13] : [9, 9],
      popupAnchor: [0, -12]
    });
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  window.updateMapData = function(payload) {
    try {
      var points = payload.points || [];
      var selectedId = payload.selectedId;
      var userCoords = payload.userCoords;
      markersLayer.clearLayers();
      userLayer.clearLayers();

      if (userCoords && userCoords.lat && userCoords.lng) {
        L.circleMarker([userCoords.lat, userCoords.lng], {
          radius: 7,
          color: '#ffffff',
          weight: 2.5,
          fillColor: '#2563eb',
          fillOpacity: 1
        }).addTo(userLayer);
      }

      var selectedPt = null;
      for (var i = 0; i < points.length; i++) {
        (function(pt) {
          var isSel = selectedId !== null && selectedId !== undefined && String(pt.id) === String(selectedId);
          if (isSel) selectedPt = pt;
          var marker = L.marker([pt.lat, pt.lng], {
            icon: makeIcon(isSel),
            zIndexOffset: isSel ? 1000 : 0
          }).addTo(markersLayer);
          var html = '<b>' + escapeHtml(pt.name) + '</b>' + (pt.address ? '<span>' + escapeHtml(pt.address) + '</span>' : '');
          marker.bindPopup(html);
          marker.on('click', function() {
            var msg = JSON.stringify({ type: 'select', id: pt.id });
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(msg);
            } else if (window.parent && window.parent !== window) {
              window.parent.postMessage(msg, '*');
            }
          });
        })(points[i]);
      }

      if (selectedPt) {
        map.flyTo([selectedPt.lat, selectedPt.lng], 13, { duration: 0.45 });
      } else if (userCoords && userCoords.lat && userCoords.lng) {
        map.flyTo([userCoords.lat, userCoords.lng], 12, { duration: 0.45 });
      } else if (points.length > 0) {
        map.flyTo([points[0].lat, points[0].lng], 11, { duration: 0.45 });
      }
    } catch (e) {}
  };
</script>
</body>
</html>`;

export default function BtsMapView({ points = [], selectedId, userCoords, onSelect }) {
	const webRef = useRef(null);
	const readyRef = useRef(false);

	const validPoints = useMemo(
		() =>
			points
				.map((p) => ({
					id: p.id,
					name: p.name || '',
					address: p.address || '',
					lat: Number(p.latitude),
					lng: Number(p.longitude),
				}))
				.filter((p) => !Number.isNaN(p.lat) && !Number.isNaN(p.lng) && p.lat !== 0 && p.lng !== 0),
		[points]
	);

	const payloadJs = useMemo(
		() => `window.updateMapData && window.updateMapData(${JSON.stringify({ points: validPoints, selectedId, userCoords })}); true;`,
		[validPoints, selectedId, userCoords]
	);

	const iframeRef = useRef(null);

	useEffect(() => {
		if (Platform.OS === 'web') {
			const onMsg = (e) => {
				try {
					const msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
					if (msg?.type === 'select' && msg.id !== undefined) {
						onSelect?.(msg.id);
					}
				} catch {}
			};
			window.addEventListener('message', onMsg);
			return () => window.removeEventListener('message', onMsg);
		}
		return undefined;
	}, [onSelect]);

	useEffect(() => {
		if (Platform.OS === 'web') {
			if (readyRef.current && iframeRef.current?.contentWindow?.updateMapData) {
				iframeRef.current.contentWindow.updateMapData({ points: validPoints, selectedId, userCoords });
			}
		} else if (readyRef.current && webRef.current) {
			webRef.current.injectJavaScript(payloadJs);
		}
	}, [payloadJs, validPoints, selectedId, userCoords]);

	if (Platform.OS === 'web') {
		return (
			<View style={styles.wrap}>
				<iframe
					ref={iframeRef}
					srcDoc={MAP_HTML}
					style={{ width: '100%', height: '100%', border: 'none' }}
					title="BTS Map"
					onLoad={() => {
						readyRef.current = true;
						iframeRef.current?.contentWindow?.updateMapData?.({ points: validPoints, selectedId, userCoords });
					}}
				/>
			</View>
		);
	}

	return (
		<View style={styles.wrap}>
			<WebView
				ref={webRef}
				source={{ html: MAP_HTML }}
				style={styles.webview}
				originWhitelist={['*']}
				javaScriptEnabled
				domStorageEnabled
				nestedScrollEnabled
				scrollEnabled={false}
				onLoadEnd={() => {
					readyRef.current = true;
					webRef.current?.injectJavaScript(payloadJs);
				}}
				onMessage={(event) => {
					try {
						const msg = JSON.parse(event.nativeEvent.data);
						if (msg?.type === 'select' && msg.id !== undefined) {
							onSelect?.(msg.id);
						}
					} catch {}
				}}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: {
		height: 220,
		borderRadius: radius.lg,
		overflow: 'hidden',
		borderWidth: 1,
		borderColor: colors.line,
		backgroundColor: '#eef2f6',
	},
	webview: {
		flex: 1,
		backgroundColor: 'transparent',
	},
});
