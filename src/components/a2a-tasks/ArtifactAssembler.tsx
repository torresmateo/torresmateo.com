import { useState } from 'react';
import { CONTEXT_ID, SCENARIOS, type ArtifactChunk } from './data';
import './a2a.css';

const CHUNKS: ArtifactChunk[] = SCENARIOS.find((s) => s.id === 's1')!
	.steps.filter((st) => st.artifact)
	.map((st) => st.artifact!);

// Add one more chunk so the append toggle has something to show.
const ALL: ArtifactChunk[] = [
	CHUNKS[0],
	{ ...CHUNKS[1], lastChunk: false, text: '\n2026-07,2.2% (preliminary)' },
	{ ...CHUNKS[1] },
];

export default function ArtifactAssembler() {
	const [arrived, setArrived] = useState(0);
	const [forceAppend, setForceAppend] = useState<boolean | null>(null);

	const chunks = ALL.slice(0, arrived).map((c, i) => ({ ...c, append: i === 0 ? false : forceAppend ?? c.append }));
	let assembled = '';
	for (const c of chunks) assembled = c.append ? assembled + c.text : c.text;
	const closed = chunks.length > 0 && chunks[chunks.length - 1].lastChunk;

	return (
		<figure className="a2a">
			<div className="a2a-btnrow">
				<button className="a2a-btn" disabled={arrived >= ALL.length} onClick={() => setArrived((a) => a + 1)}>
					next TaskArtifactUpdateEvent
				</button>
				<button className="a2a-btn" onClick={() => setArrived(0)}>
					reset
				</button>
				<span className="label" style={{ marginLeft: '0.5rem' }}>
					append on later chunks:
				</span>
				<button className="a2a-btn" aria-pressed={forceAppend === null} onClick={() => setForceAppend(null)}>
					as sent
				</button>
				<button className="a2a-btn" aria-pressed={forceAppend === true} onClick={() => setForceAppend(true)}>
					force true
				</button>
				<button className="a2a-btn" aria-pressed={forceAppend === false} onClick={() => setForceAppend(false)}>
					force false
				</button>
			</div>
			<div className="a2a-art">
				<div className="a2a-chunks" aria-label="Chunks">
					{ALL.map((c, i) => {
						const a = i < arrived;
						const append = i === 0 ? false : forceAppend ?? c.append;
						return (
							<span key={i} className={`a2a-chunk ${a ? 'arrived' : 'pending'}`}>
								#{i + 1} {c.artifactId} · append={String(append)} · lastChunk={String(c.lastChunk)}
							</span>
						);
					})}
				</div>
				<div className="a2a-cols">
					<div>
						<h4>
							Assembled artifact <code>churn-q2</code> {closed ? '(closed by lastChunk)' : arrived ? '(open)' : ''}
						</h4>
						<pre aria-live="polite">{assembled || '// nothing yet'}</pre>
					</div>
					<div>
						<h4>Last event</h4>
						<pre>
							{arrived
								? JSON.stringify(
										{
											taskId: 'task-01',
											contextId: CONTEXT_ID,
											artifact: { artifactId: chunks[arrived - 1].artifactId, name: chunks[arrived - 1].name, parts: [{ text: chunks[arrived - 1].text }] },
											append: chunks[arrived - 1].append,
											lastChunk: chunks[arrived - 1].lastChunk,
										},
										null,
										2,
									)
								: '// press next'}
						</pre>
					</div>
				</div>
			</div>
			<figcaption className="a2a-caption">
				With <code>append: true</code> the artifact grows; with <code>append: false</code> the chunk replaces what was
				there. <code>lastChunk: true</code> tells the client the artifact is complete. The agent chooses per event.
			</figcaption>
		</figure>
	);
}
