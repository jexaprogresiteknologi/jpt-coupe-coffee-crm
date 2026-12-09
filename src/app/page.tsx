import { MembershipProvider } from "@/components/MembershipModal";
import { MenuSection } from "@/components/MenuSection";
import { Footer, Hero, Membership, Visit } from "@/components/Sections";
import { MobileBar, Sidebar } from "@/components/SiteChrome";

export default function Home() {
  return (
    <MembershipProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <Sidebar />
        <div className="min-w-0">
          <MobileBar />
          <main>
            <Hero />
            <MenuSection />
            <Membership />
            <Visit />
          </main>
          <Footer />
        </div>
      </div>
    </MembershipProvider>
  );
}
