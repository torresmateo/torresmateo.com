// Agent-readable twins of every interactive component, expressed as a neutral
// document structure so the same content renders as HTML (Twin.astro) and as
// markdown (the .md mirror). Everything here derives from data.ts.
import {
	A2A_ENVELOPE,
	AGENT_CARD,
	AGENT_CARD_FIELDS,
	ARCHETYPES,
	COMPARISON,
	CONTEXT_ID,
	FORK_PROMPTS,
	MCP_ENVELOPE,
	SCENARIOS,
	SCENARIO_7,
	STATES,
	TRANSITIONS,
	TREE_FOLLOWUPS,
	TREE_INITIAL,
	forkResult,
	whyIllegal,
} from './data';

export type Block =
	| { kind: 'p'; text: string }
	| { kind: 'h'; text: string }
	| { kind: 'table'; headers: string[]; rows: string[][] }
	| { kind: 'ol'; items: string[] }
	| { kind: 'ul'; items: string[] }
	| { kind: 'code'; text: string };

export interface TwinDoc {
	summary: string;
	blocks: Block[];
}

export type TwinKind = 'envelopes' | 'card' | 'fork' | 'graph' | 'modes' | 'tree' | 'artifacts' | 'scorecard' | 'comparison' | 'scenario';

const j = (o: unknown) => JSON.stringify(o, null, 2);

export function scenarioTwin(id: string): TwinDoc {
	if (id === 'free') {
		return {
			summary: 'Text version: free play. Every legal transition is listed in the state machine table above.',
			blocks: [{ kind: 'table', headers: ['From', 'Event', 'Actor', 'To', 'Note'], rows: TRANSITIONS.map((t) => [t.from, t.event, t.actor, t.to, t.note]) }],
		};
	}
	const isVariant = id === 's6v';
	const s = SCENARIOS.find((x) => x.id === (isVariant ? 's6' : id))!;
	const steps = isVariant ? s.variant!.steps : s.steps;
	return {
		summary: `Text version: scenario ${s.number}${isVariant ? 'b' : ''} step by step, with how each step is observed in every mode`,
		blocks: [
			{ kind: 'p', text: `Prompt: “${s.prompt}”. ${isVariant ? s.variant!.title + '.' : s.summary}` },
			{
				kind: 'table',
				headers: ['#', 'Actor', 'Event', 'State', 'Message', 'Polling GetTask', 'Streaming', 'Push', 'MCP Tasks'],
				rows: steps.map((st, i) => [String(i + 1), st.actor, st.event, st.to, st.statusMessage ?? '', st.annotations.poll, st.annotations.stream, st.annotations.push, st.mcp ?? '']),
			},
			{ kind: 'p', text: `MCP Tasks verdict: ${s.mcpFootnote}` },
		],
	};
}

