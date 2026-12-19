/** Radio-button group styled as a segmented control (keyboard accessible). */
export default function Segmented({ name, legend, value, options, onChange }) {
  return (
    <fieldset className="setting">
      <legend className="setting-label">{legend}</legend>
      <div className="segmented" role="radiogroup">
        {options.map((o) => (
          <label key={o.value} className={`segmented-option ${value === o.value ? 'is-selected' : ''}`}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
