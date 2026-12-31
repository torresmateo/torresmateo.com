import { useState } from 'react';
import { DELIVERY_ORDER, EVENT_TYPE, EVENT_TYPE_FIELDS, MODE_METHOD, type EventTypeSection, type ScenarioId } from './data';
import { colorLine, compactJson } from './json';
import './events.css';

const SECTION_OF_KEY: Record<string, EventTypeSection> = {
	name: 'identity',
	description: 'identity',
	delivery: 'delivery',
	inputSchema: 'input',
	payloadSchema: 'payload',
};

const CHIP_ORDER: ScenarioId[] = ['poll', 'push', 'webhook'];

/** Backticks become <code>. Nothing else is interpreted. */
function Prose({ text }: { text: string }) {
	return <>{text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;
}

function list(items: string[]): string {
	if (items.length < 2) return items.join('');
	return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

export default function EventTypeCard() {
	const [on, setOn] = useState<Record<ScenarioId, boolean>>({ poll: true, push: true, webhook: true });
	const [hover, setHover] = useState<EventTypeSection | null>(null);
	const [pinned, setPinned] = useState<EventTypeSection | null>(null);
	const [refused, setRefused] = useState(false);
	const active = hover ?? pinned;

	const delivery = DELIVERY_ORDER.filter((m) => on[m]);
	const eventType = { ...EVENT_TYPE, delivery };

	const toggle = (m: ScenarioId) => {
		setPinned('delivery');
		if (on[m] && delivery.length === 1) {
			setRefused(true);
			return;
		}
		setRefused(false);
		setOn({ ...on, [m]: !on[m] });
	};

	const link = (sec: EventTypeSection) => ({
		onMouseEnter: () => setHover(sec),
		onMouseLeave: () => setHover(null),
		onClick: () => setPinned(pinned === sec ? null : sec),
	});

	const row = (sec: EventTypeSection) => ({
		...link(sec),
		className: `evc-row${active === sec ? ' is-active' : ''}`,
		tabIndex: 0,
		onFocus: () => setHover(sec),
		onBlur: () => setHover(null),
	});

	let topKey = '';
	const lines = compactJson(eventType).split('\n').map((line, i) => {
		const key = line.match(/^  "([^"]+)":/)?.[1];
		if (key) topKey = key;
		const sec = /^[{}]/.test(line) ? null : (SECTION_OF_KEY[topKey] ?? null);
		const cls = `evx-line${sec ? ' linked' : ''}${sec && sec === active ? ' evx-hl' : ''}`;
		return (
			<span key={i} className={cls} {...(sec ? link(sec) : {})}>
				{colorLine(line)}
				{'\n'}
			</span>
		);
	});

	const props = (schema: typeof EVENT_TYPE.inputSchema) =>
		Object.entries(schema.properties).map(([name, p]) => (
			<li key={name}>
				<code>{name}</code> <span className="evc-type">{p.type}</span>
				{p.enum && (
					<span className="evc-tags">
						{p.enum.map((v) => (
							<span key={v} className="evc-tag">{v}</span>
						))}
					</span>
				)}
				{p.default !== undefined && <span className="evc-type">default {JSON.stringify(p.default)}</span>}
				{p.description && <div className="evc-sub">{p.description}</div>}
			</li>
		));

	const field = active ? EVENT_TYPE_FIELDS[active] : null;

	return (
		<figure className="evx evc">
			<div className="evc-cols">
				<div className="evc-card" aria-label="Event type, rendered as a card">
					<div className="evc-head">
						<div className="evc-badge" aria-hidden="true">
							<svg viewBox="0 0 16 16" width="20" height="20">
								<path d="M9.5 1 L3 9 H7.5 L6.5 15 L13 7 H8.5 Z" fill="currentColor" />
							</svg>
						</div>
						<div>
							<div className="evc-kicker">MCP event type</div>
							<div className="evc-name">{EVENT_TYPE.name}</div>
						</div>
					</div>

					<div {...row('identity')}>
						<div className="evc-label">What it is</div>
						<div>{EVENT_TYPE.description}</div>
					</div>

					<div {...row('delivery')}>
						<div className="evc-label">Delivered by</div>
						<div className="evc-chips">
							{CHIP_ORDER.map((m) => (
								<button
									key={m}
									type="button"
									className={`evc-chip${on[m] ? ' on' : ''}`}
									aria-pressed={on[m]}
									onClick={(e) => {
										e.stopPropagation();
										toggle(m);
									}}
								>
									{m}
								</button>
							))}
						</div>
						<div className="evc-sub">
							A client starts with <Prose text={list(CHIP_ORDER.filter((m) => on[m]).map((m) => `\`${MODE_METHOD[m]}\``))} />.
						</div>
					</div>

					<div {...row('input')}>
						<div className="evc-label">Subscribe with</div>
						<ul className="evc-props">{props(EVENT_TYPE.inputSchema)}</ul>
					</div>

					<div {...row('payload')}>
						<div className="evc-label">Each event's data</div>
						<ul className="evc-props">{props(EVENT_TYPE.payloadSchema)}</ul>
					</div>

					<div className="evc-foot">one entry of events in an events/list result</div>
				</div>

				<div className="evc-json">
					<pre>{lines}</pre>
				</div>

				<div className="evc-note" aria-live="polite">
					{field ? (
						<>
							<code>{field.path}</code> <span className="evc-type">({field.type})</span>
							<br />
							{active === 'delivery' && refused ? (
								<Prose text="`delivery` can't be empty, so the last mode stays on. An event type nobody can receive has no reason to be listed." />
							) : (
								<Prose text={field.meaning} />
							)}
						</>
					) : (
						'Point at a section of the card or a line of the JSON, or tap one to keep it selected. The three delivery modes are switches.'
					)}
				</div>
			</div>
		</figure>
	);
}
