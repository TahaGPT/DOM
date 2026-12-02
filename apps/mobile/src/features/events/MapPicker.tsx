/**
 * Map for choosing the meeting point / destination / stops (F4.1). MapLibre GL JS inside a WebView: works in Expo Go
 * now and in development builds; the native MapLibre map replaces it with the F2.2 map panel. Tap the map to drop the
 * pin for the current mode. Screen-reader users use the search field and "Use my location" instead (the map itself
 * is decorative for assistive tech).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/design/components';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { config } from '@/lib/env';
import { BaseMapToggle } from '@/features/maps/BaseMapToggle';
import { getBaseMap, setBaseMap, styleUrl, type BaseMap } from '@/features/maps/baseMap';
import { useTheme } from '@/design/theme';
import type { LatLng, Place } from './types';

export type MapPickerProps = {
  meet: Place | null;
  dest: Place | null;
  waypoints: Place[];
  route: LatLng[] | null;
  onPick: (p: LatLng) => void;
  height?: number;
  /** fill the parent (the map-first create screen): no border, the Road/Satellite switch floats on the map, and the route is framed below `padTop` so the search card never covers it */
  fill?: boolean;
  padTop?: number;
  testID?: string;
};

export { styleUrl } from '@/features/maps/baseMap';

export function buildMapHtml(opts: { styleUrl: string; brand: string; ink: string; center: LatLng; padTop?: number }): string {
  const style = opts.styleUrl.startsWith('{') ? opts.styleUrl : JSON.stringify(opts.styleUrl);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<style>html,body,#m{margin:0;height:100%;background:#111}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
const map=new maplibregl.Map({container:'m',style:${style},center:[${opts.center.lng},${opts.center.lat}],zoom:11,attributionControl:{compact:true}});
const marks={};
function pin(key,p,color,label){if(marks[key]){marks[key].remove();delete marks[key];}if(!p)return;
 const el=document.createElement('div');el.style.cssText='width:26px;height:26px;border-radius:13px;border:3px solid #fff;background:'+color+';display:flex;align-items:center;justify-content:center;font:700 12px system-ui;color:#000';el.textContent=label;
 marks[key]=new maplibregl.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(map);}
let last=null,lastKeep=false,styleReady=false;
const line=s=>({type:'Feature',geometry:{type:'LineString',coordinates:(s.route||[]).map(p=>[p.lng,p.lat])}});
function draw(s,keepView){
 pin('meet',s.meet,'${opts.brand}','M');pin('dest',s.dest,'${opts.ink}','D');
 for(const k of Object.keys(marks))if(k.startsWith('w')&&!s.waypoints[+k.slice(1)]){marks[k].remove();delete marks[k];}
 s.waypoints.forEach((w,i)=>pin('w'+i,w,'#fff',String(i+1)));
 // the route is a white casing under an orange line, so it stays readable on the dark map AND on satellite imagery
 if(map.getSource('r'))map.getSource('r').setData(line(s));
 else{map.addSource('r',{type:'geojson',data:line(s)});
  map.addLayer({id:'rc',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':9,'line-opacity':0.85}});
  map.addLayer({id:'r',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'${opts.brand}','line-width':5}});}
 if(keepView)return;
 const pts=[s.meet,s.dest,...s.waypoints,...(s.route||[])].filter(Boolean);
 if(pts.length>1){const b=new maplibregl.LngLatBounds();pts.forEach(p=>b.extend([p.lng,p.lat]));map.fitBounds(b,{padding:{top:${opts.padTop ?? 40},bottom:40,left:40,right:40},maxZoom:15,duration:400});}
 else if(pts.length===1)map.easeTo({center:[pts[0].lng,pts[0].lat],zoom:14,padding:{top:${opts.padTop ?? 0},bottom:0,left:0,right:0}});}
// styleReady flips on every style.load: not map.loaded()/isStyleLoaded(), which are false whenever tiles are loading and would drop an update
window.update=function(s,keepView){last=s;lastKeep=!!keepView;if(styleReady)draw(s,!!keepView);};
map.on('style.load',function(){styleReady=true;if(last)draw(last,lastKeep||firstDone);firstDone=true;});
let firstDone=false;
// switching Road / Satellite replaces the style, which drops our route layer; style.load puts it back without moving the camera
window.setBase=function(u){styleReady=false;map.setStyle(u,{diff:false});};
map.on('click',e=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'tap',lat:e.lngLat.lat,lng:e.lngLat.lng})));
map.on('load',()=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'})));
</script></body></html>`;
}

export function MapPicker({ meet, dest, waypoints, route, onPick, height = 260, fill = false, padTop, testID }: MapPickerProps) {
  const { colors: c, radius } = useTheme();
  // explicit type argument: the package's default (P = undefined) makes its props `never` under TS 6
  const ref = useRef<WebView<object>>(null);
  const ready = useRef(false);
  const center = meet ?? dest ?? { lat: 33.6844, lng: 73.0479 };
  const [base, setBase] = useState<BaseMap>(() => getBaseMap());
  // build once: re-rendering the page would reset the map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildMapHtml({ styleUrl: styleUrl(config.maptilerKey, base), brand: c.brand, ink: c.info, center, padTop }), []);
  const changeBase = (b: BaseMap) => {
    setBase(b);
    setBaseMap(b);
    if (ready.current) ref.current?.injectJavaScript(`window.setBase(${JSON.stringify(styleUrl(config.maptilerKey, b))});true;`);
  };
  const state = JSON.stringify({ meet, dest, waypoints, route });

  useEffect(() => {
    if (ready.current) ref.current?.injectJavaScript(`window.update(${state});true;`);
  }, [state]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as { type: string; lat?: number; lng?: number };
      if (msg.type === 'ready') {
        ready.current = true;
        ref.current?.injectJavaScript(`window.update(${state});true;`);
      } else if (msg.type === 'tap' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
        onPick({ lat: msg.lat, lng: msg.lng });
      }
    } catch {
      // ignore malformed messages
    }
  };

  if (Platform.OS === 'web') {
    // react-native-webview has no web renderer; the web build (used for accessibility scans) relies on search.
    return <WebMapNote height={height} testID={testID} />;
  }

  if (fill) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View testID={testID} style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.surface }} />
        </View>
        <View style={{ position: 'absolute', right: 12, bottom: 12, width: 190 }}>
          <BaseMapToggle value={base} onChange={changeBase} testID="picker-base-map" />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <BaseMapToggle value={base} onChange={changeBase} testID="picker-base-map" />
      <View testID={testID} style={{ height, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.border }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.surface }} />
      </View>
    </View>
  );
}

function WebMapNote({ height, testID }: { height: number; testID?: string }) {
  const { t } = useTranslation();
  const { colors: c, radius, space } = useTheme();
  return (
    <View testID={testID} style={{ height: Math.min(height, 120), borderRadius: radius.md, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', padding: space[4] }}>
      <AppText variant="caption" tone="text2" align="center">{t('events.create.mapWebNote')}</AppText>
    </View>
  );
}
