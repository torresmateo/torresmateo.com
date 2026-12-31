// Text version of the explorer, derived from data.ts. Used by Twin.astro (the
// in-page <details>) and by the markdown mirror of the post.
import { EVENT_TYPE, EVENT_TYPE_FIELDS, MODE_TABLE, SCENARIOS, type Scenario, type Step } from './data';
import { compactJson } from './json';

export function who(step: Step, s: Scenario): string {
	const role = (id: string) => s.lanes.find((l) => l.id === id)?.role ?? id;
	if (step.kind === 'msg') return `${role(step.from)} → ${role(step.to)}`;
	if (step.kind === 'local') return role(step.at);
	return 'time passes';
}

export function what(step: Step): string {
	if (step.kind === 'msg') return step.reply ? `${step.label} ⇠ ${step.reply}` : step.label;
	return step.label;
}

export function holding(step: Step, s: Scenario): string {
	return s.lanes
		.filter((l) => l.id !== 'upstream')
		.map((l) => {
			const h = step.holds[l.id];
			return `${l.role}: ${h && h.length ? h.map((x) => (x.v ? `${x.k} ${x.v}` : x.k)).join(', ') : 'nothing'}`;
		})
		.join('; ');
}

const cell = (t: string) => t.replace(/\|/g, '\\|').replace(/\s+/g, ' ');

function table(headers: string[], rows: string[][]): string {
	return [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
}

function wires(step: Step): string {
	return (step.wire ?? [])
		.map((w) => {
			const body = [w.http, w.json === undefined ? undefined : JSON.stringify(w.json, null, 2)].filter(Boolean).join('\n\n');
			return `${w.title}:\n\n\`\`\`\n${body}\n\`\`\``;
		})
		.join('\n\n');
}

function path(title: string, steps: Step[], s: Scenario, from: number): string {
	const rows = steps.map((st, i) => [String(from + i), st.clock, who(st, s), what(st), holding(st, s)]);
	const notes = steps.map((st, i) => [`**${from + i}. ${st.title}.** ${st.note}`, wires(st)].filter(Boolean).join('\n\n')).join('\n\n');
	return `#### ${title}\n\n${table(['#', 'When', 'Who', 'What', 'Held afterwards'], rows)}\n\n${notes}`;
}

export function explorerMarkdown(): string {
	const parts = SCENARIOS.map((s) => {
		const head = `### ${s.mode}: ${s.who}\n\n${s.why} Subscribes to \`${s.event.name}\` with \`${JSON.stringify(s.event.arguments)}\`. The subscription lives ${s.lives}.`;
		return [
			head,
			path('Setup', s.shared, s, 1),
			path('As planned', s.planned, s, s.shared.length + 1) + `\n\n${s.plannedEnd}`,
			path(`Break it: ${s.breakLabel}`, s.broken, s, s.shared.length + 1) + `\n\n${s.brokenEnd}`,
		].join('\n\n');
	});
	return parts.join('\n\n');
}

export function modeTableMarkdown(): string {
	return table(MODE_TABLE.headers, MODE_TABLE.rows);
}

export function eventTypeMarkdown(): string {
	const notes = Object.values(EVENT_TYPE_FIELDS).map((f) => `- \`${f.path}\` (${f.type}): ${f.meaning}`);
	return `\`\`\`json\n${compactJson(EVENT_TYPE, 72)}\n\`\`\`\n\n${notes.join('\n')}`;
}
