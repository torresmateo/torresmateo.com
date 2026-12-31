// Single source of truth for the interactive in "MCP Events, Deconstructed"
// and for its static twin (in-page <details> and the .md mirror).
//
// Grounded in the Events extension (io.modelcontextprotocol/events, SEP-3415),
// Beta specification in modelcontextprotocol/ext-events:
// specification/beta/events/events.mdx and schema/beta/schema.ts.
//
// Envelope fields, method names, headers and error shapes follow the spec.
// The `data` payloads, cursors, ids and hostnames are invented for the three
// scenarios. Per-request `_meta` (protocol version, client info, client
// capabilities) is left out of every body to keep the payloads readable.

export type LaneId = 'upstream' | 'server' | 'receiver' | 'client';
export type ScenarioId = 'poll' | 'push' | 'webhook';

export interface Lane {
	id: LaneId;
	role: string; // protocol role
	name: string; // who plays it in this scenario
}

/** One thing a party is holding on to after a step. */
export interface Held {
	k: string;
	v?: string;
}

export interface Snapshot {
	/** What each party holds for this subscription. Missing or empty = nothing. */
	holds: Partial<Record<LaneId, Held[]>>;
	/** Lanes whose process is running right now. */
	awake: LaneId[];
}

export interface Wire {
	title: string;
	/** Raw HTTP lines (request line, headers, status). */
	http?: string;
	json?: unknown;
	/** JSON keys whose lines get the green marker. */
	hl?: string[];
}

interface StepBase extends Snapshot {
	clock: string;
	title: string;
	/** Prose for the detail pane. Backticks mark inline code. */
	note: string;
	wire?: Wire[];
}

export interface MsgStep extends StepBase {
	kind: 'msg';
	from: LaneId;
	to: LaneId;
	/** request = solid, response = dashed, notify = solid with open head */
	style: 'request' | 'response' | 'notify';
	label: string;
	/** A reply drawn on the same row, back to the sender. */
	reply?: string;
	/** Marks a reply that is a failure. */
	replyBad?: boolean;
}

export interface LocalStep extends StepBase {
	kind: 'local';
	at: LaneId;
	label: string;
	bad?: boolean;
}

export interface TimeStep extends StepBase {
	kind: 'time';
	label: string;
}

export type Step = MsgStep | LocalStep | TimeStep;

export interface Scenario {
	id: ScenarioId;
	mode: string;
	tab: string;
	who: string;
	why: string;
	event: { name: string; arguments: Record<string, string> };
	lives: string; // where the subscription lives
	lanes: Lane[];
	shared: Step[];
	planned: Step[];
	breakLabel: string;
	broken: Step[];
	plannedEnd: string;
	brokenEnd: string;
}

const SUB_ID = 'io.modelcontextprotocol/subscriptionId';
const REPO = 'lanternworks/checkout';

// ---------------------------------------------------------------- poll

const POLL_ARGS = { repo: REPO, label: 'bug' };
const POLL_HTTP = `POST /mcp HTTP/1.1
Host: mcp.quillhub.example
Content-Type: application/json
MCP-Protocol-Version: 2026-07-28
Mcp-Method: events/poll
Mcp-Name: issue.created`;

const pollReq = (id: number, cursor: string | null) => ({
	jsonrpc: '2.0',
	id,
	method: 'events/poll',
	params: { name: 'issue.created', arguments: POLL_ARGS, cursor },
});

