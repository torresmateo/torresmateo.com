// Markdown mirror of the post for agents and text-only readers. Component tags
// in the MDX source are replaced by their static twins rendered as markdown.
import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { twin, twinToMarkdown, type TwinKind } from '../components/a2a-tasks/twins';

const TAG_TO_TWIN: Record<string, TwinKind> = {
	TwoEnvelopes: 'envelopes',
	AgentCardExplorer: 'card',
	FirstFork: 'fork',
	TaskGraph: 'graph',
	ContextTree: 'tree',
	ArtifactAssembler: 'artifacts',
	Scorecard: 'scorecard',
	Comparison: 'comparison',
};

export const GET: APIRoute = async () => {
	const entry = await getEntry('blog', '2026-08-31-a2a-is-the-task');
	if (!entry) return new Response('not found', { status: 404 });
	let body = entry.body ?? '';
	// Drop import lines.
	body = body.replace(/^import .*$\n?/gm, '');
	// Twin tags: scenario twins duplicate what each TaskGraph produces, so strip
	// those; render every other twin as markdown in place.
	body = body.replace(/<Twin\s+([^>]*)\/>\n?/g, (_m, attrs: string) => {
		const kind = attrs.match(/kind="([^"]+)"/)?.[1] as TwinKind | undefined;
		if (!kind || kind === 'scenario') return '';
		return twinToMarkdown(twin(kind)) + '\n';
	});
	// Replace each island with its twin as markdown. A TaskGraph with modes gets the modes twin.
	body = body.replace(/<(\w+)([^>]*)\/>/g, (m, tag: string, attrs: string) => {
		const kind = TAG_TO_TWIN[tag];
		if (!kind) return m;
		if (tag === 'TaskGraph') {
			const sc = attrs.match(/scenario="([^"]+)"/)?.[1] ?? 's1';
			return twinToMarkdown(twin('scenario', sc));
		}
		return twinToMarkdown(twin(kind));
	});
	const head = `# ${entry.data.title}\n\n_${entry.data.description}_\n\nPublished ${entry.data.pubDate.toISOString().slice(0, 10)} at https://torresmateo.com/a2a-is-the-task. This is the text mirror of an interactive post; each interactive figure is replaced by a text version of the same data. Machine-readable state machine: https://torresmateo.com/a2a-is-the-task/state-machine.json\n\n`;
	return new Response(head + body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
