/**
 * The upcoming.json contract, shared by scripts/build-data.ts (which writes it) and the site (which reads it).
 * This file has no imports, so Node can run it straight from the script.
 */

export interface UpcomingFileCompetitor {
  userId: number;
  wcaId: string | null;
  name: string;
  /** Registered events. */
  eventIds: string[];
}

/** `P` lets the site store its richer competitor (with a person key) in the same shape. */
export interface UpcomingFileCompetition<P = UpcomingFileCompetitor> {
  id: string;
  name: string;
  city: string;
  countryIso2: string;
  startDate: string;
  endDate: string;
  eventIds: string[];
  competitorLimit: number | null;
  /** Where live results are entered: WCA Live, the WCA website ("internal"), elsewhere, or unknown. */
  scoretaking: "wca_live" | "internal" | "external" | null;
  /** Only competitors from `country`, by name. */
  competitors: P[];
}

export interface UpcomingFile<P = UpcomingFileCompetitor> {
  generatedAt: string;
  country: string;
  /** Competitions scanned. */
  scanned: number;
  /** Registration lists that could not be read. */
  failed: number;
  /** Only competitions with at least one competitor from `country`. */
  competitions: UpcomingFileCompetition<P>[];
}

/** One entry of GET /api/v1/competitions/{id}/registrations (accepted registrations only). */
export interface WcaRegistration {
  user_id: number;
  user?: { wca_id: string | null; name: string; country_iso2?: string };
  competing?: { event_ids?: string[] };
}

/** The registrations of competitors from one country. */
export function registrantsFrom(registrations: WcaRegistration[], country: string): UpcomingFileCompetitor[] {
  return registrations.flatMap((r) =>
    r.user?.country_iso2 === country
      ? [{ userId: r.user_id, wcaId: r.user.wca_id ?? null, name: r.user.name, eventIds: r.competing?.event_ids ?? [] }]
      : [],
  );
}
