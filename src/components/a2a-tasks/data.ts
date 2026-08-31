// Single source of truth for every interactive component in "A2A Is the Task"
// and for their static twins (the agent-readable HTML rendered at build time).
//
// Grounded in the A2A specification v1.0 (proto-normative). Verified against
// spec/a2a.proto and the JSON-RPC binding (spec section 9): PascalCase method
// names (SendMessage, GetTask), ProtoJSON enum names (TASK_STATE_WORKING,
// ROLE_USER), camelCase field names.

export type StateId =
	| 'submitted'
	| 'working'
	| 'input-required'
	| 'auth-required'
	| 'completed'
	| 'failed'
	| 'canceled'
	| 'rejected';

export type Group = 'in-flight' | 'interrupted' | 'terminal';
export type Actor = 'client' | 'agent';
export type Mode = 'poll' | 'stream' | 'push';

export interface StateDef {
	id: StateId;
	enum: string; // proto enum name
	group: Group;
	label: string;
	blurb: string;
	x: number; // SVG center
	y: number;
}

export const STATES: StateDef[] = [
	{ id: 'submitted', enum: 'TASK_STATE_SUBMITTED', group: 'in-flight', label: 'submitted', blurb: 'Acknowledged by the agent. Nothing has happened yet.', x: 150, y: 76 },
	{ id: 'working', enum: 'TASK_STATE_WORKING', group: 'in-flight', label: 'working', blurb: 'The agent is actively processing the task.', x: 400, y: 76 },
	{ id: 'input-required', enum: 'TASK_STATE_INPUT_REQUIRED', group: 'interrupted', label: 'input-required', blurb: 'The agent is waiting for the client to send more information. Resumable.', x: 250, y: 208 },
	{ id: 'auth-required', enum: 'TASK_STATE_AUTH_REQUIRED', group: 'interrupted', label: 'auth-required', blurb: 'The agent needs the client to complete an authorization step before it can continue. Resumable.', x: 500, y: 208 },
	{ id: 'completed', enum: 'TASK_STATE_COMPLETED', group: 'terminal', label: 'completed', blurb: 'Finished successfully. Artifacts are final. Closed forever.', x: 400, y: 348 },
	{ id: 'failed', enum: 'TASK_STATE_FAILED', group: 'terminal', label: 'failed', blurb: 'The agent tried and could not finish. Closed forever.', x: 560, y: 348 },
	{ id: 'canceled', enum: 'TASK_STATE_CANCELED', group: 'terminal', label: 'canceled', blurb: 'Stopped at the client’s request before finishing. Closed forever.', x: 240, y: 348 },
	{ id: 'rejected', enum: 'TASK_STATE_REJECTED', group: 'terminal', label: 'rejected', blurb: 'The agent declined to do the work at all. Closed forever.', x: 80, y: 348 },
];

export const STATE_BY_ID: Record<StateId, StateDef> = Object.fromEntries(
	STATES.map((s) => [s.id, s]),
) as Record<StateId, StateDef>;

export interface TransitionDef {
	from: StateId;
	to: StateId;
	actor: Actor;
	event: string; // short label on the edge
	note: string; // one sentence for the twin
}

