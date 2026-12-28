import type { ReactNode } from "react";

type ChoiceProps<T extends string> = {
  legend: string;
  name: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  swatch?: (id: T) => ReactNode;
};

export function Choice<T extends string>({ legend, name, options, value, onChange, swatch }: ChoiceProps<T>) {
  return (
    <fieldset className={`choice choice-${name}`}>
      <legend>{legend}</legend>
      <div className="options">
        {options.map((o) => (
          <label key={o.id} className="option">
            <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
            {swatch?.(o.id)}
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
