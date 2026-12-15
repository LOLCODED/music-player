import React from "react";
import type { LucideIcon } from "lucide-react";

interface ChoiceOptionProps {
  label: string;
  hint: string;
  selected: boolean;
  onSelect: () => void;
  aside?: React.ReactNode;
  Icon?: LucideIcon;
  disabled?: boolean;
}

/** One answer in a radio group of bordered cards; wrap them in .choice-list[role=radiogroup]. */
const ChoiceOption: React.FC<ChoiceOptionProps> = ({ label, hint, selected, onSelect, aside, Icon, disabled }) => (
  <button
    role="radio"
    aria-checked={selected}
    className={`choice-option${selected ? " is-selected" : ""}`}
    onClick={onSelect}
    disabled={disabled}
  >
    {Icon && <Icon size={18} className="choice-option-icon" aria-hidden="true" />}
    <span className="choice-option-text">
      <span className="choice-option-label">{label}</span>
      <span className="choice-option-hint">{hint}</span>
    </span>
    {aside !== undefined && <span className="choice-option-aside">{aside}</span>}
  </button>
);

export default ChoiceOption;