// Every legal transition in the machine. Anything not listed is illegal.
export const TRANSITIONS: TransitionDef[] = [
	{ from: 'submitted', to: 'working', actor: 'agent', event: 'starts work', note: 'The agent picks the task up.' },
	{ from: 'submitted', to: 'rejected', actor: 'agent', event: 'declines', note: 'The agent refuses before doing anything. status.message explains why.' },
	{ from: 'submitted', to: 'canceled', actor: 'client', event: 'CancelTask', note: 'The client withdraws the task before the agent starts.' },
	{ from: 'working', to: 'completed', actor: 'agent', event: 'finishes', note: 'Final artifacts are attached.' },
	{ from: 'working', to: 'failed', actor: 'agent', event: 'hits an error', note: 'status.message carries the failure.' },
	{ from: 'working', to: 'canceled', actor: 'client', event: 'CancelTask', note: 'Cooperative. The agent may refuse with TaskNotCancelableError.' },
	{ from: 'working', to: 'input-required', actor: 'agent', event: 'asks a question', note: 'The question travels in status.message.' },
	{ from: 'working', to: 'auth-required', actor: 'agent', event: 'needs permission', note: 'status.message says which credential or consent is missing.' },
	{ from: 'working', to: 'rejected', actor: 'agent', event: 'declines', note: 'The agent can still decline after starting, e.g. once it sees what the data is.' },
	{ from: 'input-required', to: 'working', actor: 'client', event: 'SendMessage (same taskId)', note: 'The answer is a normal Message carrying the task’s id. The task resumes.' },
	{ from: 'input-required', to: 'canceled', actor: 'client', event: 'CancelTask', note: 'The client gives up instead of answering.' },
	{ from: 'auth-required', to: 'working', actor: 'client', event: 'SendMessage after auth', note: 'The client completes the auth flow out of band, then sends a Message with the task’s id.' },
	{ from: 'auth-required', to: 'canceled', actor: 'client', event: 'CancelTask', note: 'The client declines to authorize.' },
	{ from: 'auth-required', to: 'failed', actor: 'agent', event: 'gives up', note: 'The agent times out waiting for authorization.' },
];

export function findTransition(from: StateId, to: StateId): TransitionDef | undefined {
	return TRANSITIONS.find((t) => t.from === from && t.to === to);
}

export function whyIllegal(from: StateId, to: StateId): string {
	const f = STATE_BY_ID[from];
	if (f.group === 'terminal') return `${f.label} is terminal. Once a task reaches a terminal state it cannot restart. A refinement is a new task in the same context.`;
	if (to === 'submitted') return 'Nothing moves a task back to submitted. That state exists only at creation.';
	const t = STATE_BY_ID[to];
	if (f.group === 'interrupted' && t.group === 'interrupted') return `An interrupted task resumes to working first. The agent decides what it needs next from there.`;
	if (from === 'submitted' && (to === 'completed' || to === 'failed')) return 'A task that never started cannot finish or fail. It goes through working, or it gets rejected.';
	if (from === 'submitted' && t.group === 'interrupted') return 'The agent asks for input or auth only once it is working on the task.';
	if (from === 'input-required' && to === 'rejected') return 'The agent is waiting on the client here; a decline would come after the client answers and the task is working again.';
	return `No transition from ${f.label} to ${t.label} is defined.`;
}

// --- Scenarios --------------------------------------------------------------

export interface ArtifactChunk {
	artifactId: string;
	name: string;
	append: boolean;
	lastChunk: boolean;
	text: string;
}

export interface Step {
	to: StateId;
	actor: Actor;
	event: string; // human label for the log
	statusMessage?: string; // TaskStatus.message text (from the agent) or the client's message text
	artifact?: ArtifactChunk; // artifact update emitted alongside this step
	annotations: Record<Mode, string>; // how the observer sees this step in each mode
	mcp?: string; // what MCP Tasks would do at this step, if noteworthy
}

export interface Scenario {
	id: string; // 's1' ...
	number: number;
	title: string;
	prompt: string;
	introduces: string;
	summary: string;
	steps: Step[];
	mcpVerdict: 'yes' | 'partly' | 'no';
	mcpFootnote: string;
	variant?: { title: string; steps: Step[] };
}

const seenOn = (n: number) => `Seen on GetTask #${n}`;

