import { redirect } from "next/navigation";

export default function GoalsCopilotRedirectPage() {
  redirect("/channel?tab=growth");
}
