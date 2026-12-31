/**
 * Sent with every OpenRouter request. Only providers that keep no copy of the
 * request and do not collect data may serve it.
 */
export const OPENROUTER_PRIVATE_ROUTING = {
  zdr: true,
  data_collection: 'deny',
} as const;
