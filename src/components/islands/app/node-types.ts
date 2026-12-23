import type { NodeType } from '../../../lib/api';

/** English source text; translate with `t`. */
export const NODE_LABELS: Record<NodeType, string> = {
  trigger: 'Start',
  agent: 'AI agent',
  condition: 'Condition',
  http: 'HTTP request',
  human_approval: 'Human approval',
  output: 'Output',
  parallel: 'Parallel branches',
  join: 'Join branches',
  subworkflow: 'Subworkflow',
};
