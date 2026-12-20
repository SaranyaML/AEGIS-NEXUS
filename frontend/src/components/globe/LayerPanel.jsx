import { useState } from 'react';
import { Layers, X } from 'lucide-react';
import { BASE_LAYERS, HAS_ION } from '../../config/globe.js';

/**
 * Globe layer controls: one base map + independent overlays.
 * Disabled options explain why (e.g. missing Cesium ion token) instead of silently failing.
 */
function Toggle({ id, label, hint, checked, onChange, disabled }) {
  return (
    <label className={`lp-toggle ${disabled ? 'is-disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      <span>
        {label}
        {hint && (
          <span id={`${id}-hint`} className="lp-hint">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}

export default function LayerPanel({ layers, setLayer, riskOn, setRiskOn, radarInfo, ionAvailable = false, ionDetail = '' }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="layer-panel">
      <button
        className="globe-control-group lp-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="layer-panel-body"
      >
        <Layers size={16} aria-hidden="true" /> Layers
      </button>
      {open && (
        <div id="layer-panel-body" className="lp-body" role="group" aria-label="Map layers">
          <div className="lp-head">
            <strong>Map layers</strong>
            <button className="icon-btn icon-btn-sm" onClick={() => setOpen(false)} aria-label="Close layers">
              <X size={16} />
            </button>
          </div>

          <fieldset className="lp-section">
            <legend>Base map</legend>
            {BASE_LAYERS.map((b) => {
              const disabled = b.requiresIon && !ionAvailable;
              return (
                <label key={b.id} className={`lp-radio ${disabled ? 'is-disabled' : ''}`}>
                  <input
                    type="radio"
                    name="base-layer"
                    checked={layers.base === b.id}
                    disabled={disabled}
                    onChange={() => setLayer('base', b.id)}
                  />
                  <span>
                    {b.label}
                    <span className="lp-hint">{disabled ? (HAS_ION ? `Cesium ion unavailable: ${ionDetail || 'checking…'}` : 'Needs a Cesium ion token') : b.note}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <fieldset className="lp-section">
            <legend>Earth</legend>
            <Toggle
              id="lp-terrain"
              label="3D terrain (real elevation)"
              hint={HAS_ION ? 'Cesium World Terrain — tilt the camera to see relief' : 'Terrain Tiles (SRTM / GMTED / ETOPO, AWS Open Data) — tilt to see relief'}
              checked={layers.terrain}
              onChange={(v) => setLayer('terrain', v)}
            />
            <Toggle
              id="lp-relief"
              label="Relief shading"
              hint={layers.terrain ? 'Hillshade from real terrain normals' : 'Turn on 3D terrain first'}
              checked={layers.relief && layers.terrain}
              disabled={!layers.terrain}
              onChange={(v) => setLayer('relief', v)}
            />
            <Toggle
              id="lp-light"
              label="Day / night (real sun position)"
              hint="Whole-Earth view; zoomed-in views use daylight imagery"
              checked={layers.lighting}
              onChange={(v) => setLayer('lighting', v)}
            />
            <Toggle
              id="lp-night"
              label="City lights at night (NASA)"
              checked={layers.nightLights && layers.lighting}
              disabled={!layers.lighting}
              hint={!layers.lighting ? 'Turn on day / night first' : undefined}
              onChange={(v) => setLayer('nightLights', v)}
            />
            <Toggle id="lp-spin" label="Slow rotation (whole-Earth view)" checked={layers.spin} onChange={(v) => setLayer('spin', v)} />
          </fieldset>

          <fieldset className="lp-section">
            <legend>Overlays</legend>
            <Toggle id="lp-bound" label="Boundary of selected place" checked={layers.boundaries} onChange={(v) => setLayer('boundaries', v)} />
            <Toggle id="lp-risk" label="Winter risk (watched locations)" checked={riskOn} onChange={setRiskOn} />
            <Toggle id="lp-temp" label="Temperature (watched locations)" checked={layers.temperature} onChange={(v) => setLayer('temperature', v)} />
            <Toggle
              id="lp-radar"
              label="Precipitation radar (RainViewer)"
              hint={radarInfo || 'Latest radar composite; coverage varies by country'}
              checked={layers.radar}
              onChange={(v) => setLayer('radar', v)}
            />
          </fieldset>
        </div>
      )}
    </div>
  );
}
