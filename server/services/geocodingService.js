/**
 * Reverse-geocodes coordinates to a city name using Nominatim (OpenStreetMap).
 * Nominatim's usage policy requires a descriptive User-Agent and no more
 * than ~1 request/second — fine for single-report uploads, but don't batch
 * this in a tight loop without adding delay/caching if that ever comes up
 * (e.g. bulk re-geocoding in an admin tool).
 */

export async function getCityFromCoordinates(latitude, longitude) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&accept-language=en`;

    const response = await fetch(url, {
      headers: {
        "User-Agent": "SmartWasteManagementSystem/1.0 (student project)",
        "Accept-Language": "en",
      },
    });

    if (!response.ok) {
      console.warn("Geocoding request failed:", response.status);
      return "Unknown";
    }

    const data = await response.json();
    const address = data.address || {};

    const city =
      address.city ||
      address.town ||
      address.village ||
      address.county ||
      "Unknown";

    // Normalize Karachi to ensure consistent route filtering.
    const normalizedCity = city.trim();

    if (
      normalizedCity.toLowerCase().includes("karachi") ||
      normalizedCity.includes("کراچی")
    ) {
    return "Karachi";
}

    return normalizedCity;

  } catch (err) {
    console.warn("Geocoding error:", err.message);
    return "Unknown";
  }
}