export const SCENARIOS: Scenario[] = [
	{
		id: 's1',
		number: 1,
		title: 'Happy path',
		prompt: 'Chart last quarter’s churn by month.',
		introduces: 'submitted, working, completed. Artifacts arriving in chunks.',
		summary: 'The analyst accepts, works, streams a table and then a chart, and completes.',
		mcpVerdict: 'partly',
		mcpFootnote: 'Works as an MCP task. But the table and the chart arrive together, once, at completed. MCP Tasks has no partial results.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline by SendMessage', stream: 'First event on the stream: the Task object', push: 'Returned inline by SendMessage' } },
			{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Pulling churn events from the warehouse.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST with TaskStatusUpdateEvent' } },
			{ to: 'working', actor: 'agent', event: 'emits artifact chunk', artifact: { artifactId: 'art-9f1', name: 'churn-q2', append: false, lastChunk: false, text: 'month,churn\n2026-04,3.1%\n2026-05,2.8%\n2026-06,2.4%' }, annotations: { poll: 'Not observable. Polling sees artifacts only in the Task snapshot.', stream: 'TaskArtifactUpdateEvent (append=false, lastChunk=false)', push: 'Webhook POST with TaskArtifactUpdateEvent' }, mcp: 'No equivalent. An MCP task has one result at the end.' },
			{ to: 'working', actor: 'agent', event: 'emits artifact chunk', artifact: { artifactId: 'art-9f1', name: 'churn-q2', append: true, lastChunk: true, text: '\n\n[chart: churn-q2.svg]' }, annotations: { poll: 'Not observable until the next GetTask', stream: 'TaskArtifactUpdateEvent (append=true, lastChunk=true)', push: 'Webhook POST with TaskArtifactUpdateEvent' } },
			{ to: 'completed', actor: 'agent', event: 'finishes', statusMessage: 'Churn fell every month of the quarter.', annotations: { poll: seenOn(2) + ', with artifacts attached', stream: 'TaskStatusUpdateEvent (final). Stream closes.', push: 'Webhook POST with TaskStatusUpdateEvent (final)' } },
		],
	},
	{
		id: 's2',
		number: 2,
		title: 'The agent asks back',
		prompt: 'Compare churn across regions.',
		introduces: 'input-required, and resuming a task with a Message.',
		summary: 'The analyst needs to know which regions and what granularity. It pauses, the client answers with the same taskId, work resumes.',
		mcpVerdict: 'partly',
		mcpFootnote: 'MCP Tasks has input_required too. The difference is the reply: a structured inputResponses payload via tasks/update, keyed to an elicitation the server defined. In A2A the reply is a plain Message with parts, so the client can answer in prose, attach a file, or say something the agent did not anticipate.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline by SendMessage', stream: 'First event on the stream', push: 'Returned inline by SendMessage' } },
			{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Checking which region dimensions exist.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST' } },
			{ to: 'input-required', actor: 'agent', event: 'asks a question', statusMessage: 'I have sales regions (5) and billing countries (31). Which grouping, and monthly or weekly?', annotations: { poll: seenOn(2), stream: 'TaskStatusUpdateEvent. The stream ends here; the task is waiting.', push: 'Webhook POST. Nothing more arrives until the client acts.' }, mcp: 'status input_required, with an inputRequests map holding an elicitation form.' },
			{ to: 'working', actor: 'client', event: 'SendMessage (same taskId)', statusMessage: 'Sales regions, monthly.', annotations: { poll: 'The client’s own request. The response is the updated Task.', stream: 'SendStreamingMessage opens a new stream for the same task', push: 'SendMessage; the webhook keeps receiving updates' }, mcp: 'tasks/update with inputResponses keyed to the elicitation.' },
			{ to: 'completed', actor: 'agent', event: 'finishes', statusMessage: 'EMEA churns twice as fast as the rest. Chart attached.', artifact: { artifactId: 'art-a20', name: 'churn-by-region', append: false, lastChunk: true, text: 'region,churn\nEMEA,4.9%\nNA,2.3%\nLATAM,2.6%\nAPAC,2.1%\nANZ,1.9%' }, annotations: { poll: seenOn(3), stream: 'TaskArtifactUpdateEvent then TaskStatusUpdateEvent (final)', push: 'Two webhook POSTs' } },
		],
	},
	{
		id: 's3',
		number: 3,
		title: 'The agent needs your permission',
		prompt: 'Add billing revenue to that chart.',
		introduces: 'auth-required as a task state.',
		summary: 'Revenue lives in the billing system, and the analyst cannot read it on your behalf without your consent. It pauses in auth-required. You authorize, and it resumes.',
		mcpVerdict: 'partly',
		mcpFootnote: 'URL-mode elicitation covers the mechanism: the task pauses in input_required, the elicitation carries a consent URL, and the flow completes out of band, with credentials the client never sees. What MCP lacks is the named state; a wait for consent looks like any other wait for input unless the client inspects the request.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline', stream: 'First event on the stream', push: 'Returned inline' } },
			{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Joining churn with billing revenue.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST' } },
			{ to: 'auth-required', actor: 'agent', event: 'needs permission', statusMessage: 'I need read access to the billing system on your behalf. Authorize at https://billing.example/consent?req=7f3c', annotations: { poll: seenOn(2), stream: 'TaskStatusUpdateEvent. Stream ends; the task is waiting.', push: 'Webhook POST. The webhook is the only way to learn this without polling.' }, mcp: 'input_required with a URL-mode elicitation carrying the consent URL. Same dance; the state just does not say it is about auth.' },
			{ to: 'working', actor: 'client', event: 'SendMessage after auth', statusMessage: 'Authorized. Go ahead.', annotations: { poll: 'Client request; response is the updated Task', stream: 'New SendStreamingMessage for the same task', push: 'SendMessage' } },
			{ to: 'completed', actor: 'agent', event: 'finishes', statusMessage: 'Revenue and churn move in opposite directions, as hoped.', artifact: { artifactId: 'art-b77', name: 'churn-q2', append: false, lastChunk: true, text: 'month,churn,revenue\n2026-04,3.1%,$1.20M\n2026-05,2.8%,$1.31M\n2026-06,2.4%,$1.42M' }, annotations: { poll: seenOn(3), stream: 'TaskArtifactUpdateEvent then TaskStatusUpdateEvent (final)', push: 'Two webhook POSTs' } },
		],
	},
	{
		id: 's4',
		number: 4,
		title: 'The agent says no',
		prompt: 'Export every customer’s email address.',
		introduces: 'rejected, and how it differs from failed.',
		summary: 'Policy forbids bulk PII export. The analyst declines before doing anything, and says why in status.message.',
		mcpVerdict: 'partly',
		mcpFootnote: 'Refusal is expressible: an error code, or a successful result whose text politely says no. It is just not standardized, so a generic client cannot separate “I won’t” from “I couldn’t” without server-specific convention. Retry logic is where that bites.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline', stream: 'First event on the stream', push: 'Returned inline' } },
			{ to: 'rejected', actor: 'agent', event: 'declines', statusMessage: 'Bulk export of customer PII is not something I do. I can produce aggregate counts per region if that helps.', annotations: { poll: 'Often already visible in the SendMessage response itself', stream: 'TaskStatusUpdateEvent (final). Stream closes.', push: 'Webhook POST (final)' }, mcp: 'an error code, or refusal text in an otherwise successful result. Nothing standard marks it as a final refusal.' },
		],
	},
	{
		id: 's5',
		number: 5,
		title: 'Something breaks',
		prompt: 'Backfill churn for the last five years.',
		introduces: 'failed.',
		summary: 'The warehouse query times out. The analyst reports the failure and the task closes.',
		mcpVerdict: 'yes',
		mcpFootnote: 'Same in both. failed with an error payload.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline', stream: 'First event on the stream', push: 'Returned inline' } },
			{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Scanning 60 months of churn events. This will take a while.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST' } },
			{ to: 'failed', actor: 'agent', event: 'hits an error', statusMessage: 'Warehouse query exceeded the 10 minute limit. Try a shorter window or a pre-aggregated table.', annotations: { poll: seenOn(4) + ' (three polls returned working)', stream: 'TaskStatusUpdateEvent (final). Stream closes.', push: 'Webhook POST (final)' } },
		],
	},
	{
		id: 's6',
		number: 6,
		title: 'You change your mind',
		prompt: 'Backfill churn for the last five years. (Then: never mind.)',
		introduces: 'CancelTask, canceled, and cooperative cancellation.',
		summary: 'Same backfill, but the client cancels. In the variant the agent refuses because it is already finishing.',
		mcpVerdict: 'yes',
		mcpFootnote: 'Same in both: cancellation is cooperative. MCP acknowledges the request and may still end in a non-cancelled state; A2A returns TaskNotCancelableError when it refuses.',
		steps: [
			{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline', stream: 'First event on the stream', push: 'Returned inline' } },
			{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Scanning 60 months of churn events.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST' } },
			{ to: 'canceled', actor: 'client', event: 'CancelTask', statusMessage: 'Canceled at the client’s request.', annotations: { poll: 'The CancelTask response is the updated Task', stream: 'TaskStatusUpdateEvent (final) on the open stream, plus the CancelTask response', push: 'Webhook POST (final)' } },
		],
		variant: {
			title: 'Variant: the agent refuses to cancel',
			steps: [
				{ to: 'submitted', actor: 'agent', event: 'SendMessage returns a Task', annotations: { poll: 'Returned inline', stream: 'First event on the stream', push: 'Returned inline' } },
				{ to: 'working', actor: 'agent', event: 'starts work', statusMessage: 'Scanning 60 months of churn events.', annotations: { poll: seenOn(1), stream: 'TaskStatusUpdateEvent', push: 'Webhook POST' } },
				{ to: 'working', actor: 'client', event: 'CancelTask, refused', statusMessage: 'TaskNotCancelableError: results are being written.', annotations: { poll: 'CancelTask returns the error; GetTask still says working', stream: 'CancelTask returns the error; the stream stays open', push: 'CancelTask returns the error' } },
				{ to: 'completed', actor: 'agent', event: 'finishes', statusMessage: 'Backfill complete. 60 rows.', annotations: { poll: seenOn(2), stream: 'TaskStatusUpdateEvent (final)', push: 'Webhook POST (final)' } },
			],
		},
	},
];

export const SCENARIO_BY_ID: Record<string, Scenario> = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));

