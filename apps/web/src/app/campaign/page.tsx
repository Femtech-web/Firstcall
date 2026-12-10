import { redirect } from "next/navigation";
import { DEMO_TREASURY } from "@/lib/campaign";

// The demo campaign's console.
export default function CampaignIndex() {
  redirect(`/campaign/${DEMO_TREASURY}`);
}
