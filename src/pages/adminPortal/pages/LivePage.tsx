import { recordId } from "@/lib/recordId";
import { useSearchParams } from "react-router-dom";
import LiveRequestsBoard from "@/pages/adminExtended/monitor/LiveRequestsBoard";
import { usePortalHeader } from "../ui";

export default function LivePage() {
  usePortalHeader("Live requests", "Every live job, updated as it happens. Monitor opens one job with its live map.");
  const [params] = useSearchParams();
  const open = recordId(params.get("open"));
  return <LiveRequestsBoard key={open == null ? "all" : String(open)} initialOpenId={open} />;
}
