/** The entries of the lists that are another way to write an AI tool, with its name (plugin ADR 0017). */
const ALIASES: ReadonlyMap<string, string> = new Map([
  ['DALL·E', 'DALL-E'],
  ['Firefly', 'Adobe Firefly'],
  ['Gemini', 'Google Gemini'],
  ['GPT-4o', 'OpenAI'],
  ['gpt-image', 'OpenAI'],
  ['RunwayML', 'Runway'],
]);

/** The one tool name that is a vendor's: beside a product in the same software value it says nothing more. */
const VENDOR = 'OpenAI';

/** The AI tool an entry of the lists names, under its one name. */
export function toolNamed(entry: string): string {
  return ALIASES.get(entry) ?? entry;
}

/** The one tool a software value names: the first product, else the vendor. */
export function mostSpecificTool(entries: readonly string[]): string | undefined {
  const tools = entries.map(toolNamed);
  return tools.find((tool) => tool !== VENDOR) ?? tools[0];
}