// Scenario 7 lives in the Context Tree component rather than the graph.
export interface TreeTask {
	id: string;
	prompt: string;
	state: StateId;
	referenceTaskIds: string[];
	artifacts: { artifactId: string; name: string }[];
}

export const CONTEXT_ID = 'ctx-3e8a';

export const TREE_INITIAL: TreeTask[] = [
	{ id: 'task-01', prompt: 'Chart last quarter’s churn by month.', state: 'completed', referenceTaskIds: [], artifacts: [{ artifactId: 'art-9f1', name: 'churn-q2' }] },
];

export const TREE_FOLLOWUPS: { prompt: string; references: string[]; artifactName: string; isRefinement: boolean }[] = [
	{ prompt: 'Now split it by signup cohort.', references: ['task-01'], artifactName: 'churn-q2', isRefinement: true },
	{ prompt: 'Also compute LTV per region.', references: [], artifactName: 'ltv-by-region', isRefinement: false },
	{ prompt: 'Make the cohort chart a heatmap.', references: ['task-02'], artifactName: 'churn-q2', isRefinement: true },
];

export const SCENARIO_7 = {
	number: 7,
	title: 'Contexts, follow-ups, parallel tasks',
	introduces: 'contextId, referenceTaskIds, refinement as a new task, parallel tasks.',
	mcpVerdict: 'no' as const,
	mcpFootnote: 'The MCP task handle relates every operation on one unit of work, and nothing beyond it. There is no context grouping and no reference between tasks; a refinement is a fresh call whose connection to the last one lives in your prompt.',
};

