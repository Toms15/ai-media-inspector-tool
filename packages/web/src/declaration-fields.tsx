import { useId, useRef, useState, type RefObject } from 'react';
import { isAiSystemName, type Declaration } from '@imprinta/core';
import { useTexts } from './language.ts';
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet, FieldTitle } from './ui/field.tsx';
import { Input } from './ui/input.tsx';
import { RadioGroup, RadioGroupItem } from './ui/radio-group.tsx';

const ORIGINS: readonly Declaration['origin'][] = ['generated', 'edited'];

/** What a person is declaring about one image, and what is wrong with it. */
export interface DeclarationForm {
  readonly origin: Declaration['origin'] | null;
  readonly aiSystem: string;
  readonly isOriginMissing: boolean;
  readonly isNameWrong: boolean;
  readonly firstOrigin: RefObject<HTMLElement | null>;
  readonly nameBox: RefObject<HTMLInputElement | null>;
  readonly setOrigin: (origin: Declaration['origin']) => void;
  readonly setAiSystem: (aiSystem: string) => void;
  /** The declaration, or null when something is missing or wrong: its field says so, and the first takes the focus. */
  readonly check: () => Declaration | null;
}

/** A form starts empty, and is about one image: another one needs another form. */
export function useDeclarationForm(): DeclarationForm {
  const firstOrigin = useRef<HTMLElement>(null);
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

/** The origin and the AI system. */
export function DeclarationFields({ form, isLocked = false, onChange }: DeclarationFieldsProps) {
  const texts = useTexts();
  const { declare } = texts.page;
  const id = useId();
  const { origin, aiSystem, isOriginMissing, isNameWrong, firstOrigin, nameBox, setOrigin, setAiSystem } = form;
  const originError = isOriginMissing ? `${id}originError` : undefined;
  const nameError = isNameWrong ? `${id}nameError` : undefined;
  return (
    <FieldGroup className="sm:max-w-md">
      {/* The group that has the name is the one of the radios. */}
      <FieldSet role="none">
        <FieldLegend id={`${id}legend`}>{declare.origin}</FieldLegend>
        <RadioGroup
          aria-labelledby={`${id}legend`}
          aria-invalid={isOriginMissing}
          aria-describedby={originError}
          required
          readOnly={isLocked}
          value={origin}
          onValueChange={(value) => {
            if (value === null) return;
            setOrigin(value);
            onChange?.();
          }}
          className="sm:grid-cols-2"
        >
          {ORIGINS.map((value, index) => (
            <FieldLabel key={value} htmlFor={`${id}${value}`}>
              <Field orientation="horizontal" data-invalid={isOriginMissing}>
                <RadioGroupItem
                  ref={index === 0 ? firstOrigin : undefined}
                  id={`${id}${value}`}
                  value={value}
                  aria-invalid={isOriginMissing}
                  aria-describedby={originError}
                />
                <FieldTitle>{texts.statuses[value]}</FieldTitle>
              </Field>
            </FieldLabel>
          ))}
        </RadioGroup>
        {isOriginMissing && <FieldError id={originError}>{declare.originNeeded}</FieldError>}
      </FieldSet>

      <Field data-invalid={isNameWrong}>
        <FieldLabel htmlFor={`${id}name`}>{declare.aiSystem}</FieldLabel>
        <Input
          ref={nameBox}
          id={`${id}name`}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={aiSystem}
          readOnly={isLocked}
          aria-invalid={isNameWrong}
          aria-describedby={nameError}
          onChange={({ target }) => {
            setAiSystem(target.value);
            onChange?.();
          }}
        />
        {isNameWrong && <FieldError id={nameError}>{declare.badAiSystem}</FieldError>}
      </Field>
    </FieldGroup>
  );
}
