// Markdown mirror of the post for agents and text-only readers. Component tags
// in the MDX source are replaced by text versions built from the same data.
import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { eventTypeMarkdown, explorerMarkdown, modeTableMarkdown } from '../components/deconstructed/mcp-events/twin';

export const GET: APIRoute = async () => {
	const entry = await getEntry('blog', '2026-12-31-mcp-events-deconstructed');
	if (!entry) return new Response('not found', { status: 404 });
	let body = entry.body ?? '';
	body = body.replace(/^import .*$\n?/gm, '');
	body = body.replace(/<Twin\s*\/>\n?/g, '');
	body = body.replace(/<ModeTable\s*\/>/g, modeTableMarkdown());
	body = body.replace(/<EventTypeCard[^>]*\/>/g, eventTypeMarkdown());
	body = body.replace(/<EventsExplorer[^>]*\/>/g, explorerMarkdown());
	const head = `# ${entry.data.title}\n\n_${entry.data.description}_\n\nPublished ${entry.data.pubDate.toISOString().slice(0, 10)} at https://torresmateo.com/mcp-events-deconstructed. This is the text mirror of an interactive post; the interactive figures are replaced by tables and payloads built from the same data.\n\n`;
	return new Response(head + body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
