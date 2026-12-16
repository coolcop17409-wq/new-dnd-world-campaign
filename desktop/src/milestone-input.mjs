// Shared offline command grammar. Only the engine can authorize the change.
export const explicit = /^apply my confirmed milestone\s*:\s*([a-z]+)\s+(?:level\s+)?(\d{1,2})(?:\s*,\s*([\p{L} ’'-]+?))?\s*,\s*fixed hp[.!]?$/iu;
