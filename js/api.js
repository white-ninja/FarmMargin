export async function fetchExchangeRate(currency = "USD") {
  const response = await fetch(`https://api.frankfurter.dev/v2/rate/${encodeURIComponent(currency.toLowerCase())}/ngn`);
  if (!response.ok) throw new Error("Exchange rate request failed");
  const data = await response.json();
  const rate = data?.rate;
  if (!rate) throw new Error("No NGN reference rate is available for this currency");
  return { rate, date: data.date, base: currency };
}

export async function fetchWorldBankIndicators() {
  const indicators = [
    ["AG.YLD.CREL.KG", "Cereal yield"],
    ["NV.AGR.TOTL.ZS", "Agriculture value added"],
  ];
  const results = await Promise.all(indicators.map(async ([code, label]) => {
    try {
      const response = await fetch(`https://api.worldbank.org/v2/country/NGA/indicator/${code}?format=json&per_page=1&mrnev=1`);
      if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
      const data = await response.json();
      const record = data?.[1]?.[0];
      return record?.value == null
        ? { label, value: null, year: null }
        : { label, value: record.value, year: record.date };
    } catch (error) {
      // Keep one indicator's network failure from hiding other successful results.
      const message = error instanceof Error ? error.message : "Request failed";
      return { label, value: null, year: null, error: `Unable to retrieve data: ${message}` };
    }
  }));
  return results;
}
