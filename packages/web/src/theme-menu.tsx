import { useState, type KeyboardEvent } from 'react';
import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useTexts } from './language.ts';
import { usePlace, type SectionName } from './navigation.ts';
import { chooseTheme, THEMES, useTheme } from './theme.ts';
import { Button } from './ui/button.tsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './ui/dropdown-menu.tsx';

const ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon } as const;

/** Of the icons in the button, only that of the present theme is shown. By the styles, so that it is the right one from the HTML on. */
const SHOWN = {
  system: 'in-data-theme:hidden',
  light: 'not-in-data-[theme=light]:hidden',
  dark: 'not-in-data-[theme=dark]:hidden',
} as const;

/** A button with the icon of the present theme, and the menu it opens. */
export function ThemeMenu() {
  const { theme: texts } = useTexts().page;
  const theme = useTheme();
  const { section } = usePlace();
  /** The section it was opened in: another one, reached by Back, closes it. */
  const [openedIn, setOpenedIn] = useState<SectionName | null>(null);
  // For good: it does not open again on coming back.
  if (openedIn !== null && openedIn !== section) setOpenedIn(null);
  const name = texts.present(texts.names[theme]);
  return (
    <DropdownMenu open={openedIn === section} onOpenChange={(isOpen) => setOpenedIn(isOpen ? section : null)}>
      <DropdownMenuTrigger
        aria-label={name}
        title={name}
        // Held down on an item, it would open the menu again.
        onKeyDownCapture={ignoreHeldEnter}
        render={<Button variant="outline" size="icon" />}
      >
        {THEMES.map((value) => {
          const Icon = ICONS[value];
          return <Icon key={value} className={SHOWN[value]} />;
        })}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={chooseTheme}
          // Held down since the button, it would choose the first theme.
          onKeyDownCapture={ignoreHeldEnter}
        >
          {THEMES.map((value) => {
            const Icon = ICONS[value];
            return (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                <Icon />
                {texts.names[value]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Of a key held down only the first press counts: the menu opens or closes under it, and the rest would go to what comes next. */
function ignoreHeldEnter(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || !event.repeat) return;
  event.preventDefault();
  event.stopPropagation();
}
