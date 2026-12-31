// JSON helpers shared by the figures in this post.
import type { ReactNode } from 'react';

const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)|(true|false|null)|([{}\[\],])/g;

/** Syntax-colors one line of JSON. */
export function colorLine(line: string): ReactNode[] {
	const out: ReactNode[] = [];
	let last = 0;
	let i = 0;
	for (const m of line.matchAll(TOKEN)) {
		const at = m.index ?? 0;
		if (at > last) out.push(line.slice(last, at));
		if (m[1] !== undefined && m[2] !== undefined) {
			out.push(<span key={i++} className="tk-key">{m[1]}</span>, m[2]);
		} else if (m[1] !== undefined) out.push(<span key={i++} className="tk-str">{m[1]}</span>);
		else if (m[3] !== undefined) out.push(<span key={i++} className="tk-num">{m[3]}</span>);
		else if (m[4] !== undefined) out.push(<span key={i++} className="tk-lit">{m[4]}</span>);
		else out.push(<span key={i++} className="tk-punc">{m[5]}</span>);
		last = at + m[0].length;
	}
	if (last < line.length) out.push(line.slice(last));
	return out;
}

function inline(v: unknown): string {
	if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
	if (v && typeof v === 'object') {
		const entries = Object.entries(v);
		return entries.length ? `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
	}
	return JSON.stringify(v);
}

/**
 * Pretty-prints JSON the way the spec's examples are written: a nested value
 * stays on one line when the whole line fits in `width` columns.
 */
export function compactJson(value: unknown, width = 56): string {
	const fmt = (v: unknown, depth: number, lead: number): string => {
		if (v === null || typeof v !== 'object') return JSON.stringify(v);
		const flat = inline(v);
		if (depth > 0 && depth * 2 + lead + flat.length <= width) return flat;
		const pad = '  '.repeat(depth + 1);
		const end = '  '.repeat(depth);
		if (Array.isArray(v)) return `[\n${v.map((x) => pad + fmt(x, depth + 1, 0)).join(',\n')}\n${end}]`;
		const rows = Object.entries(v).map(([k, x]) => {
			const key = `${JSON.stringify(k)}: `;
			return pad + key + fmt(x, depth + 1, key.length + 1);
		});
		return `{\n${rows.join(',\n')}\n${end}}`;
	};
	return fmt(value, 0, 0);
}
