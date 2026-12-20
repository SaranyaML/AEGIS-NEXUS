import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  ClockRange,
  Credit,
  EllipsoidTerrainProvider,
  HeadingPitchRange,
  UrlTemplateImageryProvider,
  WebMercatorTilingScheme,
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
import { CESIUM_ION_TOKEN, HAS_ION, HOME_VIEW, NIGHT_LIGHTS, RADAR, getBaseLayer } from '../../config/globe.js';
import { createHillshadeProvider, createTerrariumTerrain } from './terrariumTerrain.js';

if (HAS_ION) Ion.defaultAccessToken = CESIUM_ION_TOKEN;

const ICE = Color.fromCssColorString('#B9E8F5');
const FROST = Color.fromCssColorString('#6CA6D9');
const NAVY = Color.fromCssColorString('#0B1726');
const WARN = Color.fromCssColorString('#F2B84B');
const STEEL = Color.fromCssColorString('#1D3552');
/** Below this camera height (m) the globe shows daylight imagery instead of the real night side. */
const CLOSE_UP_HEIGHT = 4_500_000;

/** Outline/fill colours that stay readable on light (street map) and dark (satellite) imagery. */
const boundaryStyle = (imagery) =>
  getBaseLayer(imagery).dark
    ? { line: ICE, fill: FROST.withAlpha(0.16) }
    : { line: STEEL, fill: FROST.withAlpha(0.22) };

/** XYZ tile provider in Web Mercator with a visible credit. */
const xyzProvider = ({ url, maximumLevel, credit }) =>
  new UrlTemplateImageryProvider({
    url,
    maximumLevel,
    tilingScheme: new WebMercatorTilingScheme(),
    credit: new Credit(credit, true),
  });

