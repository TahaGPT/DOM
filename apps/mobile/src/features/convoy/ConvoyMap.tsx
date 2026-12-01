/**
 * Riders on a map (F4.4). Same WebView MapLibre approach as the ride wizard. The list beside it carries the same
 * information in words, so the map is hidden from screen readers. Names are written with textContent (never HTML).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { config } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';
import { BaseMapToggle } from '@/features/maps/BaseMapToggle';
import { getBaseMap, setBaseMap, styleUrl, type BaseMap } from '@/features/maps/baseMap';
import type { LatLng } from '@/features/events/types';

export type MapRider = LatLng & { id: string; label: string; me: boolean; stale: boolean };

export function buildConvoyHtml(opts: { styleUrl: string; brand: string; ink: string; center: LatLng }): string {
  const style = opts.styleUrl.startsWith('{') ? opts.styleUrl : JSON.stringify(opts.styleUrl);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<style>html,body,#m{margin:0;height:100%;background:#111}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
const map=new maplibregl.Map({container:'m',style:${style},center:[${opts.center.lng},${opts.center.lat}],zoom:13,attributionControl:{compact:true}});
const marks={};let fitted=false;
window.update=function(riders){
 const seen={};
 riders.forEach(r=>{seen[r.id]=1;let m=marks[r.id];
  if(!m){const el=document.createElement('div');el.style.cssText='padding:4px 8px;border-radius:12px;border:2px solid #fff;font:700 12px system-ui;color:#000;white-space:nowrap';m=marks[r.id]=new maplibregl.Marker({element:el}).setLngLat([r.lng,r.lat]).addTo(map);}
  const el=m.getElement();el.textContent=r.label;el.style.background=r.me?'${opts.ink}':'${opts.brand}';el.style.opacity=r.stale?'0.5':'1';m.setLngLat([r.lng,r.lat]);});
 Object.keys(marks).forEach(k=>{if(!seen[k]){marks[k].remove();delete marks[k];}});
 if(!fitted&&riders.length){fitted=true;if(riders.length===1)map.jumpTo({center:[riders[0].lng,riders[0].lat],zoom:14});else{const b=new maplibregl.LngLatBounds();riders.forEach(r=>b.extend([r.lng,r.lat]));map.fitBounds(b,{padding:48,maxZoom:15,duration:0});}}
};
window.setBase=function(u){map.setStyle(u,{diff:false});};
map.on('load',()=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('ready'));
</script></body></html>`;
}

export function ConvoyMap({ riders, fallbackCenter, height = 260 }: { riders: MapRider[]; fallbackCenter: LatLng; height?: number }) {
  const { t } = useTranslation();
  const { colors: c, radius, space } = useTheme();
  const ref = useRef<WebView<object>>(null);
  const ready = useRef(false);
  const [base, setBase] = useState<BaseMap>(() => getBaseMap());
  // build once: re-rendering the page would reset the map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildConvoyHtml({ styleUrl: styleUrl(config.maptilerKey, base), brand: c.brand, ink: c.info, center: fallbackCenter }), []);
  const changeBase = (b: BaseMap) => {
    setBase(b);
    setBaseMap(b);
    if (ready.current) ref.current?.injectJavaScript(`window.setBase(${JSON.stringify(styleUrl(config.maptilerKey, b))});true;`);
  };
  const state = JSON.stringify(riders);

  useEffect(() => {
    if (ready.current) ref.current?.injectJavaScript(`window.update(${state});true;`);
  }, [state]);

  if (Platform.OS === 'web') {
    return (
      <View testID="convoy-map" style={{ height: 96, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', padding: space[4] }}>
        <AppText variant="caption" tone="text2" align="center">{t('convoy.mapWebNote')}</AppText>
      </View>
    );
  }
  const onMessage = (e: WebViewMessageEvent) => {
    if (e.nativeEvent.data !== 'ready') return;
    ready.current = true;
    ref.current?.injectJavaScript(`window.update(${state});true;`);
  };
  return (
    <View style={{ gap: 8 }}>
      <BaseMapToggle value={base} onChange={changeBase} testID="convoy-base-map" />
      <View testID="convoy-map" style={{ height, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.border }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.surface }} />
      </View>
    </View>
  );
}
