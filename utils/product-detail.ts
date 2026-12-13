export function visibleProductDetail(value: string | null | undefined) {
  const detail = value?.trim();
  if (!detail || /^(?:por definir|sin definir|por confirmar|n\/?a|sin descripci[oó]n)\.?$/i.test(detail)) return "";
  return detail;
}
