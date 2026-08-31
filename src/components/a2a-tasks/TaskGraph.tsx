import { useEffect, useRef, useState } from 'react';
import {
	CONTEXT_ID,
	SCENARIOS,
	STATES,
	STATE_BY_ID,
	TRANSITIONS,
	findTransition,
	statusSnapshot,
	whyIllegal,
	type Actor,
	type Mode,
	type StateId,
	type Step,
} from './data';
import { ColorJson } from './json';
import { useCaps } from './store';
import './a2a.css';

interface LogRow {
	seq: number;
	from: StateId | null;
	to: StateId;
	actor: Actor;
	event: string;
	message?: string;
	annotations?: Record<Mode, string>;
	mcp?: string;
	artifact?: Step['artifact'];
}

interface Props {
	/** 's1'..'s6', 's6v' (cancel refused variant) or 'free'. */
	scenario: string;
	caption?: string;
}

const NODE_W = 132;
const NODE_H = 38;
const VIEW_W = 640;
const VIEW_H = 400;

function nodeRect(id: StateId) {
	const s = STATE_BY_ID[id];
	return { x: s.x - NODE_W / 2, y: s.y - NODE_H / 2, w: NODE_W, h: NODE_H };
}

// Per-edge curvature. Positive bows to one perpendicular side, negative to the
// other. The large values route long edges through the gaps between nodes
// instead of behind them: working→rejected arcs left of input-required,
// working→failed arcs right of auth-required.
const BOWS: Record<string, number> = {
	'working->rejected': 120,
	'working->failed': -190,
	'working->canceled': -35,
	'submitted->canceled': 45,
};

function edgePath(from: StateId, to: StateId) {
	const a = STATE_BY_ID[from];
	const b = STATE_BY_ID[to];
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len = Math.hypot(dx, dy) || 1;
	const ux = dx / len;
	const uy = dy / len;
	const trim = (x: number, y: number, sx: number, sy: number) => {
		const tx = Math.abs(sx) > 1e-6 ? NODE_W / 2 / Math.abs(sx) : Infinity;
		const ty = Math.abs(sy) > 1e-6 ? NODE_H / 2 / Math.abs(sy) : Infinity;
		const t = Math.min(tx, ty) + 5;
		return [x + sx * t, y + sy * t];
	};
	const [x1, y1] = trim(a.x, a.y, ux, uy);
	const [x2, y2] = trim(b.x, b.y, -ux, -uy);
	const bow = BOWS[`${from}->${to}`] ?? 20;
	const px = -uy * bow;
	const py = ux * bow;
	const mx = (x1 + x2) / 2 + px;
	const my = (y1 + y2) / 2 + py;
	return { d: `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`, lx: (x1 + x2) / 2 + px * 0.6, ly: (y1 + y2) / 2 + py * 0.6 };
}

function stepsFor(id: string): Step[] | null {
	if (id === 'free') return null;
	if (id === 's6v') return SCENARIOS.find((s) => s.id === 's6')!.variant!.steps;
	return SCENARIOS.find((s) => s.id === id)!.steps;
}

function rowsFromSteps(steps: Step[], count: number): LogRow[] {
	let prev: StateId | null = null;
	return steps.slice(0, count).map((st, seq) => {
		const row: LogRow = { seq, from: prev, to: st.to, actor: st.actor, event: st.event, message: st.statusMessage, annotations: st.annotations, mcp: st.mcp, artifact: st.artifact };
		prev = st.to;
		return row;
	});
}

function Icon({ name }: { name: 'skip-back' | 'back' | 'next' }) {
	if (name === 'skip-back')
		return (
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
				<rect x="2" y="3" width="2" height="10" fill="currentColor" />
				<path d="M13 3 L5 8 L13 13 Z" fill="currentColor" />
			</svg>
		);
	if (name === 'back')
		return (
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
				<path d="M12 3 L4 8 L12 13 Z" fill="currentColor" />
			</svg>
		);
	return (
		<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
			<path d="M4 3 L12 8 L4 13 Z" fill="currentColor" />
		</svg>
	);
}

const START_ANNOT: Record<Mode, string> = { poll: 'Returned inline by SendMessage', stream: 'First event on the stream: the Task object', push: 'Returned inline by SendMessage' };

