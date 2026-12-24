/** Compile problem codes (../backend/src/workflow/validate.ts) as English source text; translate with `t`. */
export const PROBLEMS: Record<string, string> = {
  MISSING_TRIGGER: 'Add a Start step.',
  MULTIPLE_TRIGGERS: 'Keep only one Start step.',
  MISSING_OUTPUT: 'Add an Output step.',
  INVALID_EDGE: 'Check where this step goes next.',
  UNREACHABLE_NODE: 'No other step leads here.',
  CYCLE: 'The steps form a loop. A workflow must move forward.',
  INVALID_CONFIG: 'Complete the fields of this step.',
  UNKNOWN_NODE_TYPE: 'This step type isn’t supported.',
  UNSUPPORTED_TRIGGER: 'Choose how this workflow starts: manual, on a schedule or from a webhook.',
  INVALID_CRON: 'Write a valid schedule: five cron fields in UTC, for example 0 9 * * 1-5.',
  INVALID_PARALLEL:
    'Parallel branches need two or more branches that all end in the same Join step, with one next step each and no approvals or outputs inside.',
  INVALID_SUBWORKFLOW: 'Choose a published workflow of this workspace without human approvals that doesn’t call this one back.',
};
