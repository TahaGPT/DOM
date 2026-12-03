/**
 * Interactive Strava-style map (F4.1 / F7.6): MapLibre GL JS inside a WebView on native and an interactive
 * SVG route viewport on Web. Draws the selected route pattern in glowing DOM Orange with directional tracers,
 * supports unlocked Standard / Satellite / Hybrid modes, 3D tilt, recenter, and tap-to-drop pins.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { config } from '@/lib/env';
import { getBaseMap, getMapPitch3d, setBaseMap, setMapPitch3d, styleUrl, type BaseMap } from '@/features/maps/baseMap';
import { MapLayersSheet } from '@/features/maps/MapLayersSheet';
import { MapOverlayControls } from '@/features/maps/MapOverlayControls';
import { useTheme } from '@/design/theme';
import type { LatLng, Place } from './types';

export type MapPickerProps = {
  meet: Place | null;
  dest: Place | null;
  waypoints: Place[];
  route: LatLng[] | null;
  userLoc?: LatLng | null;
  onPick: (p: LatLng) => void;
  height?: number;
  /** Fill parent (map-first planner / create screens) with floating right-edge Layers / 3D / Recenter controls. */
  fill?: boolean;
  padTop?: number;
  padBottom?: number;
  controlsBottomOffset?: number;
  onPinAction?: () => void;
  pinActive?: boolean;
  testID?: string;
};

export { styleUrl } from '@/features/maps/baseMap';