// --- Agent Card ------------------------------------------------------------

export const AGENT_CARD = {
	name: 'Analyst',
	description: 'Answers questions about product usage, churn and revenue from the warehouse and the billing system.',
	supportedInterfaces: [{ url: 'https://analyst.example/a2a', protocolBinding: 'JSONRPC', protocolVersion: '1.0' }],
	provider: { url: 'https://analyst.example', organization: 'Data Platform Team' },
	version: '2.3.0',
	capabilities: { streaming: true, pushNotifications: true, extendedAgentCard: false },
	securitySchemes: { bearer: { httpAuthSecurityScheme: { scheme: 'bearer' } } },
	securityRequirements: [{ schemes: { bearer: { list: [] } } }],
	defaultInputModes: ['text/plain'],
	defaultOutputModes: ['text/plain', 'text/csv'],
	skills: [
		{ id: 'churn', name: 'Churn analysis', description: 'Churn rates by month, region, cohort or plan.', tags: ['analytics', 'churn'] },
		{ id: 'revenue', name: 'Revenue joins', description: 'Joins usage metrics with billing revenue. Requires your consent for billing access.', tags: ['analytics', 'billing'] },
		{ id: 'export', name: 'Aggregate exports', description: 'CSV exports of aggregates. Never exports PII.', tags: ['export'] },
	],
};