export default function TaskGraph({ scenario, caption }: Props) {
	const caps = useCaps();
	const steps = stepsFor(scenario);
	const isFree = steps === null;

	const [idx, setIdx] = useState(0); // scripted: number of steps applied
	const [manual, setManual] = useState<LogRow[]>([]); // free play log
	const [mode, setMode] = useState<Mode>('poll');
	const [note, setNote] = useState('');
	const listRef = useRef<HTMLOListElement>(null);

	const log: LogRow[] = isFree ? manual : rowsFromSteps(steps!, idx);
	const current: StateId | null = log.length ? log[log.length - 1].to : null;
	const next: Step | undefined = isFree ? undefined : steps![idx];
	const atEnd = !isFree && idx >= steps!.length;

	useEffect(() => {
		if ((mode === 'stream' && !caps.streaming) || (mode === 'push' && !caps.pushNotifications)) setMode('poll');
	}, [caps, mode]);

	useEffect(() => {
		const el = listRef.current;
		if (el) el.scrollTop = el.scrollHeight;
	}, [log.length]);

	function fire(to: StateId) {
		// Free play only; scripted instances advance with the controls.
		if (!isFree) {
			if (next && next.to === to) {
				setIdx((i) => i + 1);
				setNote('');
			} else if (current) {
				setNote(next ? `This scenario goes to ${STATE_BY_ID[next.to].label} next. Use the controls, or try Free play further down.` : `${STATE_BY_ID[current].label} is terminal. ${whyIllegal(current, to)}`);
			}
			return;
		}
		setNote('');
		if (current === null) {
			if (to !== 'submitted') {
				setNote('A task begins in submitted when SendMessage returns a Task. Click submitted first.');
				return;
			}
			setManual([{ seq: 0, from: null, to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: START_ANNOT }]);
			return;
		}
		const t = findTransition(current, to);
		if (!t) {
			setNote(whyIllegal(current, to));
			return;
		}
		setManual((l) => [...l, { seq: l.length, from: current, to, actor: t.actor, event: t.event, message: t.note }]);
	}

	function reset() {
		setIdx(0);
		setManual([]);
		setNote('');
	}

	const reachable = new Set<StateId>(isFree ? (current ? TRANSITIONS.filter((t) => t.from === current).map((t) => t.to) : ['submitted']) : []);
	const firedEdges = new Set(log.filter((r) => r.from).map((r) => `${r.from}->${r.to}`));
	const visited = new Set<StateId>(log.map((r) => r.to));
	const previewEdge = next && current ? `${current}->${next.to}` : null;
	const previewNode = next ? next.to : null;
	const terminalNote = current && STATE_BY_ID[current].group === 'terminal' ? `${STATE_BY_ID[current].label}: ${STATE_BY_ID[current].blurb}` : '';

	return (
		<figure className="a2a a2a-taskgraph">
			<div className="a2a-controls">
				<div className="a2a-btnrow" role="group" aria-label="Observation mode">
					<span className="label">Observe by</span>
					<button className="a2a-btn" aria-pressed={mode === 'poll'} onClick={() => setMode('poll')}>
						polling GetTask
					</button>
					<button className="a2a-btn" aria-pressed={mode === 'stream'} disabled={!caps.streaming} onClick={() => setMode('stream')} title={caps.streaming ? '' : 'The Agent Card says streaming: false'}>
						streaming
					</button>
					<button className="a2a-btn" aria-pressed={mode === 'push'} disabled={!caps.pushNotifications} onClick={() => setMode('push')} title={caps.pushNotifications ? '' : 'The Agent Card says pushNotifications: false'}>
						push notifications
					</button>
					{(!caps.streaming || !caps.pushNotifications) && <span className="label">(greyed: the card says no)</span>}
				</div>
			</div>

			<div className="a2a-graph-wrap">
				<div className="a2a-graph-pane">
					<svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label="A2A task state machine. States grouped as in flight (submitted, working), interrupted (input-required, auth-required) and terminal (completed, failed, canceled, rejected).">
						<defs>
							<marker id="a2a-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
								<path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
							</marker>
						</defs>
						<line className="a2a-group-line" x1="0" y1="138" x2={VIEW_W} y2="138" />
						<line className="a2a-group-line" x1="0" y1="276" x2={VIEW_W} y2="276" />
						<text className="a2a-group-label" x="8" y="16">in flight</text>
						<text className="a2a-group-label" x="8" y="154">interrupted · resumable</text>
						<text className="a2a-group-label" x="8" y="292">terminal · closed forever</text>

						{TRANSITIONS.map((t) => {
							const { d, lx, ly } = edgePath(t.from, t.to);
							const key = `${t.from}->${t.to}`;
							const active = isFree && current === t.from;
							const fired = firedEdges.has(key);
							const preview = previewEdge === key;
							const cls = ['a2a-edge', t.actor, active ? 'active' : '', fired ? 'fired' : '', preview ? 'preview' : ''].join(' ');
							return (
								<g key={key}>
									<path className={cls} d={d} markerEnd="url(#a2a-arrow)" />
									<path className="a2a-edge-hit" d={d} onClick={() => fire(t.to)}>
										<title>{`${t.actor}: ${t.event}`}</title>
									</path>
									{(active || preview) && (
										<text className={`a2a-edge-label ${preview ? 'preview' : 'active'}`} x={lx} y={ly} textAnchor="middle">
											{t.event}
										</text>
									)}
								</g>
							);
						})}

						{STATES.map((s) => {
							const r = nodeRect(s.id);
							const isCurrent = current === s.id;
							const isReach = reachable.has(s.id);
							const isPreview = previewNode === s.id && !isCurrent;
							const isVisited = visited.has(s.id) && !isCurrent;
							const dim = current !== null && !isCurrent && !isReach && !isPreview && !isVisited;
							const clickable = isFree ? isReach || current === null : isPreview;
							return (
								<g
									key={s.id}
									className={['a2a-node', s.group, isCurrent ? 'current' : '', isVisited ? 'visited' : '', isReach ? 'reachable' : '', isPreview ? 'preview' : '', dim ? 'dim' : ''].join(' ')}
									style={{ cursor: clickable ? 'pointer' : 'default' }}
									onClick={() => fire(s.id)}
									role="button"
									aria-label={`${s.label}: ${s.blurb}`}
								>
									<rect x={r.x} y={r.y} width={r.w} height={r.h} rx={s.group === 'terminal' ? 0 : NODE_H / 2} />
									<text x={s.x} y={s.y + 5} textAnchor="middle">
										{s.label}
									</text>
								</g>
							);
						})}
					</svg>
					{(note || (isFree && terminalNote)) && (
						<div className="a2a-refused has-text" aria-live="polite">
							{note || terminalNote}
						</div>
					)}
				</div>

				<div className="a2a-log">
					<div className="a2a-log-head">
						<strong>Event log</strong>
						<span>
							{current ? (
								<>
									now: <span className={`a2a-state-badge ${STATE_BY_ID[current].group === 'terminal' ? 'terminal' : 'current'}`}>{STATE_BY_ID[current].label}</span>
								</>
							) : (
								<span style={{ color: '#777' }}>no task yet</span>
							)}
						</span>
					</div>
					<ol className="a2a-log-list" ref={listRef} aria-live="polite" aria-relevant="additions">
						{log.length === 0 && <li className="a2a-empty">{isFree ? 'Click submitted to start a task by hand.' : 'Press ▶ to send the first message.'}</li>}
						{log.map((row, i) => (
							<li key={row.seq} className={i === log.length - 1 ? 'live' : ''}>
								<div className="a2a-log-row">
									<span className={`a2a-actor ${row.actor}`} title={row.actor}>
										{row.actor === 'agent' ? 'A' : 'C'}
									</span>
									<span>{row.event}</span>
									<span className={`a2a-state-badge ${STATE_BY_ID[row.to].group === 'terminal' ? 'terminal' : ''}`}>{row.to}</span>
								</div>
								{row.message && <div className="a2a-msg">{row.message}</div>}
								{row.annotations && <div className="a2a-annot">{row.annotations[mode]}</div>}
								{row.mcp && <div className="a2a-annot mcp">{row.mcp}</div>}
								<details>
									<summary>TaskStatus</summary>
									<ColorJson value={statusSnapshot(row.to, row.message, row.actor, row.seq)} />
								</details>
								{row.artifact && (
									<details>
										<summary>TaskArtifactUpdateEvent</summary>
										<ColorJson value={{ taskId: 'task-01', contextId: CONTEXT_ID, artifact: { artifactId: row.artifact.artifactId, name: row.artifact.name, parts: [{ text: row.artifact.text }] }, append: row.artifact.append, lastChunk: row.artifact.lastChunk }} />
									</details>
								)}
							</li>
						))}
					</ol>
					<div className="a2a-transport" role="group" aria-label={isFree ? 'Free play controls' : 'Step controls'}>
						<button className="a2a-icon" onClick={reset} disabled={log.length === 0} title="Reset" aria-label="Reset">
							<Icon name="skip-back" />
						</button>
						{!isFree && (
							<>
								<button className="a2a-icon" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} title="Back one step" aria-label="Back one step">
									<Icon name="back" />
								</button>
								<button className="a2a-icon primary" onClick={() => setIdx((i) => i + 1)} disabled={atEnd} title="Next step" aria-label="Next step">
									<Icon name="next" />
								</button>
							</>
						)}
						<span className="a2a-preview" aria-live="polite">
							{isFree ? (
								<>
									<span className="label">free play</span> click a shaded state to move the task
								</>
							) : next ? (
								<>
									<span className="label">next</span> <span className={`a2a-actor ${next.actor}`}>{next.actor === 'agent' ? 'A' : 'C'}</span> {next.event} → <span className="a2a-state-badge preview">{next.to}</span>
								</>
							) : (
								<>
									<span className="label">end</span> {terminalNote}
								</>
							)}
						</span>
					</div>
				</div>
			</div>
			{caption && <figcaption className="a2a-caption">{caption}</figcaption>}
		</figure>
	);
}
