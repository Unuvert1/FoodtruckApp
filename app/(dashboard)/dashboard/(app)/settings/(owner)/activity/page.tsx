import { getActivity, requireTruckAccess } from "@/lib/tenant";
import { ActivityLog } from "@/components/dashboard/settings/activity-log";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { truck } = await requireTruckAccess();
  const entries = await getActivity(truck.id);

  return <ActivityLog entries={entries} timeZone={truck.timezone} />;
}
