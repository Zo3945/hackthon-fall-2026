const TZ = 'America/New_York';
const time = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const date = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: TZ });
const STALE_MS = 3 * 3600000;

function liveTag({ mode, liveFailed, view }) {
  if (mode === 'replay') {
    return { text: liveFailed ? 'Live feed unavailable. Showing the replay.' : 'Replay of recorded readings', on: false };
  }
  if (!view.liveNow) return { text: 'Looking back over the last 7 days', on: false };
  const sensor = view.station ? `${view.station} sensor` : 'Sensor';
  if (Date.now() - view.lastMs > STALE_MS) return { text: `${sensor} last reported at ${time(view.lastMs)}`, on: false };
  // Blue CoLab posts each reading ~15 min after it's taken, so say so before the gap looks broken
  return { text: `Live · ${sensor} · last reading ${time(view.lastMs)}`, on: true, note: 'Readings arrive about 15 min after they\'re taken.' };
}

export default function Header({ pond }) {
  const { view } = pond;
  const tag = liveTag(pond);
  return (
    <header className="top">
      <div>
        <div className="title"><span className="long">Choate Pond · Pace University Pleasantville</span><span className="short">Choate Pond · Pace</span></div>
        <div className="mood">{view.health.mood}</div>
        <div className="why">{view.health.why}</div>
      </div>
      <div className="date">
        <b>{date(view.timeMs)}</b>
        <span>{time(view.timeMs)} Eastern</span>
        <div className={tag.on ? 'livetag on' : 'livetag'}>{tag.text}</div>
        {tag.note && <div className="livenote">{tag.note}</div>}
        <div className="gap">
          {view.frame.swap ? 'Sensor changed here from Alan to AlanT, so some readings jump.'
            : view.frame.gap ? 'Sensor offline here. Showing the last known reading.' : ''}
        </div>
      </div>
    </header>
  );
}
