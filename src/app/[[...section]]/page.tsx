import { Workspace } from "@/components/workspace";
import { workspace } from "@/lib/data";
import { notFound, redirect } from "next/navigation";
export const dynamic = "force-dynamic";
const routes = [
  "",
  "dashboard",
  "children",
  "waitlists",
  "offers",
  "offers/compare",
  "calendar",
  "circles",
  "swaps",
  "credits",
  "messages",
  "notifications",
  "settings",
  "provider",
  "provider/applications",
  "provider/waitlist",
  "provider/offers",
  "provider/availability",
  "provider/settings",
  "admin",
  "admin/users",
  "admin/providers",
  "admin/reports",
  "admin/disputes",
  "admin/audit-log",
  "onboarding",
  "login",
  "register",
];
export default async function Page({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section = [] } = await params;
  const path = section.join("/");
  if (path === "login" || path === "register") {
    const { AuthPage } = await import("@/components/auth-page");
    return <AuthPage register={path === "register"} />;
  }
  if (
    !routes.includes(path) &&
    !(
      section.length === 2 &&
      ["children", "waitlists", "offers", "circles", "swaps"].includes(
        section[0],
      ) &&
      section[1] !== "compare"
    ) &&
    !(
      section.length === 3 &&
      section[0] === "circles" &&
      section[2] === "members"
    )
  )
    notFound();
  if (path.startsWith("provider") || path.startsWith("admin")) {
    const { Portal } = await import("@/components/portal");
    return <Portal path={path} />;
  }
  if (path === "onboarding") {
    const { Onboard } = await import("@/components/onboard");
    return <Onboard />;
  }
  const data = await workspace();
  if (!data) {
    const { getAuth } = await import("@/lib/auth");
    const { headers } = await import("next/headers");
    if (await getAuth().api.getSession({ headers: await headers() }))
      redirect("/onboarding");
    redirect("/login");
  }
  return <Workspace data={data} path={path || "dashboard"} />;
}
