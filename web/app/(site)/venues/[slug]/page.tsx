import { redirect } from "next/navigation";

export default async function OldVenueLink({ params }: { params: Promise<{ slug: string }> }) {
  redirect(`/v/${(await params).slug}`);
}
