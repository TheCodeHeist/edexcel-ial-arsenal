/* The classes behind every field (design-system/ui/input.md): Input, Textarea and Native Select share one look, so a
   form reads as one thing. For markup that can't use the components, take the class from here. */
export type FieldSize = 'sm' | 'md' | 'lg';

export function fieldClass({ size = 'md', mono = false, class: cls = '' }: { size?: FieldSize; mono?: boolean; class?: string | null } = {}) {
  return ['ui-field', size !== 'md' && size, mono && 'mono', cls].filter(Boolean).join(' ');
}
