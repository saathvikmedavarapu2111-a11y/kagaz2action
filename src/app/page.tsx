import { HomeClient } from "@/components/HomeClient";

export default function HomePage() {
  const key = process.env.SARVAM_API_KEY?.trim();
  const apiConfigured = Boolean(
    key && key !== "your_sarvam_api_subscription_key_here"
  );

  return <HomeClient apiConfigured={apiConfigured} />;
}
