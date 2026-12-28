import { useState } from 'react';
import { useTexts } from './language.ts';
import { usePlace, type SectionName } from './navigation.ts';
import { chooseTheme, THEMES, useTheme } from './theme.ts';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './ui/dropdown-menu.tsx';
import { MoonIcon, ScreenIcon, SunIcon } from './ui/icons.tsx';

const ICONS = { system: ScreenIcon, light: SunIcon, dark: MoonIcon } as const;

/** A button with the icon of the present theme, and the menu it opens. */
export function ThemeMenu() {
  const { theme: texts } = useTexts().page;
  const theme = useTheme();
  const { section } = usePlace();
  /** The section it was opened in: another one, reached by Back, closes it. */
  const [openedIn, setOpenedIn] = useState<SectionName | null>(null);
  // For good: it does not open again on coming back.
  if (openedIn !== null && openedIn !== section) setOpenedIn(null);
  const PresentIcon = ICONS[theme];
  const name = texts.present(texts.names[theme]);
  return (
    <DropdownMenu open={openedIn === section} onOpenChange={(isOpen) => setOpenedIn(isOpen ? section : null)}>
      <DropdownMenuTrigger
        aria-label={name}
        title={name}
        className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-input bg-background hover:bg-muted"
      >
        <PresentIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={chooseTheme}
          onKeyDownCapture={(event) => {
            // Held down since the button, it would choose the first theme.
            if (event.key !== 'Enter' || !event.repeat) return;
            event.preventDefault();
            event.stopPropagation();
          }}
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
