/**
 * Travel budget estimate — mirrors backend/app/services/travel.py::estimate_budget
 * so users can edit the assumptions and see the effect immediately.
 * All values are planning estimates, never live fares or prices.
 */
export function estimateBudget(distanceKm, durationMin, mode, travellers, a) {
  const meals = Math.max(1, Math.round(durationMin / 240));
  const items = [];
  if (mode === 'road') {
    const fuel = (distanceKm / a.car_km_per_litre) * a.fuel_price_per_litre;
    items.push({ label: 'Fuel (one car)', amount: Math.round(fuel), basis: `${distanceKm} km ÷ ${a.car_km_per_litre} km/L × ₹${a.fuel_price_per_litre}/L` });
    items.push({ label: 'Tolls', amount: Math.round(distanceKm * a.toll_per_km), basis: `₹${a.toll_per_km}/km (varies by highway)` });
  } else if (mode === 'train') {
    items.push({ label: 'Train fares', amount: Math.round(distanceKm * a.train_fare_per_km * travellers), basis: `₹${a.train_fare_per_km}/km × ${travellers} traveller(s)` });
  } else {
    const fare = Math.max(a.flight_min_fare, distanceKm * a.flight_fare_per_km);
    items.push({ label: 'Air fares', amount: Math.round(fare * travellers), basis: `max(₹${a.flight_min_fare}, ₹${a.flight_fare_per_km}/km) × ${travellers}` });
  }
  items.push({ label: 'Food on the way', amount: Math.round(meals * a.food_per_traveller_per_4h * travellers), basis: `${meals} meal stop(s) × ₹${a.food_per_traveller_per_4h} × ${travellers}` });
  const total = items.reduce((s, i) => s + i.amount, 0);
  return { items, total, perPerson: Math.round(total / Math.max(1, travellers)) };
}

export const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
