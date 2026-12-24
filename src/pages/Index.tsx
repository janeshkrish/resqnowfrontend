import { SiteHome } from "@/company/pages";
import { useIsPhone } from "@/hooks/use-mobile";
import { HOME_HEADER_HEIGHT } from "@/components/home/HomeGlassHeader";
import { HomeBanners, HomeSearch } from "@/components/home/HomeTop";
import HomeServices from "@/components/home/HomeServices";
import FuelPricesCard from "@/components/home/FuelPricesCard";
import { GarageCard, OffersRail, PartnerCard, ReviewsRail } from "@/components/home/HomeCards";
import VehicleShowcase from "@/components/home/VehicleShowcase";
import LiveNetwork from "@/components/home/LiveNetwork";
import ActiveRequestCard from "@/components/home/ActiveRequestCard";
import { ThozhanHomeCard } from "@/components/voice/ThozhanEntry";
import { AppUpdateBanner } from "@/components/AppUpdateBanner";

const MobileDashboard = () => (
  <div className="rq-home relative min-h-screen" style={{ paddingTop: HOME_HEADER_HEIGHT }}>
    {/* Brand colour under the floating glass header (rendered by MobileAppHeader). */}
    <div aria-hidden="true" className="rq-home-backdrop" />

    <div className="rq-home-stack">
      <AppUpdateBanner />
      <HomeSearch />
      <ActiveRequestCard />
      <ThozhanHomeCard />
      <HomeBanners />
      <HomeServices />
      <FuelPricesCard />
      <GarageCard />
      <OffersRail />
      <VehicleShowcase />
      <LiveNetwork />
      <ReviewsRail />
      <PartnerCard />
    </div>
  </div>
);

/** The app's home on a phone, the company website's home on a computer. */
const Index = () => (useIsPhone() ? <MobileDashboard /> : <SiteHome />);

export default Index;
