import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import DriverDashboard from "@/components/DriverDashboard";

export default async function DriverPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/");
  }
  if (user.role === "ADMIN") {
    redirect("/admin");
  }

  return <DriverDashboard currentUser={user} />;
}
