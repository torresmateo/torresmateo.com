import { useEffect, useRef, useState } from 'react';
import { CONTEXT_ID, TREE_FOLLOWUPS, TREE_INITIAL, type TreeTask } from './data';
import './a2a.css';

let artCounter = 0x9f2;

export default function ContextTree() {
	const [tasks, setTasks] = useState<TreeTask[]>(TREE_INITIAL);
	const [used, setUsed] = useState<number[]>([]);
	const [lastReq, setLastReq] = useState<object | null>(null);
	const timers = useRef<number[]>([]);

	useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

	function send(i: number) {
		const f = TREE_FOLLOWUPS[i];
		const id = `task-${String(tasks.length + 1).padStart(2, '0')}`;
		const artifactId = `art-${(artCounter++).toString(16)}`;
		const msg = {
			messageId: `msg-${String(tasks.length + 10).padStart(2, '0')}`,
			role: 'ROLE_USER',
			contextId: CONTEXT_ID,
			referenceTaskIds: f.references,
			parts: [{ text: f.prompt }],
		};
		setLastReq({ method: 'SendMessage', params: { message: msg } });
		setUsed((u) => [...u, i]);
		setTasks((t) => [...t, { id, prompt: f.prompt, state: 'working', referenceTaskIds: f.references, artifacts: [] }]);
		timers.current.push(
			window.setTimeout(() => {
				setTasks((t) => t.map((x) => (x.id === id ? { ...x, state: 'completed', artifacts: [{ artifactId, name: f.artifactName }] } : x)));
			}, 1800),
		);
	}

	function reset() {
		timers.current.forEach((t) => window.clearTimeout(t));
		timers.current = [];
		setTasks(TREE_INITIAL);
		setUsed([]);
		setLastReq(null);
	}

	const available = TREE_FOLLOWUPS.map((f, i) => ({ f, i })).filter(({ f, i }) => !used.includes(i) && f.references.every((r) => tasks.some((t) => t.id === r)));

	return (
		<figure className="a2a">
			<div className="a2a-btnrow" role="group" aria-label="Follow-ups">
				<span className="label">Send a follow-up</span>
				{available.map(({ f, i }) => (
					<button key={f.prompt} className="a2a-btn" onClick={() => send(i)}>
						{f.prompt}
					</button>
				))}
				{available.length === 0 && <span className="label">all sent</span>}
				<button className="a2a-btn" onClick={reset} style={{ marginLeft: 'auto' }}>
					reset
				</button>
			</div>
			<div className="a2a-cols">
				<div className="a2a-tree" aria-live="polite">
					<div>
						<span className="mono">contextId: {CONTEXT_ID}</span>
					</div>
					<ul>
						{tasks.map((t) => (
							<li key={t.id}>
								<span className="mono">{t.id}</span> <span className={`a2a-state-badge ${t.state === 'completed' ? 'terminal' : ''}`}>{t.state}</span>
								<div style={{ fontSize: '0.85rem' }}>“{t.prompt}”</div>
								{t.referenceTaskIds.length > 0 && (
									<div className="ref">
										referenceTaskIds: [{t.referenceTaskIds.join(', ')}]
									</div>
								)}
								{t.artifacts.map((a) => (
									<div className="ref" key={a.artifactId}>
										artifact <span className="mono">{a.name}</span> → <span className="mono">{a.artifactId}</span>
									</div>
								))}
							</li>
						))}
					</ul>
				</div>
				<div>
					<h4>Last request</h4>
					<pre>{lastReq ? JSON.stringify(lastReq, null, 2) : '// send a follow-up'}</pre>
				</div>
			</div>
			<figcaption className="a2a-caption">
				Each follow-up creates a new task beside the old one. <code>task-01</code> is completed and stays that way; the
				refinement points back to it with <code>referenceTaskIds</code>, keeps the artifact name <code>churn-q2</code>, and
				mints a new <code>artifactId</code>. Two follow-ups can be in flight at once under one context.
			</figcaption>
		</figure>
	);
}
