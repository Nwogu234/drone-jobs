"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_MARKET, MARKET_LIST, MARKETS, type MarketCode } from "@/config/markets";

const STORAGE_KEY = "dj-country";

/** The visitor's market: the one they picked before, else their browser's region. */
function detectMarket(): MarketCode | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && saved in MARKETS) return saved as MarketCode;
  } catch {
    // Storage can be unavailable in private windows.
  }
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const locale of locales) {
    const region = locale?.split("-")[1]?.toUpperCase();
    if (!region) continue;
    const match = MARKET_LIST.find((m) => m.localeRegions.includes(region));
    if (match) return match.code;
  }
  return null;
}

interface HomeCountryState {
  country: MarketCode;
  setCountry: (code: MarketCode) => void;
  /** Name of a country outside the launch markets, when the visitor picked one. */
  otherName: string | null;
  setOtherName: (name: string | null) => void;
}

const HomeCountryContext = createContext<HomeCountryState | null>(null);

/** Shares the visitor's country between the hero form, the trust strip and the price table. */
export function HomeCountryProvider({ children }: { children: ReactNode }) {
  const [country, setCountryState] = useState<MarketCode>(DEFAULT_MARKET);
  const [otherName, setOtherName] = useState<string | null>(null);

  useEffect(() => {
    const detected = detectMarket();
    if (detected) setCountryState(detected);
  }, []);

  function setCountry(code: MarketCode) {
    setCountryState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Ignore storage failures.
    }
  }

  return (
    <HomeCountryContext.Provider value={{ country, setCountry, otherName, setOtherName }}>
      {children}
    </HomeCountryContext.Provider>
  );
}

export function useHomeCountry(): HomeCountryState {
  const value = useContext(HomeCountryContext);
  if (!value) throw new Error("useHomeCountry needs HomeCountryProvider");
  return value;
}
