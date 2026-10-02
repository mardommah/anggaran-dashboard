export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n || 0);

export function dateTime(value: string) {
  const normalized = value.includes(" ") ? value.replace(" ", "T") : value;
  const date = new Date(/[zZ]$|[+-]\d{2}:\d{2}$/.test(normalized) ? normalized : normalized + "Z");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("id-ID", {
    timeZone: "Asia/Makassar",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
