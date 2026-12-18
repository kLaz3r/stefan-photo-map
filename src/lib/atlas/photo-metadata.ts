const MONTH_SEASONS = [
  "Winter",
  "Winter",
  "Spring",
  "Spring",
  "Spring",
  "Summer",
  "Summer",
  "Summer",
  "Autumn",
  "Autumn",
  "Autumn",
  "Winter",
];

function timeOfDayFor(date: string | null) {
  if (!date) return "Quiet";
  const match = date.match(/T(\d{2}):/);
  const hour = match ? Number(match[1]) : 12;
  if (hour < 5 || hour >= 21) return "Night";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

function seasonFor(date: string | null) {
  if (!date) return "";
  const month = Number(date.slice(5, 7));
  return MONTH_SEASONS[month - 1] ?? "";
}

export function fallbackPhotoTitle(date: string | null, dateLabel: string) {
  if (!date) return "Untitled Study";
  const season = seasonFor(date);
  const timeOfDay = timeOfDayFor(date);
  return `${season ? `${season} ` : ""}${timeOfDay} Study, ${dateLabel}`;
}

export function buildPhotoAlt(input: {
  title: string;
  date: string | null;
  dateLabel: string;
  camera: string | null;
  lens: string | null;
  includeDate?: boolean;
}) {
  const details: string[] = [];
  if (input.includeDate !== false && input.date) {
    details.push(input.dateLabel);
  }
  if (input.camera) details.push(input.camera);
  if (input.lens) details.push(input.lens);

  return `${input.title} — photograph by Stefan Nasturas${
    details.length > 0 ? ` (${details.join(", ")})` : ""
  }.`;
}
