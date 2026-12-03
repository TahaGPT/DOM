/**
 * Riders / Nearby pins on a Strava-styled map (F4.4 / F5.2). Reuses the shared unlocked BaseMap
 * (Standard / Satellite / Hybrid), MapLayersSheet, and floating Layers / 3D / Recenter controls.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { config } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { getBaseMap, getMapPitch3d, setBaseMap, setMapPitch3d, styleUrl, type BaseMap } from '@/features/maps/baseMap';
import { MapLayersSheet } from '@/features/maps/MapLayersSheet';
import { MapOverlayControls } from '@/features/maps/MapOverlayControls';
import type { LatLng } from '@/features/events/types';

export type MapRider = LatLng & { id: string; label: string; me: boolean; stale: boolean };

export function buildConvoyHtml(opts: { styleUrl: string; brand: string; ink: string; center: LatLng; initialPitch?: boolean }): string {
  const style = opts.styleUrl.startsWith('{') ? opts.styleUrl : JSON.stringify(opts.styleUrl);
  const initPitch = opts.initialPitch ? 50 : 0;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<style>html,body,#m{margin:0;height:100%;background:#0B0B0C}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
const map=new maplibregl.Map({container:'m',style:${style},center:[${opts.center.lng},${opts.center.lat}],zoom:13,pitch:${initPitch},attributionControl:{compact:true}});
const marks={};let fitted=false;let lastRiders=[];
function fit(riders,dur){
 if(!riders.length)return;
 if(riders.length===1)map.easeTo({center:[riders[0].lng,riders[0].lat],zoom:14,duration:dur});
 else{const b=new maplibregl.LngLatBounds();riders.forEach(r=>b.extend([r.lng,r.lat]));map.fitBounds(b,{padding:{top:48,bottom:48,left:48,right:64},maxZoom:15,duration:dur});}
}
window.update=function(riders){
 lastRiders=riders;
 const seen={};
 riders.forEach(r=>{seen[r.id]=1;let m=marks[r.id];
  if(!m){const el=document.createElement('div');el.style.cssText='padding:4px 8px;border-radius:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.5);font:700 12px system-ui;color:#000;white-space:nowrap';m=marks[r.id]=new maplibregl.Marker({element:el}).setLngLat([r.lng,r.lat]).addTo(map);}
  const el=m.getElement();el.textContent=r.label;el.style.background=r.me?'${opts.ink}':'${opts.brand}';el.style.opacity=r.stale?'0.5':'1';m.setLngLat([r.lng,r.lat]);});
 Object.keys(marks).forEach(k=>{if(!seen[k]){marks[k].remove();delete marks[k];}});
 if(!fitted&&riders.length){fitted=true;fit(riders,0);}
};
window.recenter=function(){fit(lastRiders,350);};
window.setPitch=function(on){map.easeTo({pitch:on?50:0,duration:400});};
window.setBase=function(u){map.setStyle(u,{diff:false});};
map.on('load',()=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('ready'));
</script></body></html>`;
}

export function ConvoyMap({ riders, fallbackCenter, height = 340 }: { riders: MapRider[]; fallbackCenter: LatLng; height?: number }) {
  const { t } = useTranslation();
  const { name: themeName, colors: c, radius } = useTheme();
  const ref = useRef<WebView<object>>(null);
  const ready = useRef(false);
  const [base, setBase] = useState<BaseMap>(() => getBaseMap());
  const [is3d, setIs3d] = useState<boolean>(() => getMapPitch3d());
  const [layersOpen, setLayersOpen] = useState(false);

  // build once: re-rendering the page would reset the map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildConvoyHtml({ styleUrl: styleUrl(config.maptilerKey, base, themeName), brand: c.brand, ink: c.info, center: fallbackCenter, initialPitch: is3d }), []);

  const changeBase = (b: BaseMap) => {
    setBase(b);
    setBaseMap(b);
    if (ready.current) ref.current?.injectJavaScript(`window.setBase(${JSON.stringify(styleUrl(config.maptilerKey, b, themeName))});true;`);
  };

  const toggle3d = () => {
    setIs3d((prev) => {
      const next = !prev;
      setMapPitch3d(next);
      if (ready.current) ref.current?.injectJavaScript(`window.setPitch(${next});true;`);
      return next;
    });
  };

  const recenter = () => {
    if (ready.current) ref.current?.injectJavaScript('window.recenter();true;');
  };

  const state = JSON.stringify(riders);
  const activeLayerCount = (base !== 'road' ? 1 : 0) + (is3d ? 1 : 0);

  useEffect(() => {
    if (ready.current) ref.current?.injectJavaScript(`window.update(${state});true;`);
  }, [state]);

  if (Platform.OS === 'web') {
    const w = 360;
    const h = Math.max(200, height);
    const lats = riders.map((r) => r.lat);
    const lngs = riders.map((r) => r.lng);
    const minLat = lats.length ? Math.min(...lats) : fallbackCenter.lat - 0.02;
    const maxLat = lats.length ? Math.max(...lats) : fallbackCenter.lat + 0.02;
    const minLng = lngs.length ? Math.min(...lngs) : fallbackCenter.lng - 0.02;
    const maxLng = lngs.length ? Math.max(...lngs) : fallbackCenter.lng + 0.02;
    const spanLat = Math.max(0.02, maxLat - minLat);
    const spanLng = Math.max(0.02, maxLng - minLng);

    return (
      <>
        <View
          testID="convoy-map"
          accessibilityLabel={t('convoy.mapWebNote')}
          style={{ height: h, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.borderStrong, backgroundColor: base === 'road' ? c.map.water : c.map.park, position: 'relative' }}
        >
          <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice">
            <Rect width={w} height={h} fill={base === 'road' ? c.map.water : c.map.park} />
            <Path d={`M0,${h * 0.18} L${w * 0.45},${h * 0.1} L${w * 0.72},${h * 0.25} L${w},${h * 0.18} L${w},${h} L0,${h} Z`} fill={base === 'road' ? c.map.land : c.surface2} />
            <Path d={`M0,${h * 0.65} L${w},${h * 0.3}`} stroke={c.map.roadMajor} strokeWidth={1.6} opacity={0.7} />
            <Path d={`M${w * 0.42},0 L${w * 0.56},${h}`} stroke={c.map.roadMid} strokeWidth={1.2} opacity={0.6} />
            {riders.map((r) => {
              const x = 44 + ((r.lng - minLng) / spanLng) * (w - 88);
              const y = 38 + (1 - (r.lat - minLat) / spanLat) * (h - 76);
              return (
                <G key={r.id}>
                  <Circle cx={x} cy={y} r={r.me ? 11 : 12} fill={r.me ? c.info : c.brand} stroke={c.text1} strokeWidth={2} opacity={r.stale ? 0.5 : 1} />
                  <SvgText x={x} y={y + 3.5} textAnchor="middle" fontSize={9} fontWeight="700" fill={c.onBrand}>
                    {r.label.slice(0, 3)}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
          <View style={styles.controlsWrap} pointerEvents="box-none">
            <MapOverlayControls
              compact
              onOpenLayers={() => setLayersOpen(true)}
              layersActiveCount={activeLayerCount}
              is3d={is3d}
              onToggle3d={toggle3d}
            />
          </View>
        </View>
        <MapLayersSheet
          visible={layersOpen}
          onClose={() => setLayersOpen(false)}
          base={base}
          onSelectBase={changeBase}
          is3d={is3d}
          onToggle3d={toggle3d}
        />
      </>
    );
  }

  const onMessage = (e: WebViewMessageEvent) => {
    if (e.nativeEvent.data !== 'ready') return;
    ready.current = true;
    ref.current?.injectJavaScript(`window.update(${state});true;`);
  };

  return (
    <View style={{ height, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.borderStrong, position: 'relative' }}>
      <View testID="convoy-map" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.map.water }} />
      </View>
      <View style={styles.controlsWrap} pointerEvents="box-none">
        <MapOverlayControls
          compact
          onOpenLayers={() => setLayersOpen(true)}
          layersActiveCount={activeLayerCount}
          is3d={is3d}
          onToggle3d={toggle3d}
          onRecenter={riders.length > 0 ? recenter : undefined}
        />
      </View>
      <MapLayersSheet
        visible={layersOpen}
        onClose={() => setLayersOpen(false)}
        base={base}
        onSelectBase={changeBase}
        is3d={is3d}
        onToggle3d={toggle3d}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  controlsWrap: {
    position: 'absolute',
    right: 10,
    bottom: 10,
  },
});