function createBaseLayer(id) {
  const cfg = getBaseLayer(id);
  if (cfg.id === 'ion') {
    if (!HAS_ION) return createBaseLayer('sentinel');
    return ImageryLayer.fromWorldImagery({ style: IonWorldImageryStyle.AERIAL_WITH_LABELS });
  }
  if (cfg.id === 'osm') return new ImageryLayer(new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' }));
  return new ImageryLayer(xyzProvider(cfg));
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
  {
    imagery = 'sentinel',
    terrain = true,
    relief = true,
    lighting = true,
    nightLights = true,
    radarPath = null,
    spin = false,
    place,
    showBoundary,
    pickedPoint,
    onPick,
    onReady,
    onStatus,
    onImageryError,
    reduceMotion,
    markers,
    route,
    interactive = true,
    frameOffset = 0, // metres to shift the camera sideways, e.g. to place the Earth right of a HUD
    homeHeight = HOME_VIEW.height,
  },
  ref
) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const onPickRef = useRef(onPick);
  const onStatusRef = useRef(onStatus);
  const onImageryErrorRef = useRef(onImageryError);
  const spinRef = useRef(spin);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  onPickRef.current = onPick;
  onStatusRef.current = onStatus;
  onImageryErrorRef.current = onImageryError;
  spinRef.current = spin && !reduceMotion;

  const flyDuration = reduceMotion ? 0 : 2;

  // ---- Create / destroy the viewer ----
  useEffect(() => {
    let viewer;
    try {
      viewer = new Viewer(containerRef.current, {
        baseLayer: false,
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
        // Render only when something changes (saves GPU/battery); re-render each simulated
        // minute so the real-time sun position and day/night terminator stay current.
        requestRenderMode: true,
        maximumRenderTimeChange: 60,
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
    const { scene, camera, clock } = viewer;

    // Real-time clock → the sun is where it actually is right now.
    clock.currentTime = JulianDate.now();
    clock.multiplier = 1;
    clock.clockRange = ClockRange.UNBOUNDED;
    clock.shouldAnimate = true;

    // Physically based atmosphere: blue rim, ground haze and sun-driven lighting.
    scene.globe.baseColor = NAVY;
    scene.skyAtmosphere.show = true;
    scene.globe.showGroundAtmosphere = true;
    scene.globe.dynamicAtmosphereLighting = true;
    scene.globe.dynamicAtmosphereLightingFromSun = true;
    scene.fog.enabled = true;
    scene.globe.depthTestAgainstTerrain = false;
    camera.setView({ destination: Cartesian3.fromDegrees(HOME_VIEW.lon, HOME_VIEW.lat, homeHeight) });
    if (frameOffset) camera.moveLeft(frameOffset);

    // Streaming status (tiles still loading) for the loading indicator.
    const removeProgress = scene.globe.tileLoadProgressEvent.addEventListener((queued) =>
      onStatusRef.current?.({ loadingTiles: queued })
    );
    scene.globe.tileCacheSize = 400; // keep more tiles in memory → smoother revisits

    // Optional slow rotation of the whole-Earth view.
    const removeTick = clock.onTick.addEventListener(() => {
      if (spinRef.current && camera.positionCartographic.height > 6_000_000) {
        camera.rotate(Cartesian3.UNIT_Z, -0.0008);
        scene.requestRender();
      }
    });

    // Accessibility: Cesium's logo image has a title but no alt text.
    viewer.cesiumWidget.creditContainer.querySelectorAll('img').forEach((img) => {
      img.alt = img.title || 'Cesium';
    });

    // Preview mode: no camera input (page scroll and clicks pass through to the surrounding link).
    if (!interactive) scene.screenSpaceCameraController.enableInputs = false;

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
      removeProgress();
      removeTick();
      if (!viewer.isDestroyed()) viewer.destroy();
      viewerRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Base imagery (bottom layer), with failure detection for graceful fallback ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return undefined;
    const layer = createBaseLayer(imagery);
    viewer.imageryLayers.add(layer, 0);
    let errors = 0;
    let reported = false;
    let removeError = () => {};
    const watch = (provider) => {
      removeError = provider.errorEvent.addEventListener(() => {
        errors += 1;
        if (errors >= 12 && !reported) {
          reported = true;
          onImageryErrorRef.current?.(imagery);
        }
      });
    };
    if (layer.ready) watch(layer.imageryProvider);
    else layer.readyEvent.addEventListener((provider) => watch(provider));
    layer.errorEvent.addEventListener(() => !reported && ((reported = true), onImageryErrorRef.current?.(imagery)));
    viewer.scene.requestRender();
    return () => {
      removeError();
      if (!viewer.isDestroyed()) {
        viewer.imageryLayers.remove(layer, true);
        viewer.scene.requestRender();
      }
    };
  }, [imagery, ready]);

  // ---- Real 3D terrain (Cesium World Terrain) when a token is configured ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    const report = (t) => onStatusRef.current?.({ terrainSource: t.source, terrainNote: t.note || null });
    if (!terrain) {
      viewer.scene.terrainProvider = new EllipsoidTerrainProvider();
      report({ source: 'off' });
    } else if (HAS_ION) {
      // Cesium World Terrain; if ion refuses or fails, fall back to the open Terrain Tiles.
      // No vertex normals: with them Cesium switches to vertex lighting, which ignores the night-lights
      // layer's day/night alpha (city lights would cover the sunlit side). Relief shading comes from the
      // hillshade overlay instead, as with the open Terrain Tiles.
      const t = Terrain.fromWorldTerrain({ requestVertexNormals: false });
      let settled = false;
      t.readyEvent.addEventListener(() => {
        settled = true;
        report({ source: 'cesium' });
      });
      t.errorEvent.addEventListener((err) => {
        if (settled || viewer.isDestroyed()) return;
        settled = true;
        viewer.scene.terrainProvider = createTerrariumTerrain();
        viewer.scene.requestRender();
        report({ source: 'terrarium', note: `Cesium World Terrain unavailable (${err?.message || err || 'ion error'}); using Terrain Tiles` });
      });
      viewer.scene.setTerrain(t);
    } else {
      viewer.scene.terrainProvider = createTerrariumTerrain(); // real elevation, no key needed
      report({ source: 'terrarium' });
    }
    viewer.scene.requestRender();
  }, [terrain, ready]);

  // ---- Track whether the camera is close to the ground ----
  // Whole-Earth views show the real day/night state; close-up views (country, state, city)
  // switch to daylight satellite imagery so places can be explored at any hour.
  const [closeUp, setCloseUp] = useState(false);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return undefined;
    const { camera } = viewer;
    camera.percentageChanged = 0.05;
    const update = () => setCloseUp(camera.positionCartographic.height < CLOSE_UP_HEIGHT);
    update();
    return camera.changed.addEventListener(update);
  }, [ready]);
  const dayNight = lighting && !closeUp;

  // ---- Day/night lighting from the real sun position (whole-Earth view) ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.scene.globe.enableLighting = dayNight;
    viewer.scene.requestRender();
    onStatusRef.current?.({ dayNight, closeUp });
  }, [dayNight, closeUp, ready]);

  // ---- Relief shading computed from real terrain normals (makes mountains read in 3D) ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !terrain || !relief) return undefined;
    const layer = new ImageryLayer(createHillshadeProvider(), { alpha: 1 });
    viewer.imageryLayers.add(layer, Math.min(1, viewer.imageryLayers.length)); // just above the base map
    viewer.scene.requestRender();
    return () => {
      if (!viewer.isDestroyed()) {
        viewer.imageryLayers.remove(layer, true);
        viewer.scene.requestRender();
      }
    };
  }, [terrain, relief, imagery, ready]);

  // ---- City lights on the night side (NASA Black Marble) ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !nightLights || !dayNight) return undefined;
    const layer = new ImageryLayer(xyzProvider(NIGHT_LIGHTS), { dayAlpha: 0.0, nightAlpha: 1.0, brightness: 1.6 });
    viewer.imageryLayers.add(layer);
    viewer.scene.requestRender();
    return () => {
      if (!viewer.isDestroyed()) {
        viewer.imageryLayers.remove(layer, true);
        viewer.scene.requestRender();
      }
    };
  }, [nightLights, dayNight, ready]);

  // ---- Precipitation radar overlay (RainViewer), semi-transparent over the imagery ----
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !radarPath) return undefined;
    const layer = new ImageryLayer(
      xyzProvider({ url: `${radarPath}/256/{z}/{x}/{y}/2/1_1.png`, maximumLevel: RADAR.maximumLevel, credit: RADAR.credit }),
      { alpha: 0.75 }
    );
    viewer.imageryLayers.add(layer);
    viewer.scene.requestRender();
    return () => {
      if (!viewer.isDestroyed()) {
        viewer.imageryLayers.remove(layer, true);
        viewer.scene.requestRender();
      }
    };
  }, [radarPath, ready]);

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
        heightReference: HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: place.name,
        font: '500 14px Inter, Segoe UI, sans-serif',
        fillColor: Color.WHITE,
        outlineColor: NAVY,
        outlineWidth: 4,
        style: LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -14),
        heightReference: HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    if (place.boundary && showBoundary) {
      // With 3D terrain, geometry must be draped on the ground. Without terrain the surface
      // is the smooth ellipsoid, so plain geometry at height 0 is exact and renders everywhere.
      const clamp = terrain;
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
  }, [place, showBoundary, imagery, terrain, ready]);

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
        heightReference: HeightReference.CLAMP_TO_GROUND,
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
          heightReference: HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: m.label
          ? {
              text: m.label,
              font: '500 13px Inter, Segoe UI, sans-serif',
              fillColor: Color.WHITE,
              outlineColor: NAVY,
              outlineWidth: 4,
              style: LabelStyle.FILL_AND_OUTLINE,
              verticalOrigin: VerticalOrigin.BOTTOM,
              pixelOffset: new Cartesian2(0, -16),
              heightReference: HeightReference.CLAMP_TO_GROUND,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            }
          : undefined,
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
        material: getBaseLayer(imagery).dark ? ICE : STEEL,
        clampToGround: terrain,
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
  }, [route, imagery, terrain, ready, flyDuration]);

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
      /** Set the camera pose instantly (used by scroll-driven storytelling). */
      setPose({ lon, lat, height, heading = 0, pitch = -90 }) {
        const v = viewerRef.current;
        if (!v || v.isDestroyed()) return;
        v.camera.setView({
          destination: Cartesian3.fromDegrees(lon, lat, height),
          orientation: { heading: CesiumMath.toRadians(heading), pitch: CesiumMath.toRadians(pitch), roll: 0 },
        });
        v.scene.requestRender();
      },
      /** Fly to a camera pose: { lon, lat, height (m), heading°, pitch° }. */
      flyToView({ lon, lat, height, heading = 0, pitch = -90, duration }) {
        viewerRef.current?.camera.flyTo({
          destination: Cartesian3.fromDegrees(lon, lat, height),
          orientation: { heading: CesiumMath.toRadians(heading), pitch: CesiumMath.toRadians(pitch), roll: 0 },
          duration: reduceMotion ? 0 : duration ?? 3,
        });
      },
      zoomIn() {
        const v = viewerRef.current;
        if (!v) return;
        v.camera.zoomIn(v.camera.positionCartographic.height * 0.4);
        v.scene.requestRender();
      },
      /** Toggle between a straight-down view and a 50° tilted view of the same point (shows terrain relief). */
      tilt() {
        const v = viewerRef.current;
        if (!v) return;
        const { camera, scene } = v;
        const canvas = scene.canvas;
        const ray = camera.getPickRay(new Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2));
        const center = ray && scene.globe.pick(ray, scene);
        if (!center) return;
        const range = Cartesian3.distance(camera.positionWC, center);
        const tilted = camera.pitch > CesiumMath.toRadians(-60);
        camera.flyToBoundingSphere(new BoundingSphere(center, 0), {
          offset: new HeadingPitchRange(camera.heading, CesiumMath.toRadians(tilted ? -89.9 : -40), range),
          duration: flyDuration,
        });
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
