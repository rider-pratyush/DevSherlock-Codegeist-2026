/** Fill {{tokens}} in seed text. Unknown tokens throw, so no placeholder reaches the demo site. */
export function render(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`No value for seed placeholder {{${name}}}`);
    return value;
  });
}
