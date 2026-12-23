import { jsonLdString, type JsonLdVenue, venueJsonLd } from "@/lib/jsonld";
import { appUrl } from "@/lib/util";

/** Structured data so search engines can show the venue's address, hours, prices and rating. */
export function VenueJsonLd({ venue }: { venue: JsonLdVenue }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(venueJsonLd(venue, appUrl())) }} />;
}
