export const formatEuro = (value: number) => {
  if (value === 0) return '-';
  const sign = value < 0 ? '-' : '';
  const absoluteValue = Math.abs(value);
  if (absoluteValue >= 1000) {
    const val = absoluteValue / 1000;
    const str = val.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return `${sign}€ ${str}k`;
  }
  return `${sign}€ ${absoluteValue.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};