const poll: Scenario = {
	id: 'poll',
	mode: 'Poll',
	tab: 'Poll',
	who: 'A triage agent on a cron',
	why: 'A serverless agent wakes every five minutes, asks for new bug reports, labels them, and exits. Neither side is running between polls.',
	event: { name: 'issue.created', arguments: POLL_ARGS },
	lives: 'in the client\'s cursor',
	lanes: [
		{ id: 'upstream', role: 'Upstream', name: 'Quillhub issues' },
		{ id: 'server', role: 'MCP server', name: 'Quillhub, serverless' },
		{ id: 'client', role: 'Client', name: 'Triage agent' },
	],
	shared: [
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Fri 16:50',
			label: 'events/poll  cursor: null',
			reply: 'events: []  cursor: i_20418',
			title: 'The first poll is the subscription',
			note: 'There is no subscribe call in poll mode. The first `events/poll` with a `null` cursor bootstraps the subscription. A `null` cursor means "start from now", so the server returns no events and a cursor to come back with. The event name is mirrored into the `Mcp-Name` header so a load balancer can route without parsing the body.',
			wire: [
				{ title: 'Request', http: POLL_HTTP, json: pollReq(1, null), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: { jsonrpc: '2.0', id: 1, result: { resultType: 'complete', events: [], cursor: 'i_20418', truncated: false, hasMore: false, nextPollMs: 300000 } },
					hl: ['cursor', 'nextPollMs'],
				},
			],
			holds: { client: [{ k: 'cursor', v: 'i_20418' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: 'Fri 16:50',
			label: 'save the cursor, exit',
			title: 'The run ends',
			note: 'The cron run is over. The agent writes the cursor to disk and its process exits. That one string, together with the event name and arguments the agent already knows, is the entire subscription. The spec is explicit that the server "holds no protocol-required state per client", so nothing on the MCP side remembers this agent exists.',
			holds: { client: [{ k: 'cursor', v: 'i_20418' }] },
			awake: ['upstream'],
		},
		{
			kind: 'local',
			at: 'upstream',
			clock: 'Fri 16:53',
			label: 'issue #482 opened, label: bug',
			title: 'Something happens, and nobody is asking',
			note: 'A customer files a bug. No process on either side of the MCP connection is running, and nothing needs to be. The upstream keeps its own history, and the cursor the agent saved points into it.',
			holds: { client: [{ k: 'cursor', v: 'i_20418' }] },
			awake: ['upstream'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Fri 16:55',
			label: 'events/poll  cursor: i_20418',
			reply: '1 event  cursor: i_20431',
			title: 'The next run asks "what happened since?"',
			note: 'Same request, with the saved cursor. Each poll is self-contained: name, arguments, cursor. The server reads the upstream from that position and returns the one issue that matched. In poll mode the cursor sits at the response level, next to `events`, and the event itself carries none.',
			wire: [
				{ title: 'Request', http: POLL_HTTP, json: pollReq(2, 'i_20418'), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: {
						jsonrpc: '2.0',
						id: 2,
						result: {
							resultType: 'complete',
							events: [
								{
									eventId: 'evt_iss_482',
									name: 'issue.created',
									timestamp: '2026-12-11T16:53:20Z',
									data: { repo: REPO, number: 482, title: 'Checkout retries double-charge on timeout', labels: ['bug'] },
								},
							],
							cursor: 'i_20431',
							truncated: false,
							hasMore: false,
							nextPollMs: 300000,
						},
					},
					hl: ['cursor', 'eventId'],
				},
			],
			holds: { client: [{ k: 'cursor', v: 'i_20431' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: 'Fri 16:55',
			label: 'dedupe, wake the model, save, exit',
			title: 'The client decides what an event means',
			note: 'The client checks `eventId` against what it has already seen (delivery is at-least-once, so duplicates are its problem), and then decides whether this event deserves a model turn. The extension does not prescribe that part. Here it does. The agent labels the issue with an ordinary `tools/call`, saves the new cursor, and exits.',
			holds: { client: [{ k: 'cursor', v: 'i_20431' }] },
			awake: ['upstream'],
		},
	],
	planned: [
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Fri 17:00',
			label: 'events/poll  cursor: i_20431',
			reply: 'events: []  cursor: i_20440',
			title: 'Nothing happened, and the cursor still moves',
			note: 'An empty `events` array is the common case. Notice that the cursor advanced anyway. Other issues were filed in the repo that did not match `label: "bug"`, and the server has checked past them. This is what keeps a quiet subscription from drifting out of the upstream\'s retention window.',
			wire: [
				{ title: 'Request', http: POLL_HTTP, json: pollReq(3, 'i_20431'), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: { jsonrpc: '2.0', id: 3, result: { resultType: 'complete', events: [], cursor: 'i_20440', truncated: false, hasMore: false, nextPollMs: 300000 } },
					hl: ['cursor'],
				},
			],
			holds: { client: [{ k: 'cursor', v: 'i_20440' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: 'whenever',
			label: 'to unsubscribe: stop polling',
			title: 'Unsubscribing is not calling again',
			note: 'There is no teardown in poll mode, because there is nothing on the server to tear down. Delete the cron job and the subscription is gone.',
			holds: {},
			awake: ['upstream'],
		},
	],
	breakLabel: 'pause the cron for the weekend',
	broken: [
		{
			kind: 'time',
			clock: 'Fri 18:00',
			label: 'The job is paused until Monday. 41 bugs are filed. Quillhub keeps 48 hours of history.',
			title: 'The cursor goes stale',
			note: 'Someone pauses the cron job on Friday evening and forgets about it. Because polls carry no server state, the spec says "the only risk of polling slowly is a cursor that falls outside the upstream\'s retention window". By Monday morning, `i_20431` points at history that no longer exists.',
			holds: { client: [{ k: 'cursor', v: 'i_20431 (stale)' }] },
			awake: ['upstream'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Mon 09:00',
			label: 'events/poll  cursor: i_20431',
			reply: 'truncated: true  cursor: i_21007',
			replyBad: true,
			title: 'A gap is a result, never an error',
			note: 'The server cannot serve from `i_20431` anymore. It does not fail the request. It resets to a position it can serve from, returns that as a fresh cursor, and sets `truncated: true`, "the single signal that the server started delivery from a position later than the cursor the client supplied". The cause is not on the wire, and the client does not need it.',
			wire: [
				{ title: 'Request', http: POLL_HTTP, json: pollReq(4, 'i_20431'), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: { jsonrpc: '2.0', id: 4, result: { resultType: 'complete', events: [], cursor: 'i_21007', truncated: true, hasMore: false, nextPollMs: 300000 } },
					hl: ['cursor', 'truncated'],
				},
			],
			holds: { client: [{ k: 'cursor', v: 'i_21007' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: 'Mon 09:00',
			label: 're-read with a tool, save the cursor',
			title: 'Recovering means reading the real state',
			note: 'Events were skipped, and no replay will bring them back. The spec\'s advice is to treat `truncated: true` as a possible gap and fetch "authoritative state again with tools if it matters". The agent calls its `list_issues` tool to find the unlabeled bugs from the weekend, saves `i_21007`, and the five-minute rhythm resumes.',
			holds: { client: [{ k: 'cursor', v: 'i_21007' }] },
			awake: ['upstream'],
		},
	],
	plannedEnd: 'Two parties that are almost never running, and one string on disk between them.',
	brokenEnd: 'The weekend\'s events are gone from the stream, and the client knows it.',
};

// ---------------------------------------------------------------- push

const PUSH_ARGS = { repo: REPO, branch: 'fix/retry-backoff' };
const PUSH_HTTP = `POST /mcp HTTP/1.1
Host: mcp.quillhub.example
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: events/stream
Mcp-Name: ci.run.completed`;

const streamReq = (id: number, cursor: string | null) => ({
	jsonrpc: '2.0',
	id,
	method: 'events/stream',
	params: { name: 'ci.run.completed', arguments: PUSH_ARGS, cursor, heartbeatMs: 15000 },
});

const frame = (method: string, params: Record<string, unknown>, sub: number) => ({
	jsonrpc: '2.0',
	method: `notifications/events/${method}`,
	params: { ...params, _meta: { [SUB_ID]: sub } },
});

const ciEvent = (workflow: string, conclusion: string, runId: number, timestamp: string, cursor: string, sub: number) =>
	frame('event', { eventId: `evt_run_${runId}`, name: 'ci.run.completed', timestamp, data: { repo: REPO, branch: 'fix/retry-backoff', workflow, conclusion, runId }, cursor }, sub);

const push: Scenario = {
	id: 'push',
	mode: 'Push',
	tab: 'Push',
	who: 'A coding agent watching its own PR',
	why: 'You are at the terminal. The agent just pushed a branch and wants to know the moment CI finishes. A laptop has no public URL, and the subscription should end when the session does.',
	event: { name: 'ci.run.completed', arguments: PUSH_ARGS },
	lives: 'in an open request',
	lanes: [
		{ id: 'upstream', role: 'Upstream', name: 'Quillhub CI' },
		{ id: 'server', role: 'MCP server', name: 'Quillhub' },
		{ id: 'client', role: 'Client', name: 'Coding agent' },
	],
	shared: [
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: '14:02:10',
			label: 'events/stream  cursor: null',
			reply: 'active  cursor: r_5521',
			title: 'A request that does not finish',
			note: '`events/stream` is an ordinary JSON-RPC request whose response is a stream. Over Streamable HTTP that is a POST answered with `text/event-stream`. The first frame, `notifications/events/active`, confirms the subscription and grants the heartbeat interval. Every frame on the stream carries the request\'s `id` as its `subscriptionId`, which is how a client tells several streams apart.',
			wire: [
				{ title: 'Request', http: PUSH_HTTP, json: streamReq(7, null), hl: ['id', 'cursor', 'heartbeatMs'] },
				{
					title: 'First frame on the stream',
					http: 'HTTP/1.1 200 OK\nContent-Type: text/event-stream',
					json: frame('active', { cursor: 'r_5521', truncated: false, heartbeatMs: 15000 }, 7),
					hl: ['cursor', 'heartbeatMs', SUB_ID],
				},
			],
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5521' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'client',
			style: 'notify',
			clock: '14:02:25',
			label: 'heartbeat  cursor: r_5524',
			title: 'Fifteen quiet seconds',
			note: 'The server must send a heartbeat whenever the granted interval passes with nothing else on the stream, so the client can tell "nothing to send" from "the connection is dead". The heartbeat also carries a cursor. That is why the spec does not use the SSE comment form (`: keepalive`): a comment "cannot carry cursor state".',
			wire: [{ title: 'SSE data frame', json: frame('heartbeat', { cursor: 'r_5524' }, 7), hl: ['cursor'] }],
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5524' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'upstream',
			clock: '14:02:31',
			label: 'lint finished: success',
			title: 'The first workflow finishes',
			note: 'The lint workflow on the agent\'s branch completes. It matches the subscription\'s arguments, so the server has something to say.',
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5524' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'client',
			style: 'notify',
			clock: '14:02:31',
			label: 'event  lint: success  cursor: r_5527',
			title: 'An event, with its own cursor',
			note: 'In push mode each occurrence carries a `cursor`, which is the subscription\'s position after this event. The client keeps the latest one for the day it has to reconnect. A passing lint run does not deserve a model turn, so the client files it and keeps listening.',
			wire: [{ title: 'SSE data frame', json: ciEvent('lint', 'success', 90311, '2026-12-11T14:02:31Z', 'r_5527', 7), hl: ['cursor', 'eventId'] }],
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
	],
	planned: [
		{
			kind: 'local',
			at: 'upstream',
			clock: '14:06:48',
			label: 'test finished: failure',
			title: 'The tests fail',
			note: 'Four minutes later the test workflow finishes, and it is red.',
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'client',
			style: 'notify',
			clock: '14:06:48',
			label: 'event  test: failure  cursor: r_5533',
			title: 'Delivered in the same second',
			note: 'This is the reason to hold a connection open. The agent learns about the failure as it happens, pulls the logs with a tool, and starts on a fix while you are still reading the diff.',
			wire: [{ title: 'SSE data frame', json: ciEvent('test', 'failure', 90312, '2026-12-11T14:06:48Z', 'r_5533', 7), hl: ['cursor', 'eventId'] }],
			holds: { server: [{ k: 'stream 7', v: 'open' }], client: [{ k: 'stream 7', v: 'open' }, { k: 'cursor', v: 'r_5533' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: '14:31:00',
			label: 'session ends: abort the request',
			title: 'Closing the request is the unsubscribe',
			note: 'You close the terminal. Over Streamable HTTP the client cancels by aborting the request stream, and the server "MUST stop delivering events and release the associated resources". There is no unsubscribe message, because the subscription was the request. (Over stdio there is no connection to close, so the client sends `notifications/cancelled` with the request\'s id.)',
			holds: {},
			awake: ['upstream', 'server'],
		},
	],
	breakLabel: 'drop the wifi',
	broken: [
		{
			kind: 'local',
			at: 'client',
			clock: '14:05:02',
			label: 'wifi drops',
			bad: true,
			title: 'The connection dies quietly',
			note: 'Nobody sends a goodbye. The server finds out when its next heartbeat fails to write, and releases the subscription. The client has not noticed anything yet.',
			holds: { client: [{ k: 'stream 7', v: 'open?' }, { k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: '14:05:47',
			label: '45 s of silence: stream is dead',
			title: 'Three missed heartbeats',
			note: 'A client that has received nothing for three times the granted `heartbeatMs` should treat the stream as dead and reconnect with its cursor. Three times 15 seconds is 45. The stream is gone, and the cursor is the only thing left of the subscription.',
			holds: { client: [{ k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'local',
			at: 'upstream',
			clock: '14:06:48',
			label: 'test finished: failure',
			title: 'The event nobody is connected for',
			note: 'The test workflow fails while the laptop is offline. The server has no stream to write it to and no record that anyone wanted it. The run is in the upstream\'s history, though, and the client holds a position before it.',
			holds: { client: [{ k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: '14:07:30',
			label: 'events/stream  cursor: r_5527',
			reply: 'active  truncated: false',
			title: 'A new request, from the old position',
			note: 'The wifi is back. After a random jitter, the client sends a new `events/stream` with the same name and arguments and its last known cursor. It is a new request with a new `id`, so frames now carry `subscriptionId: 8`. `truncated: false` says the server can serve from `r_5527`. Had the laptop been closed for a week, this same frame would say `truncated: true` and carry a fresh cursor.',
			wire: [
				{ title: 'Request', http: PUSH_HTTP, json: streamReq(8, 'r_5527'), hl: ['id', 'cursor'] },
				{
					title: 'First frame on the stream',
					http: 'HTTP/1.1 200 OK\nContent-Type: text/event-stream',
					json: frame('active', { cursor: 'r_5527', truncated: false, heartbeatMs: 15000 }, 8),
					hl: ['truncated', SUB_ID],
				},
			],
			holds: { server: [{ k: 'stream 8', v: 'open' }], client: [{ k: 'stream 8', v: 'open' }, { k: 'cursor', v: 'r_5527' }] },
			awake: ['upstream', 'server', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'client',
			style: 'notify',
			clock: '14:07:30',
			label: 'event  test: failure  cursor: r_5533',
			title: 'The missed event, replayed',
			note: 'The server replays from the cursor, and the failure from 14:06:48 arrives 42 seconds late. The `timestamp` still says when it happened. If the client had already seen `evt_run_90312` before the drop, it would discard this copy by `eventId`.',
			wire: [{ title: 'SSE data frame', json: ciEvent('test', 'failure', 90312, '2026-12-11T14:06:48Z', 'r_5533', 8), hl: ['cursor', 'eventId', 'timestamp'] }],
			holds: { server: [{ k: 'stream 8', v: 'open' }], client: [{ k: 'stream 8', v: 'open' }, { k: 'cursor', v: 'r_5533' }] },
			awake: ['upstream', 'server', 'client'],
		},
	],
	plannedEnd: 'The subscription lasted exactly as long as the request did.',
	brokenEnd: 'The stream died, the cursor survived, and nothing was lost.',
};

// ---------------------------------------------------------------- webhook

const HOOK_ARGS = { severity: 'P1' };
const HOOK_URL = 'https://hooks.lanternworks.example/mcp/oncall';
const SECRET = 'whsec_AxyGNHjpvSeez60X+kZQ/9w6SjI89yQTlkziLK7EpOM=';
const SUB = 'sub_7c1e04b9a2d35f68';
const SUB_SHORT = 'sub_7c1e…';
const SUBSCRIBE_HTTP = `POST /mcp HTTP/1.1
Host: mcp.pagewell.example
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJFUzI1NiIs...
MCP-Protocol-Version: 2026-07-28
Mcp-Method: events/subscribe
Mcp-Name: incident.created`;

const subscribeReq = (id: number, cursor: string | null) => ({
	jsonrpc: '2.0',
	id,
	method: 'events/subscribe',
	params: {
		name: 'incident.created',
		arguments: HOOK_ARGS,
		delivery: { mode: 'webhook', url: HOOK_URL, secret: SECRET },
		cursor,
		ttlMs: 21600000,
	},
});

const delivery = (webhookId: string, ts: number) => `POST /mcp/oncall HTTP/1.1
Host: hooks.lanternworks.example
Content-Type: application/json
webhook-id: ${webhookId}
webhook-timestamp: ${ts}
webhook-signature: v1,<base64 HMAC-SHA256(secret, id.timestamp.body)>
X-MCP-Subscription-Id: ${SUB}`;

const INCIDENT = {
	eventId: 'evt_inc_2291',
	name: 'incident.created',
	timestamp: '2026-12-15T03:12:04Z',
	data: { incidentId: 'INC-2291', title: 'Checkout API error rate above 20%', severity: 'P1', service: 'checkout-api' },
	cursor: 'n_0907',
};
const INCIDENT_MSG = 'msg_3Rk9wQxT5nLb2HcVe8YpA1Zd';

const serverRecord = (v: string): Held[] => [{ k: SUB_SHORT, v }];
const receiverBound: Held[] = [{ k: 'secret', v: `for ${SUB_SHORT}` }];
const clientSub = (cursor: string, by: string): Held[] => [
	{ k: 'cursor', v: cursor },
	{ k: 'refresh by', v: by },
];

const webhook: Scenario = {
	id: 'webhook',
	mode: 'Webhook',
	tab: 'Webhook',
	who: 'An on-call agent at 3 a.m.',
	why: 'A hosted agent wants to be woken for P1 incidents. Nobody is connected, the event is rare, and the subscription has to outlive every connection.',
	event: { name: 'incident.created', arguments: HOOK_ARGS },
	lives: 'in a server record with a TTL',
	lanes: [
		{ id: 'upstream', role: 'Upstream', name: 'Pagewell' },
		{ id: 'server', role: 'MCP server', name: 'Pagewell' },
		{ id: 'receiver', role: 'Receiver', name: 'Agent platform' },
		{ id: 'client', role: 'Client', name: 'On-call agent' },
	],
	shared: [
		{
			kind: 'local',
			at: 'client',
			clock: 'Mon 22:00',
			label: 'make a secret, hand it to the receiver',
			title: 'The client brings the secret',
			note: 'Before subscribing, the client generates the HMAC signing secret and registers it with the endpoint that will receive deliveries. The spec requires the client to supply it, and "the server never generates one". That puts the secret with the party that verifies, so the very first delivery can be checked.',
			holds: { receiver: [{ k: 'secret', v: 'no id yet' }] },
			awake: ['upstream', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Mon 22:00',
			label: 'events/subscribe  ttlMs: 6 h',
			title: 'The only mode with a subscribe call',
			note: 'The client asks for `incident.created` with `severity: "P1"`, delivered to an `https` URL, signed with its secret, for a suggested six hours. This call needs an authenticated principal. The subscription\'s identity is `(principal, delivery.url, name, arguments)`, and without a principal anyone who guessed the rest could cancel it. The response does not come back yet.',
			wire: [{ title: 'Request', http: SUBSCRIBE_HTTP, json: subscribeReq(2, null), hl: ['url', 'secret', 'ttlMs'] }],
			holds: { receiver: [{ k: 'secret', v: 'no id yet' }] },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'receiver',
			style: 'request',
			clock: 'Mon 22:00',
			label: 'POST  type: verification',
			reply: '200  challenge echoed',
			title: 'Does this endpoint want my POSTs?',
			note: 'A secret stops forged deliveries. It does not stop an attacker from pointing a subscription at someone else\'s URL and flooding it. So the server "MUST NOT begin delivering to a callback URL until the endpoint\'s intent to receive deliveries is confirmed". Here it sends a signed challenge while the subscribe call is still pending. The receiver has not been told this subscription id yet, so it tries its secrets that have no id, finds the one that verifies, and echoes the nonce.',
			wire: [
				{ title: 'Request', http: delivery('msg_verification_8Qm2vTz1Lk', 1797285601), json: { type: 'verification', challenge: 'c7Hq2mXv9RbT4nWz' }, hl: ['type', 'challenge'] },
				{ title: 'Response', http: 'HTTP/1.1 200 OK\nContent-Type: application/json', json: { challenge: 'c7Hq2mXv9RbT4nWz' }, hl: ['challenge'] },
			],
			holds: { receiver: receiverBound },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'client',
			style: 'response',
			clock: 'Mon 22:00',
			label: 'id, refreshBefore: 04:00, cursor',
			title: 'A grant with an expiry date',
			note: 'Now the subscribe call returns. `id` is derived by the server from the subscription key. It is a routing handle for the receiver and is never accepted as input. `refreshBefore` is the authoritative grant. The client must call `events/subscribe` again with the same key before then, or the server forgets the subscription. The agent saves the cursor and the deadline, and goes to sleep.',
			wire: [
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: { jsonrpc: '2.0', id: 2, result: { resultType: 'complete', id: SUB, refreshBefore: '2026-12-15T04:00:00Z', cursor: 'n_0907', truncated: false } },
					hl: ['refreshBefore', 'cursor'],
				},
			],
			holds: { server: serverRecord('until 04:00'), receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server', 'receiver'],
		},
		{
			kind: 'local',
			at: 'upstream',
			clock: 'Tue 03:12',
			label: 'P1 incident INC-2291',
			title: 'The thing the subscription exists for',
			note: 'Five hours later the checkout API starts failing. The agent is not running and holds no connection to anything. The record on the server is the only reason anyone is about to find out.',
			holds: { server: serverRecord('until 04:00'), receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server', 'receiver'],
		},
	],
	planned: [
		{
			kind: 'msg',
			from: 'server',
			to: 'receiver',
			style: 'request',
			clock: 'Tue 03:12',
			label: 'POST  incident.created',
			reply: '200 OK',
			title: 'A signed delivery',
			note: 'The delivery follows the Standard Webhooks signature scheme, plus one MCP header, `X-MCP-Subscription-Id`, so the receiver can pick the secret before parsing the body. The receiver verifies the HMAC over the raw bytes, rejects timestamps more than five minutes old, deduplicates on `webhook-id`, and should not answer `2xx` until the event is durably stored. One subtlety is that `cursor` in the body is a safe-to-persist watermark and "not the event\'s own position", which is why it still reads `n_0907`.',
			wire: [
				{ title: 'Request', http: delivery(INCIDENT_MSG, 1797304324), json: INCIDENT, hl: ['eventId', 'cursor'] },
				{ title: 'Response', http: 'HTTP/1.1 200 OK' },
			],
			holds: { server: serverRecord('until 04:00'), receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server', 'receiver'],
		},
		{
			kind: 'msg',
			from: 'receiver',
			to: 'client',
			style: 'notify',
			clock: 'Tue 03:12',
			label: 'wake the agent (not MCP)',
			title: 'The last hop is yours',
			note: 'How the receiver gets the event to the agent is implementation-defined. The one requirement is that it passes along `eventId` and `cursor`, because recovery depends on the client persisting them.',
			holds: { server: serverRecord('until 04:00'), receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'local',
			at: 'client',
			clock: 'Tue 03:12',
			label: 'triage, within its own permissions',
			title: 'An event is information',
			note: 'The spec is blunt here: "Receipt of an event does NOT constitute authorization to act." The payload is untrusted data, to be handled "with the same caution as tool results". Anything the agent does next (reading the incident, paging a human, rolling back a deploy) is a normal tool call that goes through normal authorization.',
			holds: { server: serverRecord('until 04:00'), receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Tue 03:55',
			label: 'events/subscribe  (refresh)',
			reply: 'refreshBefore: 10:00  active: true',
			title: 'Subscribing again is how you stay subscribed',
			note: 'There is no separate refresh method. `events/subscribe` is an idempotent upsert, so the same key and the last persisted cursor extend the grant. The response also moves the cursor forward during quiet stretches and reports delivery health in `deliveryStatus`. To leave, call `events/unsubscribe`, or just stop refreshing and let the record expire.',
			wire: [
				{ title: 'Request', http: SUBSCRIBE_HTTP, json: subscribeReq(3, 'n_0907'), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: {
						jsonrpc: '2.0',
						id: 3,
						result: {
							resultType: 'complete',
							id: SUB,
							refreshBefore: '2026-12-15T10:00:00Z',
							cursor: 'n_0911',
							truncated: false,
							deliveryStatus: { active: true, lastDeliveryAt: '2026-12-15T03:12:04Z', lastError: null },
						},
					},
					hl: ['refreshBefore', 'cursor', 'active'],
				},
			],
			holds: { server: serverRecord('until 10:00'), receiver: receiverBound, client: clientSub('n_0911', '10:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
	],
	breakLabel: 'take the receiver down',
	broken: [
		{
			kind: 'msg',
			from: 'server',
			to: 'receiver',
			style: 'request',
			clock: 'Tue 03:12',
			label: 'POST  incident.created',
			reply: '503',
			replyBad: true,
			title: 'The receiver is down',
			note: 'A bad deploy took the agent platform\'s endpoint offline an hour ago. The delivery is signed correctly and goes nowhere.',
			wire: [
				{ title: 'Request', http: delivery(INCIDENT_MSG, 1797304324), json: INCIDENT, hl: ['eventId', 'cursor'] },
				{ title: 'Response', http: 'HTTP/1.1 503 Service Unavailable' },
			],
			holds: { server: [{ k: SUB_SHORT, v: 'until 04:00' }, { k: 'pending', v: '1 event' }], receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'receiver',
			style: 'request',
			clock: 'Tue 03:12',
			label: 'retry  same webhook-id',
			reply: '503',
			replyBad: true,
			title: 'Same message, new signature',
			note: 'The server retries on any non-`2xx`, with exponential backoff. Compare the headers with the previous attempt: "Each retry attempt keeps the `webhook-id` and regenerates the timestamp and signature", so a receiver can deduplicate on the id while its freshness window still passes. Retries are bounded. The spec suggests 3 to 5 attempts over 10 to 15 minutes.',
			wire: [
				{ title: 'Request', http: delivery(INCIDENT_MSG, 1797304354), json: INCIDENT },
				{ title: 'Response', http: 'HTTP/1.1 503 Service Unavailable' },
			],
			holds: { server: [{ k: SUB_SHORT, v: 'until 04:00' }, { k: 'pending', v: '1 event' }], receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server'],
		},
		{
			kind: 'local',
			at: 'server',
			clock: 'Tue 03:20',
			label: 'suspend delivery, keep the event',
			bad: true,
			title: 'The server stops trying, for now',
			note: 'After repeated failures, at a threshold of its own choosing, a server may suspend delivery. Time spent suspended pauses the retry window, so the incident stays pending. (A server that keeps retrying instead will eventually give up on the event.) Only the server knows about any of this. The agent is asleep, and from where it sits a quiet night and a broken receiver look identical.',
			holds: { server: [{ k: SUB_SHORT, v: 'suspended' }, { k: 'pending', v: '1 event' }], receiver: receiverBound, client: clientSub('n_0907', '04:00') },
			awake: ['upstream', 'server'],
		},
		{
			kind: 'msg',
			from: 'client',
			to: 'server',
			style: 'request',
			clock: 'Tue 03:55',
			label: 'events/subscribe  (refresh)',
			reply: 'active: false  lastError: http_5xx',
			replyBad: true,
			title: 'The refresh is the health check',
			note: 'The agent\'s refresh timer fires, as it does every few hours regardless. The response carries a `deliveryStatus` that says deliveries have been failing since 03:12. `active: false` means the server had suspended retries, "and the refresh that returned this status has just reactivated it". `lastError` is a category and never the endpoint\'s raw response, so it cannot be used to probe URLs.',
			wire: [
				{ title: 'Request', http: SUBSCRIBE_HTTP, json: subscribeReq(3, 'n_0907'), hl: ['cursor'] },
				{
					title: 'Result',
					http: 'HTTP/1.1 200 OK\nContent-Type: application/json',
					json: {
						jsonrpc: '2.0',
						id: 3,
						result: {
							resultType: 'complete',
							id: SUB,
							refreshBefore: '2026-12-15T10:00:00Z',
							cursor: 'n_0907',
							truncated: false,
							deliveryStatus: { active: false, lastDeliveryAt: null, lastError: 'http_5xx', failedSince: '2026-12-15T03:12:04Z' },
						},
					},
					hl: ['active', 'lastError', 'failedSince', 'cursor'],
				},
			],
			holds: { server: [{ k: SUB_SHORT, v: 'until 10:00' }, { k: 'pending', v: '1 event' }], receiver: receiverBound, client: clientSub('n_0907', '10:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'server',
			to: 'receiver',
			style: 'request',
			clock: 'Tue 03:55',
			label: 'retry  same webhook-id',
			reply: '200 OK',
			title: 'Delivery resumes',
			note: 'The platform team fixed the receiver, and the refresh told the server to try again. The pending incident goes out under the same `webhook-id` it had 43 minutes ago, with a fresh timestamp and signature.',
			wire: [
				{ title: 'Request', http: delivery(INCIDENT_MSG, 1797306902), json: INCIDENT },
				{ title: 'Response', http: 'HTTP/1.1 200 OK' },
			],
			holds: { server: serverRecord('until 10:00'), receiver: receiverBound, client: clientSub('n_0907', '10:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
		{
			kind: 'msg',
			from: 'receiver',
			to: 'client',
			style: 'notify',
			clock: 'Tue 03:55',
			label: 'wake the agent, 43 min late',
			title: 'Late, and labeled as late',
			note: 'The agent gets a P1 whose `timestamp` says 03:12. The protocol recovered the event. It could not recover the 43 minutes, and that is the cost of the mode where the client is allowed to be asleep. Its only view of delivery health is the refresh it chose to schedule.',
			holds: { server: serverRecord('until 10:00'), receiver: receiverBound, client: clientSub('n_0907', '10:00') },
			awake: ['upstream', 'server', 'receiver', 'client'],
		},
	],
	plannedEnd: 'The agent slept through everything except the one thing it asked about.',
	brokenEnd: 'The event survived the outage. The first 43 minutes of the incident did not get an agent.',
};

export const SCENARIOS: Scenario[] = [poll, push, webhook];

export function stepsOf(s: Scenario, broken: boolean): Step[] {
	return [...s.shared, ...(broken ? s.broken : s.planned)];
}

/** Summary table used in the post and in the text mirror. */
export const MODE_TABLE = {
	headers: ['Mode', 'The subscription lives', 'The server must hold', 'The client must have', 'To unsubscribe'],
	rows: [
		['Poll', 'in the client\'s cursor', 'nothing', 'nothing', 'stop polling'],
		['Push', 'in an open request', 'a connection', 'a running process', 'close the request'],
		['Webhook', 'in a server record with a TTL', 'the record and a retry queue', 'a public HTTPS endpoint and an authenticated principal', 'stop refreshing, or `events/unsubscribe`'],
	],
};

// --- the event type shown before the explorer ------------------------------

/** Order used by the spec's own example. */
export const DELIVERY_ORDER: ScenarioId[] = ['webhook', 'push', 'poll'];

export const MODE_METHOD: Record<ScenarioId, string> = {
	poll: 'events/poll',
	push: 'events/stream',
	webhook: 'events/subscribe',
};

type SchemaProp = { type: string; enum?: string[]; default?: unknown; description?: string };

/**
 * One entry of an `events/list` result. Name, description, delivery and
 * inputSchema are the spec's own example. The spec elides payloadSchema, so
 * the one here is written to match the incident in the webhook scenario.
 */
export const EVENT_TYPE = {
	name: 'incident.created',
	description: 'Fires when a new PagerDuty incident is created',
	delivery: DELIVERY_ORDER,
	inputSchema: {
		type: 'object',
		properties: {
			severity: { type: 'string', enum: ['P1', 'P2', 'P3', 'P4'] },
			service: { type: 'string' },
			deduplicate_window_seconds: { type: 'integer', default: 0, description: 'Suppress duplicate alerts within this window' },
		} as Record<string, SchemaProp>,
	},
	payloadSchema: {
		type: 'object',
		properties: {
			incidentId: { type: 'string' },
			title: { type: 'string' },
			severity: { type: 'string' },
			service: { type: 'string' },
		} as Record<string, SchemaProp>,
	},
};

export type EventTypeSection = 'identity' | 'delivery' | 'input' | 'payload';

export const EVENT_TYPE_FIELDS: Record<EventTypeSection, { path: string; type: string; meaning: string }> = {
	identity: {
		path: 'name, description',
		type: 'strings',
		meaning: 'A client subscribes by `name`, and every delivered event carries it. An optional `title` holds a display name. This type has none, so a client shows the `name`.',
	},
	delivery: {
		path: 'delivery',
		type: 'array, at least one mode',
		meaning: 'The modes this event type supports. Any non-empty subset of `poll`, `push` and `webhook` is valid, and no mode is mandatory. A client that can\'t use any of the listed modes can\'t subscribe.',
	},
	input: {
		path: 'inputSchema',
		type: 'JSON Schema, type object',
		meaning: 'What a subscription may pass as `arguments`, the same pairing a tool has. Arguments can narrow the stream, as `severity` does, or configure the server, as `deduplicate_window_seconds` does.',
	},
	payload: {
		path: 'payloadSchema',
		type: 'JSON Schema',
		meaning: 'The shape of `data` in every delivered event. The spec\'s example leaves this one out, so these four fields are mine. They match the incident in the webhook scenario below.',
	},
};
