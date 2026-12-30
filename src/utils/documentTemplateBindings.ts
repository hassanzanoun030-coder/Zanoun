export interface ParsedBinding {
  key: string;
  format?: string;
  start: number;
  end: number;
  raw: string;
}

const bindingPattern = /(?<!\\)\{\{\s*([^{}|]+?)(?:\s*\|\s*([^{}]+?))?\s*\}\}/g;

export const normalizeBindingKey = (value: string): string => value.trim().replace(/\s+/g, ' ');

export const parseBindings = (value: string): ParsedBinding[] => {
  const bindings: ParsedBinding[] = [];
  let match: RegExpExecArray | null;
  while ((match = bindingPattern.exec(value)) !== null) {
    bindings.push({
      key: normalizeBindingKey(match[1]),
      format: match[2]?.trim() || undefined,
      start: match.index,
      end: match.index + match[0].length,
      raw: match[0]
    });
  }
  return bindings;
};

export const unescapeBindingText = (value: string): string => value.replace(/\\\{\{/g, '{{').replace(/\\\}\}/g, '}}');

export const hasBindings = (value: string): boolean => parseBindings(value).length > 0;

export const interpolateBindings = (value: string, resolve: (binding: ParsedBinding) => string): string => {
  const interpolated = value.replace(bindingPattern, (_raw, key: string, format?: string) =>
    resolve({ key: normalizeBindingKey(key), format: format?.trim() || undefined, start: 0, end: 0, raw: _raw })
  );
  return unescapeBindingText(interpolated);
};
