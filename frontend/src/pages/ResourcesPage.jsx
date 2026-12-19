import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { useIntelligence } from '../context/IntelligenceContext.jsx';

/** Share of the vulnerable population assumed to need support, by peak 7-day risk level. */
const SUPPORT_BY_LEVEL = { low: 0, moderate: 0.25, high: 0.6, severe: 1 };

/** Per-person needs. Water and shelter space follow Sphere humanitarian minimums; others are planning assumptions. */
const DEFAULT_NEEDS = {
  blankets: { label: 'Blankets', perPerson: 2, perDay: false, unit: 'blankets', basis: '2 per person (one-off)' },
  clothing: { label: 'Warm clothing sets', perPerson: 1, perDay: false, unit: 'sets', basis: '1 set per person (one-off)' },
  meals: { label: 'Meals', perPerson: 3, perDay: true, unit: 'meals', basis: '3 per person per day' },
  water: { label: 'Water', perPerson: 15, perDay: true, unit: 'litres', basis: '15 L per person per day (Sphere minimum)' },
  shelter: { label: 'Shelter space', perPerson: 3.5, perDay: false, unit: 'm²', basis: '3.5 m² covered space per person (Sphere)' },
  medical: { label: 'Medical consultations', perPerson: 0.02, perDay: true, unit: 'consultations', basis: '1 per 50 people per day (assumption)' },
};

const n = (v) => Math.round(v).toLocaleString('en-IN');

/** Resource Forecasting — estimated demand from documented assumptions, never presented as verified inventory. */
export default function ResourcesPage() {
  const { items } = useIntelligence();
  const assessed = items.filter((i) => i.result?.ok);
  const [locId, setLocId] = useState(assessed[0]?.id || '');
  const [population, setPopulation] = useState('');
  const [vulnerablePct, setVulnerablePct] = useState(2);
  const [needs, setNeeds] = useState(DEFAULT_NEEDS);
  const [inventory, setInventory] = useState({});

  const loc = assessed.find((i) => i.id === locId) || assessed[0];
  const daily = loc?.result.assessment.daily || [];
  const elevatedDays = daily.filter((d) => d.score >= 25);
  const peak = daily.reduce((m, d) => (d.score > m.score ? d : m), { score: -1, level: 'low' });
  const [daysOverride, setDaysOverride] = useState('');
  const days = daysOverride === '' ? elevatedDays.length : Math.max(0, Number(daysOverride) || 0);

  const pop = Math.max(0, Number(population) || 0);
  const supportRate = SUPPORT_BY_LEVEL[peak.level] ?? 0;
  const people = pop * (vulnerablePct / 100) * supportRate;

  const rows = useMemo(
    () =>
      Object.entries(needs).map(([key, need]) => {
        const demand = people * need.perPerson * (need.perDay ? Math.max(days, 0) : 1);
        const stock = inventory[key];
        return { key, ...need, demand, stock, gap: stock === undefined || stock === '' ? null : Math.max(0, demand - Number(stock)) };
      }),
    [needs, people, days, inventory]
  );

  return (
    <div className="page">
      <PageHeader
        icon={Package}
        eyebrow="Preparedness"
        title="Resource Forecasting"
        description="Estimate possible winter-relief needs from the forecast risk and your own population figures. Every assumption is shown and editable."
      />

      <div className="notice glass" role="note">
        <DataBadge kind="estimate" />
        <p>
          These are <strong>estimated demand</strong> figures, not verified inventory, and do not represent real facilities
          or stock. Enter verified stock yourself to see a gap analysis.
        </p>
      </div>

      {assessed.length === 0 ? (
        <section className="glass panel">
          <EmptyState icon={Package} title="No assessed locations" action={<Link className="btn" to="/">Add locations</Link>}>
            <p>Add a location to your watchlist so its 7-day winter-risk forecast can drive the estimate.</p>
          </EmptyState>
        </section>
      ) : (
        <>
          <section className="glass panel res-inputs" aria-label="Inputs">
            <label className="tf-field">
              <span>Location</span>
              <select className="field" value={loc.id} onChange={(e) => setLocId(e.target.value)}>
                {assessed.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} — risk {i.result.assessment.score}
                  </option>
                ))}
              </select>
            </label>
            <label className="tf-field">
              <span>Population of the area (you provide)</span>
              <input className="field" type="number" min="0" placeholder="e.g. 50000" value={population} onChange={(e) => setPopulation(e.target.value)} />
            </label>
            <label className="tf-field">
              <span>Vulnerable share (%) — e.g. homeless, outdoor workers</span>
              <input className="field" type="number" min="0" max="100" step="0.5" value={vulnerablePct} onChange={(e) => setVulnerablePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
            </label>
            <label className="tf-field">
              <span>Days of support (forecast: {elevatedDays.length} day(s) ≥ Moderate)</span>
              <input className="field" type="number" min="0" max="30" placeholder={String(elevatedDays.length)} value={daysOverride} onChange={(e) => setDaysOverride(e.target.value)} />
            </label>
          </section>

          <section className="glass panel" aria-labelledby="calc-title">
            <div className="panel-head">
              <h2 id="calc-title" className="section-title">
                Estimated demand — {loc.name}
              </h2>
              <span className="small">
                Peak 7-day risk:{' '}
                {peak.score >= 0 ? (
                  <RiskBadge level={{ id: peak.level, label: peak.level[0].toUpperCase() + peak.level.slice(1) }} score={peak.score} />
                ) : (
                  '—'
                )}
              </span>
            </div>
            <p className="formula">
              People needing support = population {n(pop)} × vulnerable {vulnerablePct}% × support rate {Math.round(supportRate * 100)}% (for
              peak level) = <strong>{n(people)}</strong>
              {pop === 0 && <span className="subtle"> — enter a population to calculate</span>}
            </p>
            <div className="table-wrap">
              <table className="status-table">
                <thead>
                  <tr>
                    <th scope="col">Resource</th>
                    <th scope="col">Assumption (editable)</th>
                    <th scope="col" className="num">Estimated demand</th>
                    <th scope="col" className="num">Verified stock (you enter)</th>
                    <th scope="col" className="num">Gap</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <th scope="row">{r.label}</th>
                      <td>
                        <label className="inline-assump">
                          <input
                            className="field field-sm"
                            type="number"
                            min="0"
                            step="0.01"
                            value={r.perPerson}
                            aria-label={`${r.label} per person`}
                            onChange={(e) => setNeeds({ ...needs, [r.key]: { ...needs[r.key], perPerson: Math.max(0, Number(e.target.value) || 0) } })}
                          />
                          <span className="subtle small">{r.basis}</span>
                        </label>
                      </td>
                      <td className="num">
                        {n(r.demand)} {r.unit}
                      </td>
                      <td className="num">
                        <input
                          className="field field-sm"
                          type="number"
                          min="0"
                          placeholder="—"
                          value={inventory[r.key] ?? ''}
                          aria-label={`Verified stock of ${r.label}`}
                          onChange={(e) => setInventory({ ...inventory, [r.key]: e.target.value })}
                        />
                      </td>
                      <td className="num">{r.gap === null ? <span className="subtle">—</span> : r.gap === 0 ? 'Covered' : `${n(r.gap)} ${r.unit}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="subtle small">
              Support rates by peak risk level: Low 0%, Moderate 25%, High 60%, Severe 100% of the vulnerable population (planning
              assumptions). One-off items are counted once; daily items are multiplied by the days of support. Emergency shelters
              and facilities are not listed because AEGIS NEXUS has no verified facility data.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
