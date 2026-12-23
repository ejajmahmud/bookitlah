import crypto from "node:crypto";
import { BookingError, cancelBooking, createBooking, MAX_ADVANCE_DAYS, type NewBooking } from "@/lib/booking";
import { q } from "@/lib/db";
import { addDays, isDate, myNow } from "@/lib/util";

export const MIN_SERIES_WEEKS = 2;
export const MAX_SERIES_WEEKS = 12;

export type SkipReason = "SLOT_TAKEN" | "CLOSED";

export interface NewSeries extends Omit<NewBooking, "source"> {
  /** How many weekly bookings to make, counting the first one. */
  weeks: number;
}

export interface SeriesResult {
  seriesId: string;
  created: any[];
  skipped: { date: string; reason: SkipReason }[];
}

/** The dates of a weekly series, first one included. */
export function seriesDates(date: string, weeks: number) {
  return Array.from({ length: weeks }, (_, i) => addDays(date, i * 7));
}

/** The longest weekly series that still fits inside the booking window when it starts on this date. */
export function maxWeeksFrom(date: string, today: string = myNow().date) {
  const last = addDays(today, MAX_ADVANCE_DAYS);
  let n = 0;
  while (n < MAX_SERIES_WEEKS && addDays(date, n * 7) <= last) n++;
  return n;
}

/**
 * Book the same weekday and time for a number of weeks at the counter.
 * Each week goes through createBooking, so slot locking is exactly the same as a single booking.
 * A later week that is full or closed is skipped and reported. If the first week fails nothing is created.
 */
export async function createSeries(input: NewSeries): Promise<SeriesResult> {
  const { weeks, ...base } = input;
  if (!Number.isInteger(weeks) || weeks < MIN_SERIES_WEEKS || weeks > MAX_SERIES_WEEKS) throw new BookingError("INVALID");
  if (!isDate(base.date)) throw new BookingError("INVALID");
  const dates = seriesDates(base.date, weeks);
  // Refuse up front, before anything is booked, when the last week is past the booking window.
  if (dates[dates.length - 1] > addDays(myNow().date, MAX_ADVANCE_DAYS)) throw new BookingError("INVALID");

  const seriesId = crypto.randomUUID();
  const created: any[] = [];
  const skipped: SeriesResult["skipped"] = [];
  let firstCustomerId: string | null = null;
  let firstResourceId: string | null = null;

  for (const date of dates) {
    const first = created.length === 0 && skipped.length === 0;
    let made: Awaited<ReturnType<typeof createBooking>> | null = null;
    try {
      if (first || base.resourceId || !firstResourceId) {
        made = await createBooking({ ...base, date, source: "counter" });
      } else {
        // Regulars like the same court every week. Fall back to any free one when it is taken.
        try {
          made = await createBooking({ ...base, date, resourceId: firstResourceId, source: "counter" });
        } catch (e) {
          if (!(e instanceof BookingError) || (e.code !== "SLOT_TAKEN" && e.code !== "NOT_FOUND")) throw e;
          made = await createBooking({ ...base, date, source: "counter" });
        }
      }
    } catch (e) {
      // The first week failing rethrows: nothing has been created yet.
      if (!first && e instanceof BookingError && (e.code === "SLOT_TAKEN" || e.code === "CLOSED")) {
        skipped.push({ date, reason: e.code });
        continue;
      }
      throw e;
    }

    if (first) {
      firstCustomerId = made.customer.id;
      firstResourceId = made.resource.id;
    }
    // A customer saved without a phone or email cannot be matched by createBooking,
    // so later weeks would each get a new customer record. Keep the whole series on the first one.
    const customerId = firstCustomerId ?? made.customer.id;
    const rows = await q<any>("UPDATE bookings SET series_id = $2, customer_id = $3 WHERE id = $1 RETURNING *", [made.booking.id, seriesId, customerId]);
    if (made.customer.id !== customerId) {
      await q(
        `DELETE FROM customers WHERE id = $1 AND business_id = $2 AND phone = '' AND email = ''
           AND NOT EXISTS (SELECT 1 FROM bookings WHERE customer_id = $1)`,
        [made.customer.id, base.business.id]
      );
    }
    created.push(rows[0] ?? { ...made.booking, series_id: seriesId, customer_id: customerId });
  }
  return { seriesId, created, skipped };
}

/**
 * Cancel every booking of a series that is still to come, from a date onward, and free the slots.
 * Only bookings at the given outlets are touched, which keeps one business away from another's series.
 * Returns the cancelled bookings.
 */
export async function cancelSeriesBookings(outletIds: string[], seriesId: string, fromDate: string) {
  if (!seriesId || !outletIds.length || !isDate(fromDate)) return [];
  const today = myNow().date;
  const from = fromDate > today ? fromDate : today;
  const rows = await q<{ id: string }>(
    `SELECT id FROM bookings WHERE series_id = $1 AND outlet_id = ANY($2) AND date >= $3
       AND status IN ('pending','confirmed') ORDER BY date, start_min`,
    [seriesId, outletIds, from]
  );
  const cancelled: any[] = [];
  for (const r of rows) {
    const b = await cancelBooking(r.id);
    if (b) cancelled.push(b);
  }
  return cancelled;
}

/** Same as cancelSeriesBookings, returning how many bookings were cancelled. */
export async function cancelSeries(outletIds: string[], seriesId: string, fromDate: string) {
  return (await cancelSeriesBookings(outletIds, seriesId, fromDate)).length;
}
