import { HomeExperience } from "@/components/home/HomeExperience";
import { DistrictIndex } from "@/components/home/DistrictIndex";
import { Footer } from "@/components/Footer";
import { mapDistricts } from "@/lib/data";

export default function Home() {
  return (
    <>
      <HomeExperience districts={mapDistricts()} />
      <DistrictIndex />
      <Footer />
    </>
  );
}