export function twin(kind: TwinKind, arg?: string): TwinDoc {
	switch (kind) {
		case 'scenario':
			return scenarioTwin(arg ?? 's1');
		case 'envelopes':
			return {
				summary: 'Text version: the same request as an MCP tool call and as an A2A message',
				blocks: [
					{ kind: 'h', text: 'MCP: tools/call with the Tasks extension' },
					{ kind: 'code', text: `// request\n${j(MCP_ENVELOPE.request)}\n\n// response\n${j(MCP_ENVELOPE.response)}` },
					{ kind: 'h', text: 'A2A: SendMessage' },
					{ kind: 'code', text: `// request\n${j(A2A_ENVELOPE.request)}\n\n// response\n${j(A2A_ENVELOPE.response)}` },
					{
						kind: 'table',
						headers: ['Field', 'Present in', 'Meaning'],
						rows: [
							['resultType: "task"', 'MCP only', 'Tells the client the response is a task handle rather than the tool result.'],
							['ttlMs, pollIntervalMs', 'MCP only', 'How long the result stays fetchable and how often to poll.'],
							['contextId', 'A2A only', 'The conversation this task belongs to. Other tasks can share it.'],
							['history', 'A2A only', 'Messages exchanged so far, from both sides.'],
							['artifacts', 'A2A only', 'Outputs. Empty now; fills in over the life of the task, possibly in chunks.'],
							['status', 'Both', 'MCP: a bare string. A2A: an object with state, timestamp and an optional message.'],
						],
					},
				],
			};
		case 'card':
			return {
				summary: 'Text version: the Analyst’s Agent Card and what each field does',
				blocks: [
					{ kind: 'p', text: 'Served at https://analyst.example/.well-known/agent-card.json.' },
					{ kind: 'code', text: j(AGENT_CARD) },
					{ kind: 'table', headers: ['Field', 'Type', 'Meaning'], rows: AGENT_CARD_FIELDS.map((f) => [f.path, f.type, f.meaning]) },
				],
			};
		case 'fork':
			return {
				summary: 'Text version: what SendMessage returns for each prompt and agent archetype',
				blocks: [
					{ kind: 'table', headers: ['Archetype', 'Rule'], rows: ARCHETYPES.map((a) => [a.label, a.rule]) },
					{
						kind: 'table',
						headers: ['Prompt', ...ARCHETYPES.map((a) => a.label), 'Why'],
						rows: FORK_PROMPTS.map((p) => [p.prompt, ...ARCHETYPES.map((a) => forkResult(a.id, p.kind)), p.why]),
					},
				],
			};
		case 'graph': {
			const illegal: string[] = [];
			for (const a of STATES)
				for (const b of STATES)
					if (a.id !== b.id && !TRANSITIONS.some((t) => t.from === a.id && t.to === b.id) && (a.group === 'terminal' ? b.id === 'working' : true))
						illegal.push(`${a.label} → ${b.label}: ${whyIllegal(a.id, b.id)}`);
			const blocks: Block[] = [
				{ kind: 'h', text: 'States' },
				{ kind: 'table', headers: ['State', 'Enum', 'Group', 'Meaning'], rows: STATES.map((s) => [s.label, s.enum, s.group, s.blurb]) },
				{ kind: 'h', text: 'Legal transitions' },
				{ kind: 'table', headers: ['From', 'Event', 'Actor', 'To', 'Note'], rows: TRANSITIONS.map((t) => [t.from, t.event, t.actor, t.to, t.note]) },
				{ kind: 'h', text: 'Illegal transitions (selection)' },
				{ kind: 'ul', items: illegal },
			];
			return { summary: 'Text version: every state and every legal transition of the machine', blocks };
		}
		case 'modes': {
			const s = SCENARIOS.find((x) => x.id === 's2')!;
			return {
				summary: 'Text version: how each step of scenario 2 is observed by polling, streaming and push',
				blocks: [
					{
						kind: 'table',
						headers: ['#', 'Actor', 'Event', 'State', 'Polling GetTask', 'Streaming', 'Push notifications'],
						rows: s.steps.map((st, i) => [String(i + 1), st.actor, st.event, st.to, st.annotations.poll, st.annotations.stream, st.annotations.push]),
					},
					{ kind: 'p', text: 'The state sequence is identical in all three columns. Only when and how the client learns about each step changes. If the Agent Card says streaming: false or pushNotifications: false, that column is unavailable and the client must poll.' },
				],
			};
		}
		case 'tree': {
			const tasks = [...TREE_INITIAL];
			const reqs: string[] = [];
			TREE_FOLLOWUPS.forEach((f, i) => {
				const id = `task-${String(i + 2).padStart(2, '0')}`;
				tasks.push({ id, prompt: f.prompt, state: 'completed', referenceTaskIds: f.references, artifacts: [{ artifactId: `art-${(0x9f2 + i).toString(16)}`, name: f.artifactName }] });
				reqs.push(j({ method: 'SendMessage', params: { message: { messageId: `msg-${10 + i}`, role: 'ROLE_USER', contextId: CONTEXT_ID, referenceTaskIds: f.references, parts: [{ text: f.prompt }] } } }));
			});
			return {
				summary: 'Text version: one context, four tasks, and the follow-up requests that created them',
				blocks: [
					{ kind: 'p', text: `contextId: ${CONTEXT_ID}` },
					{ kind: 'table', headers: ['Task', 'Prompt', 'Final state', 'referenceTaskIds', 'Artifacts (name → id)'], rows: tasks.map((t) => [t.id, t.prompt, t.state, t.referenceTaskIds.join(', ') || '(none)', t.artifacts.map((a) => `${a.name} → ${a.artifactId}`).join('; ')]) },
					{ kind: 'p', text: 'task-02 and task-04 refine task-01 and task-02 respectively: same artifact name churn-q2, new artifactId each time. task-03 is independent work in the same context and can run in parallel with task-02. task-01 is never reopened.' },
					{ kind: 'h', text: 'Requests' },
					{ kind: 'code', text: reqs.join('\n\n') },
				],
			};
		}
		case 'artifacts': {
			const s1 = SCENARIOS.find((x) => x.id === 's1')!;
			const chunks = s1.steps.filter((st) => st.artifact).map((st) => st.artifact!);
			const rows = chunks.map((c, i) => [String(i + 1), c.artifactId, c.name, String(c.append), String(c.lastChunk), c.text.replace(/\n/g, '⏎ ')]);
			return {
				summary: 'Text version: the artifact chunks of scenario 1 and how they assemble',
				blocks: [
					{ kind: 'table', headers: ['#', 'artifactId', 'name', 'append', 'lastChunk', 'text'], rows },
					{ kind: 'p', text: 'Assembled with append as sent: chunk 1 sets the content, chunk 2 appends, lastChunk closes the artifact. If chunk 2 had append: false it would replace chunk 1 entirely. The agent chooses per event.' },
					{ kind: 'code', text: chunks.reduce((acc, c) => (c.append ? acc + c.text : c.text), '') },
				],
			};
		}
		case 'scorecard':
			return {
				summary: 'Text version: which scenarios an MCP task could have covered',
				blocks: [
					{
						kind: 'table',
						headers: ['#', 'Scenario', 'Would an MCP task do?', 'Why'],
						rows: [...SCENARIOS.map((s) => [String(s.number), s.title, verdictLabel(s.mcpVerdict), s.mcpFootnote]), [String(SCENARIO_7.number), SCENARIO_7.title, verdictLabel(SCENARIO_7.mcpVerdict), SCENARIO_7.mcpFootnote]],
					},
				],
			};
		case 'comparison':
			return {
				summary: 'Text version: MCP tasks and A2A tasks side by side',
				blocks: [{ kind: 'table', headers: ['', 'MCP task', 'A2A task'], rows: COMPARISON.map((c) => [c.aspect, c.mcp, c.a2a]) }],
			};
	}
}

function verdictLabel(v: 'yes' | 'partly' | 'no') {
	return v === 'yes' ? 'Yes' : v === 'partly' ? 'Yes, with a caveat' : 'No';
}


// --- Markdown renderer -----------------------------------------------------

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function twinToMarkdown(doc: TwinDoc): string {
	const out: string[] = [`> **${doc.summary}**`, ''];
	for (const b of doc.blocks) {
		switch (b.kind) {
			case 'h':
				out.push(`#### ${b.text}`, '');
				break;
			case 'p':
				out.push(b.text, '');
				break;
			case 'code':
				out.push('```json', b.text, '```', '');
				break;
			case 'ol':
				b.items.forEach((it, i) => out.push(`${i + 1}. ${it}`));
				out.push('');
				break;
			case 'ul':
				b.items.forEach((it) => out.push(`- ${it}`));
				out.push('');
				break;
			case 'table':
				out.push(`| ${b.headers.map(esc).join(' | ')} |`);
				out.push(`| ${b.headers.map(() => '---').join(' | ')} |`);
				b.rows.forEach((r) => out.push(`| ${r.map(esc).join(' | ')} |`));
				out.push('');
				break;
		}
	}
	return out.join('\n');
}
