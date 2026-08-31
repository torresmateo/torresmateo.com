// Machine-readable export of the A2A task state machine and scenarios used in
// "A2A Is the Task". Same data that drives the interactive components.
import type { APIRoute } from 'astro';
import { AGENT_CARD, COMPARISON, SCENARIOS, SCENARIO_7, STATES, TRANSITIONS, TREE_FOLLOWUPS, TREE_INITIAL, CONTEXT_ID } from '../../components/a2a-tasks/data';

export const GET: APIRoute = () =>
	new Response(
		JSON.stringify(
			{
				source: 'https://torresmateo.com/a2a-is-the-task',
				spec: 'A2A v1.0, JSON-RPC binding: PascalCase methods, ProtoJSON enum names, camelCase fields',
				states: STATES.map(({ x, y, ...s }) => s),
				transitions: TRANSITIONS,
				scenarios: SCENARIOS,
				contextScenario: { ...SCENARIO_7, contextId: CONTEXT_ID, initial: TREE_INITIAL, followUps: TREE_FOLLOWUPS },
				agentCard: AGENT_CARD,
				comparison: COMPARISON,
			},
			null,
			2,
		),
		{ headers: { 'Content-Type': 'application/json; charset=utf-8' } },
	);
