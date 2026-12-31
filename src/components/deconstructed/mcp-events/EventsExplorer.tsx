import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { SCENARIOS, stepsOf, type Held, type LaneId, type ScenarioId, type Step, type Wire } from './data';
import { colorLine } from './json';
import './events.css';

// --- small renderers -------------------------------------------------------

function WireBlock({ wire }: { wire: Wire }) {
	const lines = wire.json === undefined ? [] : JSON.stringify(wire.json, null, 2).split('\n');
	return (
		<div className="evx-wire">
			<div className="evx-wire-title">{wire.title}</div>
			<pre>
				{wire.http && <span className="evx-http">{wire.http + (lines.length ? '\n\n' : '')}</span>}
				{lines.map((line, i) => {
					const key = line.match(/^\s*"([^"]+)":/)?.[1];
					const hit = key !== undefined && wire.hl?.includes(key);
					return (
						<span key={i} className={hit ? 'evx-line evx-hl' : 'evx-line'}>
							{colorLine(line)}
							{'\n'}
						</span>
					);
				})}
			</pre>
		</div>
	);
}

/** Backticks become <code>. Nothing else is interpreted. */
function Prose({ text }: { text: string }) {
	return <>{text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;
}

function Icon({ name }: { name: 'reset' | 'back' | 'next' }) {
	return (
		<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
			{name === 'reset' && <rect x="2" y="3" width="2" height="10" fill="currentColor" />}
			{name === 'reset' && <path d="M13 3 L5 8 L13 13 Z" fill="currentColor" />}
			{name === 'back' && <path d="M12 3 L4 8 L12 13 Z" fill="currentColor" />}
			{name === 'next' && <path d="M4 3 L12 8 L4 13 Z" fill="currentColor" />}
		</svg>
	);
}

// --- the diagram -----------------------------------------------------------

function Row({ step, lanes, state, onPick, n }: { step: Step; lanes: LaneId[]; state: 'past' | 'now' | 'future'; onPick: () => void; n: number }) {
	const N = lanes.length;
	const center = (id: LaneId) => ((lanes.indexOf(id) + 0.5) / N) * 100;
	let body: ReactNode;

	if (step.kind === 'time') {
		body = <div className="evx-time">{step.label}</div>;
	} else if (step.kind === 'local') {
		const i = lanes.indexOf(step.at);
		const side = i === 0 ? 'left' : i === N - 1 ? 'right' : 'mid';
		const style: CSSProperties = side === 'left' ? { left: 0 } : side === 'right' ? { right: 0 } : { left: `${center(step.at)}%`, transform: 'translateX(-50%)' };
		body = (
			<div className="evx-local-wrap">
				<span className="evx-dot" style={{ left: `${center(step.at)}%` }} />
				<span className={`evx-local ${side}${step.bad ? ' bad' : ''}`} style={style}>
					{step.label}
				</span>
			</div>
		);
	} else {
		const a = center(step.from);
		const b = center(step.to);
		const left = Math.min(a, b);
		const width = Math.abs(a - b);
		const dir = b > a ? 'ltr' : 'rtl';
		const span = { left: `${left}%`, width: `${width}%`, '--k': Math.abs(lanes.indexOf(step.from) - lanes.indexOf(step.to)) } as CSSProperties;
		const hi = Math.max(lanes.indexOf(step.from), lanes.indexOf(step.to));
		const lo = Math.min(lanes.indexOf(step.from), lanes.indexOf(step.to));
		// Labels on arrows that touch an outer lane hug that edge, so they do not get clipped on narrow screens.
		const edge = hi === N - 1 && lo > 0 ? ' edge-right' : lo === 0 && hi < N - 1 ? ' edge-left' : '';
		body = (
			<div className="evx-msg">
				<div className={`evx-arrow-label${edge}`} style={span}>
					<span>{step.label}</span>
				</div>
				<div className={`evx-arrow ${step.style} ${dir}`} style={span} />
				{step.reply && (
					<>
						<div className={`evx-arrow response ${dir === 'ltr' ? 'rtl' : 'ltr'}${step.replyBad ? ' bad' : ''}`} style={span} />
						<div className={`evx-arrow-label reply${edge}${step.replyBad ? ' bad' : ''}`} style={span}>
							<span>{step.reply}</span>
						</div>
					</>
				)}
			</div>
		);
	}

	return (
		<li className={`evx-row ${state} ${step.kind}`}>
			<button type="button" className="evx-row-btn" onClick={onPick} aria-current={state === 'now' ? 'step' : undefined} aria-label={`Step ${n}: ${step.title}`}>
				<span className="evx-clock">{step.clock}</span>
				<span className="evx-track">{body}</span>
			</button>
		</li>
	);
}

function Holds({ items }: { items: Held[] | undefined }) {
	if (!items || items.length === 0) return <span className="evx-hold none">nothing</span>;
	return (
		<>
			{items.map((h) => (
				<span key={h.k} className="evx-hold">
					<span className="k">{h.k}</span>
					{h.v && <span className="v">{h.v}</span>}
				</span>
			))}
		</>
	);
}

// --- the component ---------------------------------------------------------

export default function EventsExplorer() {
	const [sid, setSid] = useState<ScenarioId>('poll');
	const [broken, setBroken] = useState(false);
	const [idx, setIdx] = useState(0);

	const sc = SCENARIOS.find((s) => s.id === sid)!;
	const steps = stepsOf(sc, broken);
	const step = steps[Math.min(idx, steps.length - 1)];
	const fork = sc.shared.length;
	const lanes = sc.lanes.map((l) => l.id);
	const atEnd = idx >= steps.length - 1;

	function pick(id: ScenarioId) {
		setSid(id);
		setBroken(false);
		setIdx(0);
	}

	function setTrack(b: boolean) {
		if (b === broken) return;
		setBroken(b);
		// Land on the first step that differs, so the change is visible.
		setIdx(fork);
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') setIdx((i) => Math.min(steps.length - 1, i + 1));
		else if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
		else return;
		e.preventDefault();
	}

	return (
		<figure className="evx" onKeyDown={onKey}>
			<div className="evx-tabs" role="tablist" aria-label="Delivery mode">
				{SCENARIOS.map((s) => (
					<button key={s.id} type="button" role="tab" aria-selected={s.id === sid} className="evx-tab" onClick={() => pick(s.id)}>
						<span className="evx-tab-mode">{s.tab}</span>
						<span className="evx-tab-who">{s.who}</span>
					</button>
				))}
			</div>

			<div className="evx-intro">
				<p>{sc.why}</p>
				<p className="evx-sub">
					<span className="evx-label">subscribes to</span>
					<code>{sc.event.name}</code>
					<code>{JSON.stringify(sc.event.arguments)}</code>
				</p>
				<div className="evx-track-toggle" role="group" aria-label="Path">
					<button type="button" className="evx-btn" aria-pressed={!broken} onClick={() => setTrack(false)}>
						As planned
					</button>
					<button type="button" className="evx-btn break" aria-pressed={broken} onClick={() => setTrack(true)}>
						Break it: {sc.breakLabel}
					</button>
				</div>
			</div>

			<div className="evx-body">
				<div className="evx-diagram" style={{ '--lanes': lanes.length } as CSSProperties}>
					<div className="evx-lanes">
						<span className="evx-clock" />
						<div className="evx-lane-heads">
							{sc.lanes.map((l) => {
								const awake = step.awake.includes(l.id);
								return (
									<div key={l.id} className={`evx-lane-head${awake ? '' : ' asleep'}`}>
										<span className="evx-role">
											<span className="evx-led" title={awake ? 'running' : 'not running'} />
											{l.role}
										</span>
										<span className="evx-name">{l.name}</span>
										{l.id !== 'upstream' && (
											<span className="evx-holds" aria-label={`${l.role} holds`}>
												<Holds items={step.holds[l.id]} />
											</span>
										)}
									</div>
								);
							})}
						</div>
					</div>

					<div className="evx-rows-wrap">
						<div className="evx-lifelines" aria-hidden="true">
							{lanes.map((id, i) => (
								<span key={id} style={{ left: `${((i + 0.5) / lanes.length) * 100}%` }} />
							))}
						</div>
						<ol className="evx-rows">
							{steps.map((st, i) => (
								<Row key={`${sid}-${broken}-${i}`} step={st} lanes={lanes} n={i + 1} state={i < idx ? 'past' : i === idx ? 'now' : 'future'} onPick={() => setIdx(i)} />
							))}
						</ol>
					</div>

					<div className="evx-transport" role="group" aria-label="Step controls">
						<button type="button" className="evx-icon" onClick={() => setIdx(0)} disabled={idx === 0} title="Back to the start" aria-label="Back to the start">
							<Icon name="reset" />
						</button>
						<button type="button" className="evx-icon" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} title="Previous step" aria-label="Previous step">
							<Icon name="back" />
						</button>
						<button type="button" className="evx-icon primary" onClick={() => setIdx((i) => Math.min(steps.length - 1, i + 1))} disabled={atEnd} title="Next step" aria-label="Next step">
							<Icon name="next" />
						</button>
						<span className="evx-count">
							step {idx + 1} of {steps.length}
						</span>
					</div>
				</div>

				<div className="evx-detail-cell">
				<div className="evx-detail" aria-live="polite">
					<div className="evx-detail-head">
						<span className="evx-label">{step.clock}</span>
						<strong>{step.title}</strong>
					</div>
					<p>
						<Prose text={step.note} />
					</p>
					{step.wire?.map((w) => <WireBlock key={w.title} wire={w} />)}
					{atEnd && <p className="evx-end">{broken ? sc.brokenEnd : sc.plannedEnd}</p>}
				</div>
				</div>
			</div>

			<figcaption className="evx-caption">
				Pick a mode, then step through it (the arrow keys work too). The boxes under each party show what it is holding for this subscription at the current step, and a hollow dot means that
				process is not running. Solid arrows are requests, dashed arrows are responses. Then press <em>Break it</em>.
			</figcaption>
		</figure>
	);
}
