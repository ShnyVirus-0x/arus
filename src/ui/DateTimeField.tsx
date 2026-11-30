import DateTimePicker from '@react-native-community/datetimepicker';

interface Props {
  value: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
  accessibilityLabel?: string;
}

/** Pemilih tanggal & jam ringkas bawaan iOS. Versi web: DateTimeField.web.tsx. */
export function DateTimeField({ value, onChange, maximumDate, accessibilityLabel }: Props) {
  return (
    <DateTimePicker
      value={value}
      mode="datetime"
      display="compact"
      locale="id-ID"
      maximumDate={maximumDate}
      onValueChange={(_, date) => onChange(date)}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
