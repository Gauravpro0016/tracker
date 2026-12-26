import LandingPage from "@/components/landing/LandingPage";
import { getSiteUrl } from "@/lib/site-url";

export default function HomePage() {
  return <LandingPage siteUrl={getSiteUrl()} />;
}
