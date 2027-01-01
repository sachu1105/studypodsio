import { AdminTabs } from "@/components/admin/tabs";

const tabs = [
  { href: "/admin/settings", label: "Announcement & dates" },
  { href: "/admin/home", label: "Home page" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/policies", label: "Policies" },
  { href: "/admin/usage", label: "Usage" },
  { href: "/admin/activity", label: "Activity log" },
];

/** Everything about the site itself rather than its study content, behind one "Settings" in the menu. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AdminTabs label="Settings" tabs={tabs} />
      {children}
    </>
  );
}
