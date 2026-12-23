import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { HOUR } from '../lib/data.js';

// one row per sensor: [key in the problem list, label, short label for phones]
const ROWS = [
  ['Temp', 'Water temperature', 'Water'],
  ['DOpct', 'Oxygen', 'Oxygen'],
  ['Turb', 'Cloudiness', 'Cloudy'],
  ['pH', 'Acidity (pH)', 'pH'],
  ['Cond', 'Salt', 'Salt'],
  ['TDS', 'Dissolved solids', 'Solids'],
  ['WindSpeed', 'Wind', 'Wind'],
  ['Weather', 'Rain and air', 'Weather'],
  ['NO3', 'Nitrate', 'Nitrate'],
  ['NH3', 'Ammonia', 'Ammonia'],
  ['Phycoc', 'Blue-green algae', 'Algae'],
];

const KINDS = {
  offline: 'Offline (no readings)',
  stuck: 'Stuck (same reading for hours)',
  frozen: 'Frozen (same reading for hours)',
  glitch: 'Glitch removed',
  unusable: 'Readings not believable',
  absent: 'No such sensor',
};
const LEGEND = ['offline', 'stuck', 'glitch', 'unusable', 'absent'];

const TZ = 'America/New_York';
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
const span = (a, b) => (day(a) === day(b) ? day(a) : `${day(a)} to ${day(b)}`);
const hrs = (n) => `${n.toLocaleString()} hour${n === 1 ? '' : 's'}`;

/** Plain-words totals under the chart. */
function summary(issues, at) {
  const of = (kind, sensor) => issues.filter((x) => x[0] === kind && (sensor === undefined || x[1] === sensor));
  const total = (list) => list.reduce((s, x) => s + x[3] - x[2], 0);
  const lines = [];
  const off = of('offline', 'Temp');
  if (off.length) {
    const long = off.filter((x) => x[3] - x[2] >= 24).map((x) => span(at(x[2]), at(x[3] - 1)));
    lines.push(['offline', `Water sensor offline for ${hrs(total(off))}${long.length ? `, mostly ${long.join(' and ')}` : ''}.`]);
  }
  const stuck = of('stuck');
  if (stuck.length) lines.push(['stuck', `Oxygen sensor stuck for ${hrs(total(stuck))} in ${stuck.length} stretches. Those hours are left out.`]);
  const frozen = of('frozen');
  if (frozen.length) lines.push(['stuck', `Wind sensor frozen ${frozen.length} times (${frozen.map((x) => day(at(x[2]))).join(', ')}). Left out.`]);
  const glitch = of('glitch');
  if (glitch.length) lines.push(['glitch', `${hrs(total(glitch))} of glitches removed, mostly cloudiness spikes.`]);
  const swap = of('swap')[0];
  if (swap) lines.push(['swap', `${day(at(swap[2]))}: the water sensor changed from Alan to AlanT, so some readings jump. AlanT has no pH sensor but measures dissolved solids.`]);
  const bad = ROWS.filter(([k]) => of('unusable', k).length).map(([, label]) => label.toLowerCase());
  if (bad.length) lines.push(['unusable', `AlanT's ${bad.join(', ').replace(/, ([^,]*)$/, ' and $1')} readings aren't believable yet, so the site hides them.`]);
  return lines;
}

export default function SensorProblems({ pond, onClose }) {
  const closeRef = useRef(null);
  const hist = pond.history;

  useEffect(() => { closeRef.current?.focus(); }, []); // only when it opens, or focus keeps jumping back
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!hist) return null;
  const n = hist.n, issues = hist.issues || [];
  const at = (i) => hist.startMs + i * HOUR;
  const pct = (i) => `${(i / n) * 100}%`;
  const swap = issues.find((x) => x[0] === 'swap');

  // month ticks, placed at the 1st of each month (Eastern)
  const months = [];
  for (let m = 0; m < 12; m++) {
    const ms = Date.parse(`2026-${String(m + 1).padStart(2, '0')}-01T05:00:00Z`);
    const i = (ms - hist.startMs) / HOUR;
    if (i >= 0 && i < n) months.push([i, new Date(ms).toLocaleDateString('en-US', { month: 'short', timeZone: TZ })]);
  }

  const jump = (i) => { pond.jumpTo(i, null); onClose(); };

  // drawn on <body>: the dock's transform would otherwise trap this overlay inside the dock
  return createPortal(
    <div className="problems-back" onClick={onClose}>
      <div className="problems" role="dialog" aria-modal="true" aria-labelledby="problems-title" onClick={(e) => e.stopPropagation()}>
        <div className="problems-head">
          <div>
            <h2 id="problems-title">Sensor problems in {new Date(hist.startMs).getUTCFullYear()}</h2>
            <p>Every gap, stuck reading and glitch we found, {span(hist.startMs, at(n - 1))}. Tap one to see that moment.</p>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close sensor problems">Close</button>
        </div>

        <div className="chart">
          <div className="chart-row ticks" aria-hidden="true">
            <span />
            <div className="track">
              {months.map(([i, label]) => <span key={label} className="tick" style={{ left: pct(i) }}>{label}</span>)}
            </div>
          </div>
          {ROWS.map(([key, label, short]) => (
            <div className="chart-row" key={key}>
              <span className="row-label"><span className="long">{label}</span><span className="short">{short}</span></span>
              <div className="track">
                {months.map(([i]) => <span key={i} className="grid" style={{ left: pct(i) }} />)}
                {issues.filter((x) => x[1] === key).map(([kind, , a, b]) => {
                  const text = `${label}: ${KINDS[kind].toLowerCase()}, ${span(at(a), at(b - 1))} (${hrs(b - a)})`;
                  const style = { left: pct(a), width: pct(b - a) };
                  return kind === 'absent'
                    ? <span key={`${kind}${a}`} className="mark absent" style={style} title={text} />
                    : <button key={`${kind}${a}`} className={`mark ${kind}`} style={style} title={text} aria-label={text} onClick={() => jump(a)} />;
                })}
                {swap && <span className="swapline" style={{ left: pct(swap[2]) }} />}
              </div>
            </div>
          ))}
        </div>

        <div className="legend">
          {LEGEND.map((k) => <span key={k}><i className={`mark ${k}`} />{KINDS[k].replace(' (same reading for hours)', '')}</span>)}
          {swap && <span><i className="swapline" />Sensor changed</span>}
        </div>

        <ul className="problems-list">
          {summary(issues, at).map(([kind, text]) => <li key={text}><i className={kind === 'swap' ? 'swapline' : `mark ${kind}`} />{text}</li>)}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
