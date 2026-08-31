import { useState } from 'react';
import { AGENT_CARD, AGENT_CARD_FIELDS } from './data';
import { colorJsonLine } from './json';
import { setCaps, useCaps } from './store';
import './a2a.css';

// Card sections ↔ top-level JSON keys ↔ AGENT_CARD_FIELDS explanations.
type Section = 'identity' | 'interfaces' | 'streaming' | 'pushNotifications' | 'extendedAgentCard' | 'security' | 'skills';

const SECTION_KEYS: Record<Section, string[]> = {
	identity: ['name', 'description', 'provider', 'version'],
	interfaces: ['supportedInterfaces'],
	streaming: ['streaming'],
	pushNotifications: ['pushNotifications'],
	extendedAgentCard: ['extendedAgentCard'],
	security: ['securitySchemes', 'securityRequirements'],
	skills: ['skills', 'defaultInputModes', 'defaultOutputModes'],
};

const SECTION_FIELD: Record<Section, number> = {
	identity: 0,
	interfaces: 1,
	streaming: 2,
	pushNotifications: 3,
	extendedAgentCard: 4,
	security: 5,
	skills: 6,
};

function sectionForLine(topKey: string, line: string): Section | null {
	if (topKey === 'capabilities') {
		if (/"streaming"/.test(line)) return 'streaming';
		if (/"pushNotifications"/.test(line)) return 'pushNotifications';
		if (/"extendedAgentCard"/.test(line)) return 'extendedAgentCard';
		return null;
	}
	for (const [sec, keys] of Object.entries(SECTION_KEYS) as [Section, string[]][]) if (keys.includes(topKey)) return sec;
	return null;
}

export default function AgentCardExplorer() {
	const caps = useCaps();
	const [active, setHover] = useState<Section | null>(null);

	const card = {
		...AGENT_CARD,
		capabilities: { ...AGENT_CARD.capabilities, streaming: caps.streaming, pushNotifications: caps.pushNotifications },
	};
	const lines = JSON.stringify(card, null, 2).split('\n');

	let topKey = '';
	const rendered = lines.map((line, i) => {
		const m = line.match(/^  "([^"]+)":/);
		if (m) topKey = m[1];
		const sec = sectionForLine(topKey, line);
		const hit = sec !== null && sec === active;
		return (
			<span
				key={i}
				className={`json-line${hit ? ' a2a-hl' : ''}${sec ? ' linked' : ''}`}
				onMouseEnter={() => setHover(sec)}
				onMouseLeave={() => setHover(null)}
			>
				{colorJsonLine(line, i)}
			</span>
		);
	});

	const sectionProps = (sec: Section) => ({
		className: `idc-row${active === sec ? ' is-active' : ''}`,
		onMouseEnter: () => setHover(sec),
		onMouseLeave: () => setHover(null),
		tabIndex: 0,
		onFocus: () => setHover(sec),
		onBlur: () => setHover(null),
	});

	const capChip = (key: 'streaming' | 'pushNotifications', on: boolean) => (
		<button
			className={`idc-chip ${on ? 'on' : ''}`}
			aria-pressed={on}
			onClick={(e) => {
				e.stopPropagation();
				setCaps({ [key]: !on });
			}}
			title="Toggle. Changes which observation modes the figures below offer."
		>
			{key} <span className="mono">{String(on)}</span>
		</button>
	);

	const f = active !== null ? AGENT_CARD_FIELDS[SECTION_FIELD[active]] : null;

	return (
		<figure className="a2a">
			<div className="a2a-cols idc-cols">
				<div className="idc" aria-label="Agent Card, rendered">
					<div className="idc-head">
						<div className="idc-mono">{AGENT_CARD.name.slice(0, 1)}</div>
						<div>
							<div className="idc-kicker">A2A agent card</div>
							<div className="idc-name">{AGENT_CARD.name}</div>
						</div>
						<div className="idc-version mono">v{AGENT_CARD.version}</div>
					</div>

					<div {...sectionProps('identity')}>
						<div className="idc-label">Identity</div>
						<div className="idc-desc">{AGENT_CARD.description}</div>
						<div className="idc-sub">
							Provided by <strong>{AGENT_CARD.provider.organization}</strong> · <span className="mono">{AGENT_CARD.provider.url}</span>
						</div>
					</div>

					<div {...sectionProps('interfaces')}>
						<div className="idc-label">Reach it at</div>
						{AGENT_CARD.supportedInterfaces.map((it) => (
							<div key={it.url} className="idc-sub">
								<span className="idc-tag">{it.protocolBinding}</span> <span className="mono">{it.url}</span>{' '}
								<span style={{ color: '#777' }}>· protocol {it.protocolVersion}</span>
							</div>
						))}
					</div>

					<div className="idc-row idc-caps">
						<div className="idc-label">Capabilities</div>
						<div className="idc-chips">
							<span {...sectionProps('streaming')} className={`idc-chipwrap${active === 'streaming' ? ' is-active' : ''}`}>
								{capChip('streaming', caps.streaming)}
							</span>
							<span {...sectionProps('pushNotifications')} className={`idc-chipwrap${active === 'pushNotifications' ? ' is-active' : ''}`}>
								{capChip('pushNotifications', caps.pushNotifications)}
							</span>
							<span {...sectionProps('extendedAgentCard')} className={`idc-chipwrap${active === 'extendedAgentCard' ? ' is-active' : ''}`}>
								<span className="idc-chip static">
									extendedAgentCard <span className="mono">{String(AGENT_CARD.capabilities.extendedAgentCard)}</span>
								</span>
							</span>
						</div>
					</div>

					<div {...sectionProps('security')}>
						<div className="idc-label">To talk to it</div>
						<div className="idc-sub">
							{Object.entries(AGENT_CARD.securitySchemes).map(([name, sch]) => (
								<span key={name}>
									<span className="idc-tag">{name}</span> HTTP auth · {sch.httpAuthSecurityScheme.scheme}
								</span>
							))}
						</div>
					</div>

					<div {...sectionProps('skills')}>
						<div className="idc-label">Skills</div>
						<ul className="idc-skills">
							{AGENT_CARD.skills.map((sk) => (
								<li key={sk.id}>
									<strong>{sk.name}</strong> <span className="idc-desc">{sk.description}</span>
									<div className="idc-tags">
										{sk.tags.map((t) => (
											<span key={t} className="idc-tag">
												{t}
											</span>
										))}
									</div>
								</li>
							))}
						</ul>
					</div>

					<div className="idc-foot mono">GET https://analyst.example/.well-known/agent-card.json</div>
				</div>

				<div className="idc-json">
					<pre>{rendered}</pre>
				</div>
			</div>

			<div className="a2a-card-note" aria-live="polite">
				{f ? (
					<>
						<code>{f.path}</code> <span style={{ color: '#777' }}>({f.type})</span>
						<br />
						{f.meaning}
					</>
				) : (
					'Hover a section of the card, or a line of the JSON.'
				)}
			</div>
			<figcaption className="a2a-caption">
				The Analyst’s Agent Card, as a card and as the JSON your agent actually fetches. The two capability chips are live:
				flip one and the matching observation mode in every figure below is greyed out.
			</figcaption>
		</figure>
	);
}
