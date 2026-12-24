// The start and the end that the person types in #time-start and #time-end, on the pages that
// cut a video or a sound.
import { BadSetting } from "../errors";
import { t } from "../i18n";
import { parseTime } from "../settings";

/**
 * In seconds, null for an empty field. `example` is said when a time is not understood, `empty`
 * when both fields are empty and the tool needs one of them. The message is also under the fields.
 */
export function readTimes(example: string, empty?: string): { start: number | null; end: number | null } {
  const error = document.getElementById("time-error")!;
  const fields = ["time-start", "time-end"].map((id) => document.getElementById(id) as HTMLInputElement);
  const wrong = (field: HTMLInputElement, message: string) => {
    error.textContent = message;
    error.hidden = false;
    return new BadSetting(message, field);
  };
  error.hidden = true;
  const [start, end] = fields.map((field) => {
    try {
      return parseTime(field.value);
    } catch {
      throw wrong(field, example);
    }
  });
  if (empty && start === null && end === null) throw wrong(fields[0], empty);
  if (start !== null && end !== null && end <= start) throw wrong(fields[1], t("The end must come after the start."));
  return { start, end };
}
