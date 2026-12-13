import type { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY;

  return {
    ...config,
    name: config.name ?? "kaeribin",
    slug: config.slug ?? "mobile",
    plugins: [
      ...(config.plugins ?? []),
      [
        "expo-location",
        { locationWhenInUsePermission: "kaeribin records where each handover scan happens." },
      ],
      [
        "react-native-maps",
        {
          ...(androidGoogleMapsApiKey ? { androidGoogleMapsApiKey } : {}),
          ...(iosGoogleMapsApiKey ? { iosGoogleMapsApiKey } : {}),
        },
      ],
    ],
    extra: {
      ...config.extra,
      googleMapsIosConfigured: Boolean(iosGoogleMapsApiKey),
    },
  };
};
