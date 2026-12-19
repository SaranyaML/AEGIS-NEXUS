import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  GeoJsonDataSource,
  HeightReference,
  ImageryLayer,
  Ion,
  IonWorldImageryStyle,
  JulianDate,
  LabelStyle,
  Math as CesiumMath,
  OpenStreetMapImageryProvider,
  Rectangle,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  Terrain,
  VerticalOrigin,
  Viewer,
} from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import { CESIUM_ION_TOKEN, HAS_ION, HOME_VIEW } from '../../config/globe.js';

if (HAS_ION) Ion.defaultAccessToken = CESIUM_ION_TOKEN;

const ICE = Color.fromCssColorString('#B9E8F5');
const FROST = Color.fromCssColorString('#6CA6D9');
const NAVY = Color.fromCssColorString('#0B1726');
const WARN = Color.fromCssColorString('#F2B84B');
const STEEL = Color.fromCssColorString('#1D3552');

/** Outline/fill colours that stay readable on light (OSM) and dark (satellite) imagery. */
const boundaryStyle = (imagery) =>
  imagery === 'osm'
    ? { line: STEEL, fill: FROST.withAlpha(0.22) }
    : { line: ICE, fill: FROST.withAlpha(0.16) };

function createImageryLayer(id) {
  if (id === 'satellite' && HAS_ION) {
    return ImageryLayer.fromWorldImagery({ style: IonWorldImageryStyle.AERIAL_WITH_LABELS });
  }
  return new ImageryLayer(new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' }));
}

/**
 * CesiumJS globe.
 * Props:
 *  - imagery: 'satellite' | 'osm'
 *  - place: normalised place from services/geocoding.js (marker, boundary, fly-to)
 *  - showBoundary: draw the place's administrative outline when available
 *  - pickedPoint: { lat, lon } marker for a clicked point
 *  - onPick({ lat, lon }): user clicked on the globe
 *  - reduceMotion: skip camera animation
 * Ref methods: home(), zoomIn(), zoomOut()
 */
const GlobeViewer = forwardRef(function GlobeViewer(
  { imagery = 'osm', place, showBoundary, pickedPoint, onPick, onReady, reduceMotion, markers, route },
  ref
) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const onPickRef = useRef(onPick);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  onPickRef.current = onPick;

  const flyDuration = reduceMotion ? 0 : 2;

  // ---- Create / destroy the viewer ----
  useEffect(() => {
    let viewer;
    try {
      viewer = new Viewer(containerRef.current, {
        baseLayer: false,
        terrain: HAS_ION ? Terrain.fromWorldTerrain() : undefined,
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        requestRenderMode: true, // render only when something changes — saves GPU/battery
        maximumRenderTimeChange: Infinity,
      });
    } catch (err) {
      setError(
        err?.message?.includes('WebGL')
          ? 'Your browser or device does not support WebGL, which the 3D globe needs.'
          : 'The 3D globe could not start.'
      );
      return undefined;
    }

    viewerRef.current = viewer;
    if (import.meta.env.DEV) window.__aegisViewer = viewer; // debugging aid, dev builds only
    const { scene, camera } = viewer;
    scene.globe.baseColor = NAVY;
    scene.globe.enableLighting = false;
    scene.fog.enabled = true;
    camera.setView({ destination: Cartesian3.fromDegrees(HOME_VIEW.lon, HOME_VIEW.lat, HOME_VIEW.height) });

    const handler = new ScreenSpaceEventHandler(scene.canvas);
    handler.setInputAction((click) => {
      const ray = camera.getPickRay(click.position);
      const cartesian = ray && scene.globe.pick(ray, scene);
      if (!cartesian) return;
      const c = Cartographic.fromCartesian(cartesian);
      onPickRef.current?.({ lat: CesiumMath.toDegrees(c.latitude), lon: CesiumMath.toDegrees(c.longitude) });
    }, ScreenSpaceEventType.LEFT_CLICK);

    setReady(true);
    onReady?.();

    return () => {
      handler.destroy();
      if (!viewer.isDestroyed()) viewer.destroy();
      viewerRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Imagery ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.imageryLayers.removeAll();
    viewer.imageryLayers.add(createImageryLayer(imagery));
    viewer.scene.requestRender();
  }, [imagery, ready]);

  // ---- Fly to the selected place ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !place) return;
    const b = place.bbox;
    const isArea = b && Math.abs(b.north - b.south) > 0.02;
    // Pad the area by 12% so the whole outline stays in view.
    const padLat = isArea ? (b.north - b.south) * 0.12 : 0;
    const padLon = isArea ? (b.east - b.west) * 0.12 : 0;
    viewer.camera.flyTo({
      destination: isArea
        ? Rectangle.fromDegrees(
            Math.max(-180, b.west - padLon),
            Math.max(-90, b.south - padLat),
            Math.min(180, b.east + padLon),
            Math.min(90, b.north + padLat)
          )
        : Cartesian3.fromDegrees(place.lon, place.lat, 40_000),
      duration: flyDuration,
    });
  }, [place, ready, flyDuration]);

  // ---- Marker + administrative boundary for the selected place ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !place) return undefined;
    let cancelled = false;
    let dataSource = null;

    const marker = viewer.entities.add({
      position: Cartesian3.fromDegrees(place.lon, place.lat),
      point: {
        pixelSize: 11,
        color: ICE,
        outlineColor: NAVY,
        outlineWidth: 2,
        heightReference: HAS_ION ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: place.name,
        font: '600 14px Inter, Segoe UI, sans-serif',
        fillColor: Color.WHITE,
        outlineColor: NAVY,
        outlineWidth: 4,
        style: LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -14),
        heightReference: HAS_ION ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    if (place.boundary && showBoundary) {
      // With 3D terrain, geometry must be draped on the ground. Without terrain the surface
      // is the smooth ellipsoid, so plain geometry at height 0 is exact and renders everywhere.
      const clamp = HAS_ION;
      const style = boundaryStyle(imagery);
      GeoJsonDataSource.load(place.boundary, {
        fill: style.fill,
        stroke: Color.TRANSPARENT,
        clampToGround: clamp,
      }).then((ds) => {
        if (cancelled) return;
        // Draw a crisp outline along each polygon's outer ring.
        const now = JulianDate.now();
        for (const entity of [...ds.entities.values]) {
          const hierarchy = entity.polygon?.hierarchy?.getValue(now);
          if (!hierarchy?.positions?.length) continue;
          if (!clamp) {
            entity.polygon.height = 0;
            entity.polygon.outline = false;
          }
          ds.entities.add({
            polyline: {
              positions: [...hierarchy.positions, hierarchy.positions[0]],
              width: 2.5,
              material: style.line,
              clampToGround: clamp,
            },
          });
        }
        dataSource = ds;
        viewer.dataSources.add(ds);
        viewer.scene.requestRender();
      }).catch((err) => console.warn('[globe] boundary could not be drawn:', err));
    }
    viewer.scene.requestRender();

    return () => {
      cancelled = true;
      if (viewer.isDestroyed()) return;
      viewer.entities.remove(marker);
      if (dataSource) viewer.dataSources.remove(dataSource, true);
      viewer.scene.requestRender();
    };
  }, [place, showBoundary, imagery, ready]);

  // ---- Clicked-point marker ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !pickedPoint) return undefined;
    const entity = viewer.entities.add({
      position: Cartesian3.fromDegrees(pickedPoint.lon, pickedPoint.lat),
      point: {
        pixelSize: 9,
        color: WARN,
        outlineColor: NAVY,
        outlineWidth: 2,
        heightReference: HAS_ION ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    viewer.scene.requestRender();
    return () => {
      if (viewer.isDestroyed()) return;
      viewer.entities.remove(entity);
      viewer.scene.requestRender();
    };
  }, [pickedPoint, ready]);

  // ---- Risk layer: one marker per watched location, coloured by risk level and labelled ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !markers?.length) return undefined;
    const entities = markers.map((m) =>
      viewer.entities.add({
        position: Cartesian3.fromDegrees(m.lon, m.lat),
        point: {
          pixelSize: 16,
          color: Color.fromCssColorString(m.color),
          outlineColor: NAVY,
          outlineWidth: 2,
          heightReference: HAS_ION ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: m.label,
          font: '600 13px Inter, Segoe UI, sans-serif',
          fillColor: Color.WHITE,
          outlineColor: NAVY,
          outlineWidth: 4,
          style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: VerticalOrigin.BOTTOM,
          pixelOffset: new Cartesian2(0, -16),
          heightReference: HAS_ION ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      })
    );
    viewer.scene.requestRender();
    return () => {
      if (viewer.isDestroyed()) return;
      entities.forEach((e) => viewer.entities.remove(e));
      viewer.scene.requestRender();
    };
  }, [markers, ready]);

  // ---- Route line (NEXUS Travel): draw and fit the camera to it ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !route?.length) return undefined;
    const positions = Cartesian3.fromDegreesArray(route.flat());
    const line = viewer.entities.add({
      polyline: {
        positions,
        width: 4,
        material: imagery === 'osm' ? STEEL : ICE,
        clampToGround: HAS_ION,
      },
    });
    const lons = route.map((p) => p[0]);
    const lats = route.map((p) => p[1]);
    const padLon = Math.max(0.3, (Math.max(...lons) - Math.min(...lons)) * 0.15);
    const padLat = Math.max(0.3, (Math.max(...lats) - Math.min(...lats)) * 0.15);
    viewer.camera.flyTo({
      destination: Rectangle.fromDegrees(
        Math.min(...lons) - padLon,
        Math.min(...lats) - padLat,
        Math.max(...lons) + padLon,
        Math.max(...lats) + padLat
      ),
      duration: flyDuration,
    });
    viewer.scene.requestRender();
    return () => {
      if (viewer.isDestroyed()) return;
      viewer.entities.remove(line);
      viewer.scene.requestRender();
    };
  }, [route, imagery, ready, flyDuration]);

  // ---- Imperative camera controls (used by on-screen, keyboard-accessible buttons) ----
  useImperativeHandle(
    ref,
    () => ({
      home() {
        viewerRef.current?.camera.flyTo({
          destination: Cartesian3.fromDegrees(HOME_VIEW.lon, HOME_VIEW.lat, HOME_VIEW.height),
          duration: flyDuration,
        });
      },
      zoomIn() {
        const v = viewerRef.current;
        if (!v) return;
        v.camera.zoomIn(v.camera.positionCartographic.height * 0.4);
        v.scene.requestRender();
      },
      zoomOut() {
        const v = viewerRef.current;
        if (!v) return;
        v.camera.zoomOut(v.camera.positionCartographic.height * 0.6);
        v.scene.requestRender();
      },
    }),
    [flyDuration]
  );

  if (error) {
    return (
      <div className="globe-error" role="alert">
        <strong>3D globe unavailable</strong>
        <span>{error}</span>
      </div>
    );
  }

  return <div ref={containerRef} className="globe-canvas" aria-label="Interactive 3D globe" role="application" />;
});

export default GlobeViewer;
