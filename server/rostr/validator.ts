export interface RostrToolDeclaration {
  name: string;
  description: string;
  requiresApproval: boolean;
}

export interface RostrManifest {
  schemaVersion: string;
  slug: string;
  name: string;
  version: string;
  role: string;
  description: string;
  instructionsFile: string;
  skills: string[];
  tools: RostrToolDeclaration[];
  escalationPolicy: {
    mode: 'advisory' | 'human_in_the_loop';
    gatedTools?: string[];
    requiresHumanSignoffBeforeExternalSync?: boolean;
  };
  composioToolkits?: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateRostrManifest(raw: unknown, expectedSlug: string): ValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Manifest must be a JSON object.'] };
  }
  const m = raw as Partial<RostrManifest>;

  if (!m.schemaVersion || typeof m.schemaVersion !== 'string') {
    errors.push('Missing string field: schemaVersion');
  }
  if (!m.slug || typeof m.slug !== 'string' || m.slug !== expectedSlug) {
    errors.push(`Manifest slug must match directory slug "${expectedSlug}"`);
  }
  if (!m.name || typeof m.name !== 'string') {
    errors.push('Missing string field: name');
  }
  if (!m.version || typeof m.version !== 'string') {
    errors.push('Missing string field: version');
  }
  if (!m.instructionsFile || typeof m.instructionsFile !== 'string') {
    errors.push('Missing string field: instructionsFile');
  }
  if (!Array.isArray(m.skills) || m.skills.length === 0) {
    errors.push('Manifest must declare at least one skill file.');
  }
  if (!Array.isArray(m.tools) || m.tools.length === 0) {
    errors.push('Manifest must declare at least one tool.');
  } else {
    for (const tool of m.tools) {
      if (!tool || typeof tool.name !== 'string' || typeof tool.requiresApproval !== 'boolean') {
        errors.push('Each tool must include a string name and boolean requiresApproval.');
      }
    }
  }
  if (!m.escalationPolicy || !['advisory', 'human_in_the_loop'].includes(m.escalationPolicy.mode)) {
    errors.push('Manifest must specify a valid escalationPolicy.mode.');
  }

  return { valid: errors.length === 0, errors };
}
