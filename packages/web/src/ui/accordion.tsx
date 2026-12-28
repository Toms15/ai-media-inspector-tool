import { Accordion as AccordionPrimitive } from '@base-ui/react/accordion';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from 'cn';

/*
 * The Accordion of shadcn/ui (base-nova), with the parts in use. Changed: the
 * title is an `h4`, its place in the Report; one chevron turns, in place of two;
 * the trigger is not positioned, so that a larger head can be pressed; the
 * content reaches the edges, for rows that are Items; the content is a group and
 * not a landmark, since there can be dozens; and it can open and close at once,
 * with `isStill`, when it is long.
 */

export function Accordion<Value>({ className, ...props }: AccordionPrimitive.Root.Props<Value>) {
  return <AccordionPrimitive.Root data-slot="accordion" className={cn('flex w-full flex-col', className)} {...props} />;
}

export function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return <AccordionPrimitive.Item data-slot="accordion-item" className={cn('not-last:border-b', className)} {...props} />;
}

export function AccordionTrigger({ className, children, ...props }: AccordionPrimitive.Trigger.Props) {
  return (
    <AccordionPrimitive.Header render={<h4 />} className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          'group/accordion-trigger flex min-w-0 flex-1 items-start justify-between gap-2 rounded-lg border border-transparent py-2.5 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          className,
        )}
        {...props}
      >
        {children}
        <ChevronDownIcon className="pointer-events-none size-4 shrink-0 translate-y-0.5 text-muted-foreground group-aria-expanded/accordion-trigger:rotate-180" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent({ className, isStill = false, ...props }: AccordionPrimitive.Panel.Props & { readonly isStill?: boolean }) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className={cn('overflow-hidden text-sm', !isStill && 'data-open:animate-accordion-down data-closed:animate-accordion-up', className)}
      role="group"
      {...props}
    />
  );
}
