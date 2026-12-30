import { redirect } from "next/navigation";

export default function InstallmentsRedirectPage() {
  redirect("/money?tab=installments");
}
