import { useState } from 'react';
import { ARCHETYPES, FORK_PROMPTS, forkResult, type Archetype } from './data';
import './a2a.css';

export default function FirstFork() {
	const [arch, setArch] = useState<Archetype>('hybrid');
	const [p, setP] = useState(2);
	const prompt = FORK_PROMPTS[p];
	const result = forkResult(arch, prompt.kind);
	const archDef = ARCHETYPES.find((a) => a.id === arch)!;

	return (
		<figure className="a2a">
			<div className="a2a-btnrow" role="group" aria-label="Agent archetype">
				<span className="label">The Analyst is</span>
				{ARCHETYPES.map((a) => (
					<button key={a.id} className="a2a-btn" aria-pressed={arch === a.id} onClick={() => setArch(a.id)}>
						{a.label}
					</button>
				))}
			</div>
			<div className="a2a-cols fork-cols">
				<div className="fork-prompts" role="group" aria-label="Prompt">
					<div className="label">You send</div>
					{FORK_PROMPTS.map((fp, i) => (
						<button key={fp.prompt} className={`fork-option${p === i ? ' is-active' : ''}`} aria-pressed={p === i} onClick={() => setP(i)}>
							<span className="fork-radio" aria-hidden="true" />
							<span>“{fp.prompt}”</span>
						</button>
					))}
				</div>
				<div className="a2a-fork-result" aria-live="polite">
					<div>
						<code>SendMessage</code> returns a <strong className="big">{result}</strong>
					</div>
					<p style={{ margin: '0.4rem 0 0' }}>
						<strong>{archDef.label}:</strong> {archDef.rule}
					</p>
					<p style={{ margin: '0.4rem 0 0', color: '#555' }}>{prompt.why}</p>
				</div>
			</div>
			<figcaption className="a2a-caption">
				The first fork. A Task exists only if the agent decides to create one. Everything in the rest of this post is
				downstream of the right-hand branch.
			</figcaption>
		</figure>
	);
}
