import { useId, useRef, useState, type RefObject } from 'react';
import { isAiSystemName, type Declaration } from '@imprinta/core';
import { useTexts } from './language.ts';

const ORIGINS: readonly Declaration['origin'][] = ['generated', 'edited'];

/** What a person is declaring about one image, and what is wrong with it. */
export interface DeclarationForm {
  readonly origin: Declaration['origin'] | null;
  readonly aiSystem: string;
  readonly isOriginMissing: boolean;
  readonly isNameWrong: boolean;
  readonly firstOrigin: RefObject<HTMLInputElement | null>;
  readonly nameBox: RefObject<HTMLInputElement | null>;
  readonly setOrigin: (origin: Declaration['origin']) => void;
  readonly setAiSystem: (aiSystem: string) => void;
  /** The declaration, or null when something is missing or wrong: its field says so, and the first takes the focus. */
  readonly check: () => Declaration | null;
}

/** A form starts empty, and is about one image: another one needs another form. */
export function useDeclarationForm(): DeclarationForm {
  const firstOrigin = useRef<HTMLInputElement>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const [origin, setOrigin] = useState<Declaration['origin'] | null>(null);
  const [aiSystem, setAiSystem] = useState('');
  const [isOriginMissing, setIsOriginMissing] = useState(false);
  const [isNameWrong, setIsNameWrong] = useState(false);
  return {
    ...{ origin, aiSystem, isOriginMissing, isNameWrong, firstOrigin, nameBox },
    setOrigin: (value) => {
      setOrigin(value);
      setIsOriginMissing(false);
    },
    setAiSystem: (value) => {
      setAiSystem(value);
      setIsNameWrong(false);
    },
    check: () => {
      const isWrong = aiSystem !== '' && !isAiSystemName(aiSystem);
      setIsOriginMissing(origin === null);
      setIsNameWrong(isWrong);
      if (origin !== null && !isWrong) return { origin, aiSystem: aiSystem === '' ? null : aiSystem };
      (origin === null ? firstOrigin : nameBox).current?.focus();
      return null;
    },
  };
}

interface DeclarationFieldsProps {
  readonly form: DeclarationForm;
  /** Whether nothing can be changed for now. */
  readonly isLocked?: boolean;
  readonly onChange?: () => void;
}

/** The origin and the AI system. As high as their text asks for: it is smaller in the details of an image. */
export function DeclarationFields({ form, isLocked = false, onChange }: DeclarationFieldsProps) {
  const texts = useTexts();
  const { declare } = texts.page;
  const id = useId();
  const { origin, aiSystem, isOriginMissing, isNameWrong, firstOrigin, nameBox, setOrigin, setAiSystem } = form;
  return (
    <>
      <fieldset
        role="radiogroup"
        aria-labelledby={`${id}legend`}
        aria-required="true"
        aria-invalid={isOriginMissing}
        aria-describedby={isOriginMissing ? `${id}origin` : undefined}
      >
        <legend id={`${id}legend`} className="font-medium">{declare.origin}</legend>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {ORIGINS.map((value, index) => (
            <label key={value} className="flex min-h-[2.5em] cursor-pointer items-center gap-2">
              <input
                ref={index === 0 ? firstOrigin : undefined}
                type="radio"
                name={`${id}origin`}
                checked={origin === value}
                aria-disabled={isLocked}
                aria-describedby={isOriginMissing ? `${id}origin` : undefined}
                onChange={() => {
                  if (isLocked) return;
                  setOrigin(value);
                  onChange?.();
                }}
                className="size-4 cursor-pointer accent-primary"
              />
              {texts.statuses[value]}
            </label>
          ))}
        </div>
        {isOriginMissing && <FieldError id={`${id}origin`} text={declare.originNeeded} />}
      </fieldset>

      <div className="w-full sm:max-w-sm">
        <label htmlFor={`${id}name`} className="font-medium">
          {declare.aiSystem}
        </label>
        <input
          ref={nameBox}
          id={`${id}name`}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={aiSystem}
          readOnly={isLocked}
          aria-invalid={isNameWrong}
          aria-describedby={isNameWrong ? `${id}nameError` : undefined}
          onChange={({ target }) => {
            setAiSystem(target.value);
            onChange?.();
          }}
          className="mt-1 block h-[2.5em] w-full rounded-lg border border-input bg-background px-3 aria-invalid:border-error"
        />
        {isNameWrong && <FieldError id={`${id}nameError`} text={declare.badAiSystem} />}
      </div>
    </>
  );
}

function FieldError({ id, text }: { readonly id: string; readonly text: string }) {
  return (
    <p id={id} className="mt-1 font-medium text-error">
      {text}
    </p>
  );
}
