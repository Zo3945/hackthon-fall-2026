import { useState } from 'react';
import { SPEEDS } from '../usePond.js';
import { cloudiness, compass, saltiness, toF } from '../lib/health.js';
import SensorProblems from './SensorProblems.jsx';

// [full label, short label for phones, get value, format]
const READINGS = [
  ['Water temperature', 'Water', (f) => f.temp, (v) => `${toF(v).toFixed(0)}°F (${v.toFixed(1)}°C)`],
  ['Oxygen', 'Oxygen', (f) => f.doPct, (v) => `${v.toFixed(0)}% saturated`],
  ['Cloudiness', 'Cloudiness', (f) => f.turb, cloudiness],
  // AlanT has no pH sensor, so this spot shows dissolved solids when pH is missing
  (f) => (f.ph == null && f.tds != null
    ? ['Dissolved solids', 'Solids', (g) => g.tds, (v) => `${v.toFixed(0)} mg/L`]
    : ['Acidity (pH)', 'pH', (g) => g.ph, (v) => v.toFixed(1)]),
  ['Salt in the water', 'Salt', (f) => f.cond, (v) => `${saltiness(v)} (${v.toFixed(0)} µS/cm)`],
  ['Rain or snow this hour', 'Rain/snow', (f) => f.rain, (v) => (v < 0.05 ? 'None' : `${v.toFixed(1)} mm`)],
  ['Air temperature', 'Air', (f) => f.air, (v) => `${toF(v).toFixed(0)}°F`],
  // API gives km/h, we show mph
  ['Wind', 'Wind', (f) => (f.wind == null ? null : f), (f) => `${(f.wind * 0.621).toFixed(0)} mph${f.windDir == null ? '' : ` from the ${compass(f.windDir)}`}`],
  // AlanT's newer sensors: the last "true" hides them while they have no believable reading
  ['Nitrate', 'Nitrate', (f) => f.no3, (v) => `${v.toFixed(1)} mg/L`, true],
  ['Ammonia', 'Ammonia', (f) => f.nh3, (v) => `${v.toFixed(2)} mg/L`, true],
  ['Blue-green algae', 'Algae', (f) => f.algae, (v) => `${Math.round(v).toLocaleString()} cells/mL`, true],
];

export default function Dock({ pond }) {
  const { view, mode, connecting } = pond;
  const [open, setOpen] = useState(false); // phones only: the "More" sheet
  const [problems, setProblems] = useState(false); // the sensor problems chart
  const speed = <button className="speed" onClick={pond.cycleSpeed} aria-label="Playback speed">{SPEEDS[pond.speed].label}</button>;
  // shown in the top row on desktop, and in the More sheet on phones
  const problemsBtn = (where) => pond.history?.issues?.length > 0 && (
    <button className={`problems-btn ${where}`} onClick={() => { setProblems(true); setOpen(false); }}>Sensor problems</button>
  );
  return (
    <div className={open ? 'dock open' : 'dock'}>
      <div className="row">
        <button aria-pressed={mode === 'live'} onClick={pond.toggleLive}>
          {connecting ? 'Connecting…' : mode === 'live' ? 'Live' : <><span className="long">Live now</span><span className="short">Live</span></>}
        </button>
        <button className="primary" aria-pressed={pond.playing} onClick={pond.togglePlay}>{pond.playing ? 'Pause' : 'Play'}</button>
        <input
          className="scrub" type="range" min="0" max="10000" aria-label="Time"
          value={Math.round(view.progress * 10000)}
          onChange={(e) => pond.scrub(e.target.value / 10000)}
        />
        {problemsBtn('in-row')}
        {speed}
        <button className="sound" aria-pressed={pond.sound} aria-label={pond.sound ? 'Sound on' : 'Sound off'} onClick={pond.toggleSound}>
          <span className="long">{pond.sound ? 'Sound on' : 'Sound off'}</span>
          <span className="short" aria-hidden="true">{pond.sound ? '🔊' : '🔇'}</span>
        </button>
        <button className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button>
      </div>
      <div className="extra">
        <div className="events">
          <span>Jump to:</span>
          {pond.events.map((e) => (
            <button key={e.label} aria-pressed={pond.activeEvent === e.label} onClick={() => { pond.jumpTo(e.pos, e.label); setOpen(false); }}>{e.label}</button>
          ))}
          {problemsBtn('in-sheet')}
        </div>
        <div className="reads">
          {READINGS.map((r) => (typeof r === 'function' ? r(view.frame) : r)).map(([label, short, get, format, hideEmpty]) => {
            const v = get(view.frame);
            if (hideEmpty && v == null) return null;
            return (
              <div key={label}>
                <span className="long">{label}</span><span className="short">{short}</span>
                <b>{v == null ? 'No data' : format(v)}</b>
              </div>
            );
          })}
        </div>
        <div className="sheet-speed">Speed {speed}</div>
      </div>
      {problems && <SensorProblems pond={pond} onClose={() => setProblems(false)} />}
    </div>
  );
}
