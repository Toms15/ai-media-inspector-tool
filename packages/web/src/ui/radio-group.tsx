import type { ComponentProps } from 'react';
import { Radio } from '@base-ui/react/radio';

export { RadioGroup } from '@base-ui/react/radio-group';

/** Chosen, its border fills it but for the dot: a background would not be seen in a forced colours mode. */
export function RadioGroupItem(props: Pick<ComponentProps<typeof Radio.Root>, 'value'>) {
  return (
    <Radio.Root
      className="size-4 shrink-0 rounded-full border border-input bg-background outline-none data-checked:border-5 data-checked:border-primary data-disabled:opacity-50"
      {...props}
    />
  );
}
