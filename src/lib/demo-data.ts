export type AreaKey = "delhi" | "north-maharashtra";
export type TrustState = "official" | "verified" | "unverified" | "stale" | "demo";
export type AlertCategory = "source" | "community";
export type ResourceKind = "water" | "cooling" | "shelter";

export type DemoAlert = {
  id: string;
  title: string;
  detail: string;
  area: string;
  category: AlertCategory;
  label: string;
  source: string;
  sourceUrl?: string;
  updatedAt: string;
  issuedAt: string;
  expiresAt: string;
  guidance: string;
  trust: TrustState;
};

export type DemoResource = {
  id: string;
  name: string;
  kind: ResourceKind;
  area: string;
  availability: "Available" | "Limited" | "Unavailable" | "Needs recheck";
  lastChecked: string;
  trust: TrustState;
  distanceKm?: number;
};

export type DemoArea = {
  label: string;
  region: string;
  introduction: string;
  metrics: { label: string; value: string; note: string; kind: "air" | "heat" | "reports" }[];
  monitoringTrend: number[];
  alerts: DemoAlert[];
  resources: DemoResource[];
  followUp: { title: string; detail: string; owner: string };
};

export const demoAreas: Record<AreaKey, DemoArea> = {
  delhi: {
    label: "South Delhi",
    region: "Delhi",
    introduction: "A local view of conditions and useful places nearby.",
    metrics: [
      { label: "Air quality", value: "164", note: "AQI sample · moderate band", kind: "air" },
      { label: "Temperature", value: "31°", note: "Forecast sample", kind: "heat" },
      { label: "Local reports", value: "1", note: "Sample report to review", kind: "reports" },
    ],
    monitoringTrend: [112, 124, 119, 137, 146, 164],
    alerts: [
      {
        id: "delhi-traffic-replay",
        title: "Traffic diversion near Lodhi Road",
        detail: "A replay fixture shows a short-term diversion. Follow directions from on-site officials.",
        area: "Lodhi Road · New Delhi",
        category: "source",
        label: "Traffic advisory",
        source: "Delhi Traffic Police · replay fixture",
        updatedAt: "16:20 IST · sample",
        issuedAt: "16:00 IST · sample",
        expiresAt: "19:00 IST · sample",
        guidance: "Follow directions from on-site officials. Recheck the advisory before travelling.",
        trust: "demo",
      },
      {
        id: "delhi-water-report",
        title: "Water pressure reported low near Saket Market",
        detail: "One sample community report is awaiting a local check. This is not a confirmed outage.",
        area: "Saket · New Delhi",
        category: "community",
        label: "Local report",
        source: "Community submission · demo",
        updatedAt: "15:48 IST · sample",
        issuedAt: "15:48 IST · sample",
        expiresAt: "Not set · awaiting verification",
        guidance: "This report is unverified and is not a confirmed outage. Check with the local provider before relying on it.",
        trust: "unverified",
      },
    ],
    resources: [
      {
        id: "delhi-water-point",
        name: "Saket community water point",
        kind: "water",
        area: "Near Community Centre",
        availability: "Available",
        lastChecked: "15:40 IST · sample",
        trust: "demo",
      },
      {
        id: "delhi-cooling-space",
        name: "South Ridge cooling room",
        kind: "cooling",
        area: "Entry through the public library",
        availability: "Needs recheck",
        lastChecked: "Yesterday · sample",
        trust: "stale",
      },
      {
        id: "delhi-shelter",
        name: "District support centre",
        kind: "shelter",
        area: "Facility details are illustrative",
        availability: "Limited",
        lastChecked: "14:05 IST · sample",
        trust: "demo",
      },
    ],
    followUp: {
      title: "Check the Saket water point",
      detail: "The resource record is past its sample verification window. A coordinator could request a caretaker check.",
      owner: "Suggested follow-up · demo only",
    },
  },
  "north-maharashtra": {
    label: "North Maharashtra",
    region: "Maharashtra",
    introduction: "A heat and water-supply scenario for local coordination.",
    metrics: [
      { label: "Air quality", value: "78", note: "AQI sample · satisfactory band", kind: "air" },
      { label: "Temperature", value: "40°", note: "Heat scenario sample", kind: "heat" },
      { label: "Local reports", value: "2", note: "Sample reports to review", kind: "reports" },
    ],
    monitoringTrend: [93, 88, 91, 86, 82, 78],
    alerts: [
      {
        id: "mh-heat-replay",
        title: "Heat advisory replay for the district",
        detail: "Use official heat-safety guidance and check resource availability before travelling.",
        area: "North Maharashtra · sample district",
        category: "source",
        label: "Heat advisory",
        source: "IMD · replay fixture",
        updatedAt: "13:10 IST · sample",
        issuedAt: "13:00 IST · sample",
        expiresAt: "18:00 IST · sample",
        guidance: "Use official heat-safety guidance and check resource availability before travelling.",
        trust: "demo",
      },
      {
        id: "mh-water-report",
        title: "Low water pressure reported near the bus stand",
        detail: "Two sample submissions may describe the same issue. A local verifier has not confirmed it.",
        area: "Market road · sample locality",
        category: "community",
        label: "Local reports",
        source: "Community submissions · demo",
        updatedAt: "12:32 IST · sample",
        issuedAt: "12:32 IST · sample",
        expiresAt: "Not set · awaiting verification",
        guidance: "Reports may describe the same issue. A local verifier has not confirmed it.",
        trust: "unverified",
      },
    ],
    resources: [
      {
        id: "mh-water-point",
        name: "Market road water point",
        kind: "water",
        area: "Near the bus stand",
        availability: "Needs recheck",
        lastChecked: "2 days ago · sample",
        trust: "stale",
      },
      {
        id: "mh-cooling-space",
        name: "Community cooling room",
        kind: "cooling",
        area: "Hours need local confirmation",
        availability: "Limited",
        lastChecked: "11:15 IST · sample",
        trust: "demo",
      },
      {
        id: "mh-shelter",
        name: "Taluka support centre",
        kind: "shelter",
        area: "Facility details are illustrative",
        availability: "Available",
        lastChecked: "10:50 IST · sample",
        trust: "demo",
      },
    ],
    followUp: {
      title: "Verify the market road water point",
      detail: "The sample record is stale and there are unverified reports nearby. Confirm availability before sharing it.",
      owner: "Suggested follow-up · demo only",
    },
  },
};
