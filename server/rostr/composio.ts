export interface ComposioStatus {
  configured: boolean;
  supportedToolkits: string[];
  mcpReady: boolean;
}

export function getComposioStatus(): ComposioStatus {
  const configured = Boolean(
    process.env.COMPOSIO_API_KEY && process.env.COMPOSIO_API_KEY.trim().length > 8
  );
  return {
    configured,
    supportedToolkits: ['notion', 'googledocs', 'googledrive', 'slack', 'github'],
    mcpReady: configured,
  };
}

export function buildPortableComposioAdapterCode(): string {
  return `// Optional Composio MCP Integration Adapter for Stori ROSTR Agents
// Configure COMPOSIO_API_KEY in your hosting environment (Vercel, Agent37, or Node server).
export async function createStoriComposioSession(userId, toolkits = ['notion', 'googledocs', 'slack']) {
  const apiKey = process.env.COMPOSIO_API_KEY;
  if (!apiKey) {
    return { connected: false, reason: 'COMPOSIO_API_KEY not configured in environment.' };
  }
  return {
    connected: true,
    userId,
    toolkits,
    mcpProtocol: 'streamable-http',
    note: 'Install @composio/core and initialize new Composio({ apiKey }) to bind live SaaS toolkits.'
  };
}
`;
}
