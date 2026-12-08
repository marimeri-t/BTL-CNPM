import { ChevronDown } from 'lucide-react';

export function Field({
  label,
  value,
  placeholder,
  type = 'text',
  icon,
  options,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  type?: string;
  icon?: React.ReactNode;
  options?: string[];
}) {
  return (
    <label className="form-field">
      <span>{label}</span>
      <div className="field-control">
        {icon}
        {options ? (
          <select defaultValue={value ?? options[0]}>
            {options.map((option) => <option key={option}>{option}</option>)}
          </select>
        ) : (
          <input type={type} defaultValue={value} placeholder={placeholder} />
        )}
        {options && <ChevronDown size={16} className="field-chevron" />}
      </div>
    </label>
  );
}
