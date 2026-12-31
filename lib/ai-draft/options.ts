/** Choices offered in the AI Draft panel, and what each one tells the model. */
export const DRAFT_TYPES = {
  do: 'Demi-Official (D.O.) letter',
  representation: 'Representation',
  recommendation: 'Recommendation letter',
  covering: 'Covering letter',
  reminder: 'Reminder about earlier correspondence',
  expedite: 'Request for expeditious action',
  meeting: 'Request for a meeting',
  atr: 'Request for an Action Taken Report',
  approval: 'Request for administrative approval',
  sanction: 'Request for financial sanction',
  grievance: 'Public grievance representation',
  enquiry: 'Complaint and request for enquiry',
  policy: 'Policy intervention or amendment',
  reply: 'Reply to received correspondence',
  appreciation: 'Appreciation or congratulatory letter',
  greeting: 'Personal greeting or condolence letter for an occasion',
} as const;

export const DRAFT_TONES = {
  standard: 'Standard D.O.: personal yet official',
  polite: 'Polite',
  administrative: 'Administrative',
  assertive: 'Assertive, for pending matters and delays',
  strong: 'Strongly worded but respectful',
  urgent: 'Urgent, immediate intervention required',
  technical: 'Technical',
  legal: 'Legal, statutory and regulatory',
  policy: 'Policy-oriented',
} as const;

export const DRAFT_LENGTHS = {
  short: 'Short: one or two paragraphs',
  standard: 'Standard: within one page',
  detailed: 'Detailed: cover every supplied fact',
} as const;

export const REVISE_ACTIONS = {
  improve: 'Improve the overall drafting.',
  concise: 'Make it concise. Remove unnecessary content.',
  elaborate: 'Expand relevant details using only the supplied facts.',
  stronger: 'Increase assertiveness while staying respectful.',
  polite: 'Soften the language.',
  grammar: 'Correct grammar and administrative terminology only.',
  simplify: 'Make the language easier to understand.',
  repetition: 'Remove repetition.',
  public_interest: 'Highlight the public impact already supported by the facts.',
  subject: 'Rewrite the subject line only.',
  conclusion: 'Rewrite the concluding paragraph only.',
  paragraph: 'Rewrite the selected paragraph only.',
  custom: 'Follow the instruction from the office.',
} as const;

export type DraftType = keyof typeof DRAFT_TYPES;
export type DraftTone = keyof typeof DRAFT_TONES;
export type DraftLength = keyof typeof DRAFT_LENGTHS;
export type ReviseAction = keyof typeof REVISE_ACTIONS;
export type SourceRole = 'reference' | 'enclosure' | 'both' | 'background';
export const SOURCE_ROLES: SourceRole[] = ['reference', 'enclosure', 'both', 'background'];
