// Minimal JSON tokenizer for syntax coloring. Input is pretty-printed JSON
// from JSON.stringify, so a line-oriented regex pass is enough.
import type { ReactNode } from 'react';

const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}\[\],:])/g;

export function colorJsonLine(line: string, key: number | string): ReactNode {
	const out: ReactNode[] = [];
	let last = 0;
	let i = 0;
	for (const m of line.matchAll(TOKEN)) {
		const idx = m.index ?? 0;
		if (idx > last) out.push(line.slice(last, idx));
		if (m[1] !== undefined) {
			if (m[2] !== undefined) {
				out.push(<span key={i++} className="tok-key">{m[1]}</span>);
				out.push(<span key={i++} className="tok-punc">{m[2]}</span>);
			} else {
				out.push(<span key={i++} className="tok-str">{m[1]}</span>);
			}
		} else if (m[3] !== undefined) out.push(<span key={i++} className="tok-num">{m[3]}</span>);
		else if (m[4] !== undefined) out.push(<span key={i++} className="tok-lit">{m[4]}</span>);
		else if (m[5] !== undefined) out.push(<span key={i++} className="tok-punc">{m[5]}</span>);
		last = idx + m[0].length;
	}
	if (last < line.length) out.push(line.slice(last));
	return <span key={key}>{out}</span>;
}

/** Pretty JSON with syntax colors. `highlightKeys` lines get the green marker. */
export function ColorJson({ value, highlightKeys = [] }: { value: unknown; highlightKeys?: string[] }) {
	const lines = JSON.stringify(value, null, 2).split('\n');
	return (
		<pre>
			{lines.map((line, i) => {
				const m = line.match(/^\s*"([^"]+)":/);
				const hit = m && highlightKeys.includes(m[1]);
				return (
					<span key={i} className={`json-line${hit ? ' a2a-hl' : ''}`}>
						{colorJsonLine(line, i)}
					</span>
				);
			})}
		</pre>
	);
}
