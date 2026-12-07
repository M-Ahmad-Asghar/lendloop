export function toolRef(refNo: number): string {
  return `LL-${String(refNo).padStart(4, "0")}`;
}

/** First name only: we never expose surnames or emails to other users. */
export function firstNameFrom(identity: {
  givenName?: string;
  name?: string;
  email?: string;
}): string {
  const raw =
    identity.givenName?.trim() ||
    identity.name?.trim().split(/\s+/)[0] ||
    identity.email?.split("@")[0] ||
    "Neighbour";
  return raw.slice(0, 40);
}

export function cleanText(value: string): string {
  // Collapse whitespace; content is always rendered as text, never HTML.
  return value.replace(/\s+/g, " ").trim();
}
