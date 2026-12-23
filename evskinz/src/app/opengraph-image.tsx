import { ImageResponse } from "next/og";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "EVSkinz. Electrify Your Ride.";
export default function Og() { return new ImageResponse(<div style={{ width: "100%", height: "100%", background: "#080808", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "center", padding: 90 }}><div style={{ display: "flex", alignItems: "center", fontSize: 150, fontWeight: 800 }}><span>EV</span><svg width="100" height="143" viewBox="0 0 14 20"><path fill="#FFE500" d="M9 0 0 11h5.2L3 20 14 7.5H7.6z" /></svg><span style={{ color: "#FFE500" }}>SKINZ</span></div><div style={{ fontSize: 48, marginTop: 20 }}>Electrify Your Ride.</div></div>, size); }
