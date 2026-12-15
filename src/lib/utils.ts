type ClassValue = string | number | false | null | undefined | ClassValue[] | { [key: string]: unknown };

/** Join conditional class names. Kept dependency-free for this project. */
export function cn(...inputs: ClassValue[]): string {
  const result: string[] = [];
  const visit = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === "string" || typeof value === "number") {
      result.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value === "object") {
      Object.entries(value).forEach(([key, enabled]) => {
        if (enabled) result.push(key);
      });
    }
  };
  inputs.forEach(visit);
  return result.join(" ");
}
