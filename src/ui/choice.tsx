interface Props<Value extends string> {
  legend: string;
  /** Groups the radio buttons, so it must be unique on the page. */
  name: string;
  options: readonly { value: Value; label: string }[];
  /** Null before anything is chosen. */
  value: Value | null;
  onChange: (value: Value) => void;
}

/** A row of options, to choose one of. */
export function Choice<Value extends string>(props: Props<Value>) {
  const { legend, name, options, value, onChange } = props;
  return (
    <fieldset class="segmented">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