export function buildMapHtml(opts: {
  styleUrl: string;
  brand: string;
  ink: string;
  center: LatLng;
  padTop?: number;
  padBottom?: number;
  initialPitch?: boolean;
}): string {
  const style = opts.styleUrl.startsWith('{') ? opts.styleUrl : JSON.stringify(opts.styleUrl);
  const topPad = opts.padTop ?? 40;
  const botPad = opts.padBottom ?? 40;
  const initPitch = opts.initialPitch ? 52 : 0;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<style>html,body,#m{margin:0;height:100%;background:#0B0B0C}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
const map=new maplibregl.Map({container:'m',style:${style},center:[${opts.center.lng},${opts.center.lat}],zoom:11,pitch:${initPitch},attributionControl:{compact:true}});
const marks={};
function pin(key,p,color,label,ring){if(marks[key]){marks[key].remove();delete marks[key];}if(!p)return;
 const el=document.createElement('div');
 el.style.cssText='width:26px;height:26px;border-radius:13px;border:2.5px solid '+(ring||'#fff')+';background:'+color+';box-shadow:0 2px 8px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;font:700 11px system-ui;color:#000';
 el.textContent=label;
 marks[key]=new maplibregl.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(map);}
function locPin(p){if(marks.loc){marks.loc.remove();delete marks.loc;}if(!p)return;
 const wrap=document.createElement('div');
 wrap.style.cssText='width:28px;height:28px;border-radius:14px;background:rgba(100,210,255,0.24);display:flex;align-items:center;justify-content:center';
 const dot=document.createElement('div');
 dot.style.cssText='width:14px;height:14px;border-radius:7px;background:${opts.ink};border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,0.6)';
 wrap.appendChild(dot);
 marks.loc=new maplibregl.Marker({element:wrap}).setLngLat([p.lng,p.lat]).addTo(map);}
let last=null,lastKeep=false,styleReady=false;
const line=s=>({type:'Feature',geometry:{type:'LineString',coordinates:(s.route||[]).map(p=>[p.lng,p.lat])}});
function draw(s,keepView){
 pin('meet',s.meet,'${opts.brand}','M','#fff');
 pin('dest',s.dest,'#fff','D','${opts.brand}');
 for(const k of Object.keys(marks))if(k.startsWith('w')&&!s.waypoints[+k.slice(1)]){marks[k].remove();delete marks[k];}
 s.waypoints.forEach((w,i)=>pin('w'+i,w,'#fff',String(i+1),'${opts.brand}'));
 locPin(s.userLoc);
 // Strava-inspired vivid orange route pattern: outer orange glow + crisp casing + bright orange core + directional tracer
 if(map.getSource('r'))map.getSource('r').setData(line(s));
 else{map.addSource('r',{type:'geojson',data:line(s)});
  map.addLayer({id:'rg',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'${opts.brand}','line-width':15,'line-opacity':0.28,'line-blur':6}});
  map.addLayer({id:'rc',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':8,'line-opacity':0.38}});
  map.addLayer({id:'r',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'${opts.brand}','line-width':5}});
  map.addLayer({id:'rd',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':1.6,'line-opacity':0.45,'line-dasharray':[0.2,3.8]}});}
 if(keepView)return;
 const pts=[s.meet,s.dest,...s.waypoints,...(s.route||[])].filter(Boolean);
 if(pts.length>1){const b=new maplibregl.LngLatBounds();pts.forEach(p=>b.extend([p.lng,p.lat]));map.fitBounds(b,{padding:{top:${topPad},bottom:${botPad},left:44,right:64},maxZoom:15,duration:420});}
 else if(pts.length===1)map.easeTo({center:[pts[0].lng,pts[0].lat],zoom:14,padding:{top:${opts.padTop ?? 0},bottom:${opts.padBottom ?? 0},left:0,right:0}});
 else if(s.userLoc)map.easeTo({center:[s.userLoc.lng,s.userLoc.lat],zoom:13});}
window.update=function(s,keepView){last=s;lastKeep=!!keepView;if(styleReady)draw(s,!!keepView);};
window.recenter=function(){if(last)draw(last,false);};
window.setPitch=function(on){map.easeTo({pitch:on?52:0,bearing:on?-16:0,duration:420});};
map.on('style.load',function(){styleReady=true;if(last)draw(last,lastKeep||firstDone);firstDone=true;});
let firstDone=false;
window.setBase=function(u){styleReady=false;map.setStyle(u,{diff:false});};
map.on('click',e=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'tap',lat:e.lngLat.lat,lng:e.lngLat.lng})));
map.on('load',()=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'})));
</script></body></html>`;
}

export function MapPicker({
  meet,
  dest,
  waypoints,
  route,
  userLoc = null,
  onPick,
  height = 260,
  fill = false,
  padTop,
  padBottom,
  controlsBottomOffset,
  onPinAction,
  pinActive = false,
  testID,
}: MapPickerProps) {
  const { name: themeName, colors: c, radius } = useTheme();
  const ref = useRef<WebView<object>>(null);
  const ready = useRef(false);
  const center = meet ?? dest ?? userLoc ?? { lat: 33.6844, lng: 73.0479 };
  const [base, setBase] = useState<BaseMap>(() => getBaseMap());
  const [is3d, setIs3d] = useState<boolean>(() => getMapPitch3d());
  const [layersOpen, setLayersOpen] = useState(false);

  // build once: re-rendering the page would reset the map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildMapHtml({ styleUrl: styleUrl(config.maptilerKey, base, themeName), brand: c.brand, ink: c.info, center, padTop, padBottom, initialPitch: is3d }), []);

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

  const state = JSON.stringify({ meet, dest, waypoints, route, userLoc });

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

  const activeLayerCount = (base !== 'road' ? 1 : 0) + (is3d ? 1 : 0);

  if (Platform.OS === 'web') {
    return (
      <>
        <WebMapCanvas
          meet={meet}
          dest={dest}
          waypoints={waypoints}
          route={route}
          userLoc={userLoc}
          base={base}
          is3d={is3d}
          fill={fill}
          height={height}
          controlsBottomOffset={controlsBottomOffset}
          layersActiveCount={activeLayerCount}
          onPick={onPick}
          onOpenLayers={() => setLayersOpen(true)}
          onToggle3d={toggle3d}
          onPinAction={onPinAction}
          pinActive={pinActive}
          testID={testID}
        />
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

  if (fill) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View testID={testID} style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.map.water }} />
        </View>
        <View style={[styles.controlsWrap, { bottom: controlsBottomOffset ?? 170 }]} pointerEvents="box-none">
          <MapOverlayControls
            onOpenLayers={() => setLayersOpen(true)}
            layersActiveCount={activeLayerCount}
            is3d={is3d}
            onToggle3d={toggle3d}
            onRecenter={recenter}
            onPinAction={onPinAction}
            pinActive={pinActive}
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

  return (
    <View style={{ position: 'relative' }}>
      <View testID={testID} style={{ height, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.borderStrong }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <WebView<object> ref={ref} originWhitelist={['*']} source={{ html }} onMessage={onMessage} javaScriptEnabled style={{ backgroundColor: c.map.water }} />
      </View>
      <View style={[styles.controlsWrap, { right: 10, bottom: 10 }]} pointerEvents="box-none">
        <MapOverlayControls
          compact
          onOpenLayers={() => setLayersOpen(true)}
          layersActiveCount={activeLayerCount}
          is3d={is3d}
          onToggle3d={toggle3d}
          onRecenter={recenter}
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

function projectPoints(pts: LatLng[], w: number, h: number, pad = 32): { x: number; y: number }[] {
  if (pts.length === 0) return [];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(0.02, maxLat - minLat);
  const spanLng = Math.max(0.02, maxLng - minLng);
  return pts.map((p) => ({
    x: pad + ((p.lng - minLng) / spanLng) * (w - pad * 2),
    y: pad + (1 - (p.lat - minLat) / spanLat) * (h - pad * 2),
  }));
}

function WebMapCanvas({
  meet,
  dest,
  waypoints,
  route,
  userLoc,
  base,
  is3d,
  fill,
  height,
  controlsBottomOffset,
  layersActiveCount,
  onPick,
  onOpenLayers,
  onToggle3d,
  onPinAction,
  pinActive,
  testID,
}: {
  meet: Place | null;
  dest: Place | null;
  waypoints: Place[];
  route: LatLng[] | null;
  userLoc: LatLng | null;
  base: BaseMap;
  is3d: boolean;
  fill: boolean;
  height: number;
  controlsBottomOffset?: number;
  layersActiveCount: number;
  onPick: (p: LatLng) => void;
  onOpenLayers: () => void;
  onToggle3d: () => void;
  onPinAction?: () => void;
  pinActive: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors: c, radius } = useTheme();
  const w = 360;
  const h = fill ? 460 : Math.max(180, height);
  const all = [meet, dest, ...waypoints, ...(route ?? []), userLoc].filter((x): x is LatLng => Boolean(x));
  const coords = projectPoints(all, w, h, 46);
  const idxOf = (pt: LatLng | null) => (pt ? all.indexOf(pt) : -1);
  const routePath = route && route.length > 1
    ? route.map((p) => {
        const i = all.indexOf(p);
        const xy = coords[i];
        return xy ? `${xy.x.toFixed(1)},${xy.y.toFixed(1)}` : '';
      }).filter(Boolean).join(' ')
    : meet && dest
      ? (() => {
          const seq = [meet, ...waypoints, dest];
          return seq.map((p) => {
            const i = idxOf(p);
            const xy = coords[i];
            return xy ? `${xy.x.toFixed(1)},${xy.y.toFixed(1)}` : '';
          }).filter(Boolean).join(' ');
        })()
      : '';

  const bgBase = base === 'road' ? c.map.water : c.map.park;
  const landColor = base === 'road' ? c.map.land : c.surface2;

  return (
    <View
      testID={testID}
      accessibilityLabel={t('events.create.mapWebNote')}
      style={[
        fill ? StyleSheet.absoluteFill : { height, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong },
        { overflow: 'hidden', backgroundColor: bgBase },
      ]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={t('planner.pin')}
        onPress={() => onPick({ lat: 33.6844 + (Math.random() - 0.5) * 0.04, lng: 73.0479 + (Math.random() - 0.5) * 0.04 })}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid slice"
          style={is3d ? { transform: [{ scaleY: 0.92 }] } : undefined}
        >
          <Defs>
            <LinearGradient id="webSat" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor={c.okInk} stopOpacity={base === 'road' ? 0.06 : 0.25} />
              <Stop offset="100%" stopColor={landColor} stopOpacity={0.95} />
            </LinearGradient>
          </Defs>
          <Rect width={w} height={h} fill={bgBase} />
          <Path d={`M0,${h * 0.16} Q${w * 0.42},${h * 0.08} ${w * 0.68},${h * 0.28} T${w},${h * 0.2} L${w},${h} L0,${h} Z`} fill="url(#webSat)" />
          <Path d={`M${w * 0.12},${h * 0.55} Q${w * 0.35},${h * 0.44} ${w * 0.58},${h * 0.58} T${w},${h * 0.48} L${w},${h} L${w * 0.08},${h} Z`} fill={c.map.park} opacity={base === 'road' ? 0.65 : 0.45} />
          <Path d={`M0,${h * 0.72} L${w},${h * 0.34}`} stroke={base === 'hybrid' ? c.text2 : c.map.roadMajor} strokeWidth={base === 'hybrid' ? 2 : 1.5} opacity={0.7} />
          <Path d={`M${w * 0.36},0 L${w * 0.52},${h}`} stroke={c.map.roadMid} strokeWidth={1.2} opacity={0.65} />
          {base !== 'satellite' ? (
            <Path d={`M0,${h * 0.4} L${w},${h * 0.66}`} stroke={c.map.roadMinor} strokeWidth={1} opacity={0.55} />
          ) : null}

          {routePath ? (
            <>
              <Polyline points={routePath} fill="none" stroke={c.brand} strokeWidth={14} strokeOpacity={0.26} strokeLinecap="round" strokeLinejoin="round" />
              <Polyline points={routePath} fill="none" stroke={c.text1} strokeWidth={7} strokeOpacity={0.35} strokeLinecap="round" strokeLinejoin="round" />
              <Polyline points={routePath} fill="none" stroke={c.brand} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
              <Polyline points={routePath} fill="none" stroke={c.text1} strokeWidth={1.5} strokeOpacity={0.5} strokeDasharray="1 7" strokeLinecap="round" />
            </>
          ) : null}

          {userLoc && idxOf(userLoc) >= 0 ? (
            <>
              <Circle cx={coords[idxOf(userLoc)]!.x} cy={coords[idxOf(userLoc)]!.y} r={14} fill={c.info} opacity={0.24} />
              <Circle cx={coords[idxOf(userLoc)]!.x} cy={coords[idxOf(userLoc)]!.y} r={6} fill={c.info} stroke={c.text1} strokeWidth={2.5} />
            </>
          ) : null}

          {waypoints.map((wp, idx) => {
            const pt = coords[idxOf(wp)];
            if (!pt) return null;
            return (
              <Circle key={`wp-${idx}`} cx={pt.x} cy={pt.y} r={7} fill={c.text1} stroke={c.brand} strokeWidth={2.5} />
            );
          })}

          {meet && idxOf(meet) >= 0 ? (
            <>
              <Circle cx={coords[idxOf(meet)]!.x} cy={coords[idxOf(meet)]!.y} r={10} fill={c.brand} stroke={c.text1} strokeWidth={2.5} />
              <SvgText x={coords[idxOf(meet)]!.x} y={coords[idxOf(meet)]!.y + 3.5} textAnchor="middle" fontSize={9} fontWeight="700" fill={c.onBrand}>
                {'M'}
              </SvgText>
            </>
          ) : null}

          {dest && idxOf(dest) >= 0 ? (
            <>
              <Circle cx={coords[idxOf(dest)]!.x} cy={coords[idxOf(dest)]!.y} r={10} fill={c.text1} stroke={c.brand} strokeWidth={2.5} />
              <SvgText x={coords[idxOf(dest)]!.x} y={coords[idxOf(dest)]!.y + 3.5} textAnchor="middle" fontSize={9} fontWeight="700" fill={c.onBrand}>
                {'D'}
              </SvgText>
            </>
          ) : null}
        </Svg>
      </Pressable>

      <View style={[styles.controlsWrap, { bottom: fill ? (controlsBottomOffset ?? 170) : 10, right: fill ? 12 : 10 }]} pointerEvents="box-none">
        <MapOverlayControls
          compact={!fill}
          onOpenLayers={onOpenLayers}
          layersActiveCount={layersActiveCount}
          is3d={is3d}
          onToggle3d={onToggle3d}
          onPinAction={onPinAction}
          pinActive={pinActive}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controlsWrap: {
    position: 'absolute',
    right: 12,
  },
});
