import { Input } from '@/components/ui/input';
import type { ComponentProps } from 'react';

interface NumericInputProps extends Omit<
  ComponentProps<typeof Input>,
  'type' | 'inputMode' | 'onChange'
> {
  name: string;
  onValueChange: (name: string, value: string) => void;
}

function NumericInput({ name, onValueChange, ...props }: NumericInputProps) {
  return (
    <Input
      {...props}
      name={name}
      type="tel"
      inputMode="numeric"
      onChange={(e) => onValueChange(name, e.target.value.replace(/\D/g, ''))}
    />
  );
}

export default NumericInput;
