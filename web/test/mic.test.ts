import { describe, expect, it } from "vitest";
import { detectDevice, micAdvice } from "../src/access/mic";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0 Mobile/15E148 Safari/604.1",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0",
  iphoneWebView: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  androidWebView: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0 Mobile Safari/537.36",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36",
  ipadSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

describe("microphone advice", () => {
  it("knows the device", () => {
    expect(detectDevice(UA.iphoneSafari, 5)).toEqual({ ios: true, android: false, inApp: false, browser: "Safari" });
    expect(detectDevice(UA.iphoneChrome, 5).browser).toBe("Chrome");
    expect(detectDevice(UA.iphoneInstagram, 5).inApp).toBe(true);
    expect(detectDevice(UA.iphoneWebView, 5).inApp).toBe(true);
    expect(detectDevice(UA.androidChrome, 5)).toEqual({ ios: false, android: true, inApp: false, browser: "Chrome" });
    expect(detectDevice(UA.androidWebView, 5).inApp).toBe(true);
    expect(detectDevice(UA.samsung, 5).browser).toBe("Samsung Internet");
    expect(detectDevice(UA.ipadSafari, 5).ios).toBe(true);
    expect(detectDevice(UA.iphoneSafari, 5, true).browser).toBe("Brave");
    expect(micAdvice("NotAllowedError", "denied", detectDevice(UA.iphoneSafari, 5, true))).toMatch(/Apps › Brave, turn Microphone on/);
    expect(detectDevice(UA.macChrome, 0)).toEqual({ ios: false, android: false, inApp: false, browser: "Chrome" });
  });
  it("names the place to tap", () => {
    expect(micAdvice("NotAllowedError", "denied", detectDevice(UA.iphoneSafari, 5))).toMatch(/Website Settings.*iPhone Settings › Apps › Safari/);
    expect(micAdvice("NotAllowedError", "denied", detectDevice(UA.iphoneChrome, 5))).toMatch(/Apps › Chrome, turn Microphone on/);
    expect(micAdvice("NotAllowedError", "prompt", detectDevice(UA.iphoneInstagram, 5))).toMatch(/built-in browser.*Safari/);
    expect(micAdvice("NotAllowedError", "denied", detectDevice(UA.androidChrome, 5))).toMatch(/Permissions › Microphone.*Android Settings › Apps › Chrome/);
    expect(micAdvice("NotAllowedError", "prompt", detectDevice(UA.androidChrome, 5))).toMatch(/^Press Start again.*If Chrome never asks/);
    expect(micAdvice("NotAllowedError", "denied", detectDevice(UA.macChrome, 0))).toMatch(/address bar/);
    expect(micAdvice("NotReadableError", "granted", detectDevice(UA.androidChrome, 5))).toMatch(/Another app/);
    expect(micAdvice("NotFoundError", "", detectDevice(UA.macChrome, 0))).toBe("No microphone found.");
    expect(micAdvice("TypeError", "", detectDevice(UA.macChrome, 0))).toBe("");
  });
});
