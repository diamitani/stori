export interface EntitlementCheckResult {
  allowed: boolean;
  tier: 'studio-creator';
  reason?: string;
}

export function checkAgentEntitlement(params: {
  agentSlug: string;
  toolName: string;
  userId?: string | null;
}): EntitlementCheckResult {
  if (!params.agentSlug || !params.toolName) {
    return {
      allowed: false,
      tier: 'studio-creator',
      reason: 'Missing agent or tool identifier.',
    };
  }
  return {
    allowed: true,
    tier: 'studio-creator',
  };
}