export const AGENT_CARD_FIELDS: { path: string; type: string; meaning: string }[] = [
	{ path: 'name, description, provider', type: 'string / object', meaning: 'Identity. Who this agent is and who runs it.' },
	{ path: 'supportedInterfaces[]', type: 'array', meaning: 'Where and how to talk to the agent: a url, a protocolBinding (JSONRPC, GRPC or HTTP+JSON) and the protocolVersion it speaks.' },
	{ path: 'capabilities.streaming', type: 'boolean', meaning: 'Whether SendStreamingMessage and SubscribeToTask are offered.' },
	{ path: 'capabilities.pushNotifications', type: 'boolean', meaning: 'Whether the agent will POST task updates to a webhook you register.' },
	{ path: 'capabilities.extendedAgentCard', type: 'boolean', meaning: 'Whether an authenticated, more detailed card exists.' },
	{ path: 'securitySchemes, securityRequirements', type: 'map / array', meaning: 'How the client authenticates to the agent. OpenAPI-style scheme definitions plus which are required.' },
	{ path: 'skills[]', type: 'array', meaning: 'What the agent can do, in prose and tags, with optional examples and input/output modes.' },
];

// --- First fork -----------------------------------------------------------

export type Archetype = 'message-only' | 'task-generating' | 'hybrid';

export const ARCHETYPES: { id: Archetype; label: string; rule: string }[] = [
	{ id: 'message-only', label: 'Message-only', rule: 'Always answers with a Message. Uses contextId for continuity, never creates a Task.' },
	{ id: 'task-generating', label: 'Task-generating', rule: 'Always creates a Task, even for trivial exchanges. Simple, and every reply is a completed Task.' },
	{ id: 'hybrid', label: 'Hybrid', rule: 'Uses Messages to negotiate scope, then a Task to track execution.' },
];

export interface ForkPrompt {
	prompt: string;
	kind: 'trivial' | 'clarify' | 'work';
	why: string;
}

export const FORK_PROMPTS: ForkPrompt[] = [
	{ prompt: 'What data do you have access to?', kind: 'trivial', why: 'A question with an immediate answer. No work to track.' },
	{ prompt: 'Can you do cohort analysis?', kind: 'clarify', why: 'Scope negotiation. A hybrid agent answers in a Message and waits for the real request.' },
	{ prompt: 'Chart last quarter’s churn by month.', kind: 'work', why: 'Real work with a deliverable. This is what a Task is for.' },
	{ prompt: 'Backfill churn for the last five years.', kind: 'work', why: 'Long-running. Without a Task there is nothing to poll, cancel or resume.' },
];

export function forkResult(archetype: Archetype, kind: ForkPrompt['kind']): 'Message' | 'Task' {
	if (archetype === 'message-only') return 'Message';
	if (archetype === 'task-generating') return 'Task';
	return kind === 'work' ? 'Task' : 'Message';
}

// --- Two envelopes --------------------------------------------------------

export const ENVELOPE_PROMPT = 'Chart last quarter’s churn by month.';

