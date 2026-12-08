import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import AdminDashboard from "@/components/AdminDashboard";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/");
  }
  if (user.role !== "ADMIN") {
    redirect("/driver");
  }

  return <AdminDashboard currentUser={user} />;
}
