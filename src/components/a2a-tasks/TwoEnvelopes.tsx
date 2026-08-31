import { useState } from 'react';
import { A2A_ENVELOPE, MCP_ENVELOPE } from './data';
import { ColorJson } from './json';
import './a2a.css';

type Side = 'mcp' | 'a2a';

export default function TwoEnvelopes() {
	const [side, setSide] = useState<Side>('a2a');
	const env = side === 'mcp' ? MCP_ENVELOPE : A2A_ENVELOPE;

	return (
		<figure className="a2a">
			<div className="a2a-btnrow" role="group" aria-label="Protocol">
				<span className="label">Same prompt as</span>
				<button className="a2a-btn" aria-pressed={side === 'mcp'} onClick={() => setSide('mcp')}>
					MCP tools/call with Tasks
				</button>
				<button className="a2a-btn" aria-pressed={side === 'a2a'} onClick={() => setSide('a2a')}>
					A2A SendMessage
				</button>
			</div>
			<div className="a2a-cols">
				<div>
					<h4>Request</h4>
					<ColorJson value={env.request} />
				</div>
				<div>
					<h4>Response</h4>
					<ColorJson value={env.response} highlightKeys={env.only} />
				</div>
			</div>
			<figcaption className="a2a-caption">
				Highlighted fields exist only on this side.{' '}
				{side === 'mcp'
					? 'The MCP task is a handle for one request: a TTL, a poll interval, and eventually the result that request would have returned.'
					: 'The A2A task is a container: a context it belongs to, a history of messages so far, and a list of artifacts that will fill in.'}
			</figcaption>
		</figure>
	);
}
