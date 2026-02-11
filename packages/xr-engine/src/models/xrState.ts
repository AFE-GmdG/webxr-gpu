type XRState = "loading" | "ready" | "enterXR" | "running" | "error";

export type StateChangeCallback = (state: XRState) => void;

export default XRState;