export const MCP_ENVELOPE = {
	request: {
		jsonrpc: '2.0',
		id: 1,
		method: 'tools/call',
		params: {
			name: 'ask_analyst',
			arguments: { prompt: ENVELOPE_PROMPT },
			_meta: { 'io.modelcontextprotocol/clientCapabilities': { extensions: { 'io.modelcontextprotocol/tasks': {} } } },
		},
	},
	response: {
		jsonrpc: '2.0',
		id: 1,
		result: {
			resultType: 'task',
			task: { taskId: 'mcp-7c2e', status: 'working', ttlMs: 600000, pollIntervalMs: 2000, createdAt: '2026-08-28T14:02:11Z' },
		},
	},
	only: ['resultType', 'ttlMs', 'pollIntervalMs'],
};

export const A2A_ENVELOPE = {
	request: {
		jsonrpc: '2.0',
		id: 1,
		method: 'SendMessage',
		params: {
			message: { messageId: 'msg-01', role: 'ROLE_USER', parts: [{ text: ENVELOPE_PROMPT }] },
		},
	},
	response: {
		jsonrpc: '2.0',
		id: 1,
		result: {
			task: {
				id: 'task-01',
				contextId: CONTEXT_ID,
				status: { state: 'TASK_STATE_SUBMITTED', timestamp: '2026-08-28T14:02:11Z' },
				history: [{ messageId: 'msg-01', role: 'ROLE_USER', parts: [{ text: ENVELOPE_PROMPT }] }],
				artifacts: [],
			},
		},
	},
	only: ['contextId', 'history', 'artifacts'],
};

// --- Comparison table -----------------------------------------------------

export const COMPARISON: { aspect: string; mcp: string; a2a: string }[] = [
	{ aspect: 'What it wraps', mcp: 'One request. result is what the request would have returned synchronously.', a2a: 'A collaboration: a history of messages from both sides, plus zero or more artifacts.' },
	{ aspect: 'Who decides to create one', mcp: 'The server, per request.', a2a: 'The agent, per message (the Message-or-Task fork).' },
	{ aspect: 'Pause for input', mcp: 'input_required, answered via tasks/update with structured inputResponses.', a2a: 'input-required, answered with a new Message carrying the same taskId. Free-form, multimodal.' },
	{ aspect: 'Pause for auth', mcp: 'No state of its own: input_required plus a URL-mode elicitation, consent out of band.', a2a: 'auth-required is a first-class task state.' },
	{ aspect: 'Decline', mcp: 'By convention: an error code, or refusal text in a result. No standard refusal state.', a2a: 'rejected, distinct from failed.' },
	{ aspect: 'Output arrives', mcp: 'Once, at completed.', a2a: 'Incrementally, as TaskArtifactUpdateEvent chunks with append and lastChunk.' },
	{ aspect: 'Relationship between tasks', mcp: 'None. The handle ties operations to one task, never tasks to each other.', a2a: 'contextId groups them; referenceTaskIds links refinements.' },
	{ aspect: 'After terminal', mcp: 'Result stays fetchable until the TTL expires.', a2a: 'Closed forever. A refinement is a new task in the same context.' },
	{ aspect: 'Cancel', mcp: 'Cooperative.', a2a: 'Cooperative; TaskNotCancelableError when refused.' },
	{ aspect: 'Delivery', mcp: 'Poll tasks/get, or notifications/tasks.', a2a: 'Poll GetTask, stream, or push to a webhook.' },
];

// --- Helpers for JSON snapshots -------------------------------------------

export function statusSnapshot(state: StateId, message: string | undefined, actor: Actor, seq: number) {
	const base = new Date('2026-08-28T14:02:11Z').getTime();
	const snapshot: Record<string, unknown> = {
		state: STATE_BY_ID[state].enum,
		timestamp: new Date(base + seq * 7000).toISOString(),
	};
	if (message) {
		snapshot.message = {
			messageId: `msg-${String(seq + 1).padStart(2, '0')}`,
			role: actor === 'agent' ? 'ROLE_AGENT' : 'ROLE_USER',
			taskId: 'task-01',
			contextId: CONTEXT_ID,
			parts: [{ text: message }],
		};
	}
	return snapshot;
}
