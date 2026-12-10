import { MembershipProvider } from "@/components/MembershipModal";
import { MenuSection } from "@/components/MenuSection";
import { Footer, Hero, Membership } from "@/components/Sections";
import { MobileBar, Sidebar } from "@/components/SiteChrome";

export default function Home() {
  return (
    <MembershipProvider>
      <MobileBar />
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <Sidebar />
        <main className="min-w-0">
          <Hero />
          <MenuSection />
          <Membership />
        </main>
      </div>
      {/* Outside the grid: full width, so the sidebar scrolls away before it. */}
      <Footer />
    </MembershipProvider>
  );
}
