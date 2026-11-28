/**
 * Hand-worked fixtures. Arithmetic is written out so a reviewer can verify with a calculator.
 * Source: worked by hand on 2026-11-28 from the slab tables in packages/tax-rules (FY 2025-26 figures).
 */
export const handTax = {
  // Salaried, new regime, gross 18,00,000, no other income.
  // Taxable = 18,00,000 − 75,000 = 17,25,000
  // Slab: 4L×0 + 4L×5% (20,000) + 4L×10% (40,000) + 4L×15% (60,000) + 1,25,000×20% (25,000) = 1,45,000
  // Cess 4% = 5,800 → total 1,50,800
  new18L: { grossSalary: 18_00_000, taxable: 17_25_000, total: 1_50_800 },
  // Old regime, gross 18,00,000, 80C 1,50,000 (incl. principal 1,00,000 + other 50,000), self-occupied interest 2,50,000 → capped 2,00,000
  // Salary income = 18,00,000 − 50,000 = 17,50,000; HP = −2,00,000 → GTI 15,50,000; 80C 1,50,000 → taxable 14,00,000
  // Slab: 2.5L×5% (12,500) + 5L×20% (1,00,000) + 4L×30% (1,20,000) = 2,32,500; cess 9,300 → 2,41,800
  old18LWithHome: { grossSalary: 18_00_000, interest: 2_50_000, principal: 1_00_000, other80C: 50_000, taxable: 14_00_000, total: 2_41_800 },
  // Same person, new regime with self-occupied home: interest not deductible → same as new18L = 1,50,800
  new18LWithHome: { total: 1_50_800 },
  // New regime marginal relief: taxable 12,10,000 → slab 61,500; tax limited to 10,000 (income above 12L); cess 400 → 10,400
  newMarginal: { taxable: 12_10_000, total: 10_400 },
  // HRA (old): basic+DA 6,00,000; HRA received 2,40,000; rent 2,40,000; 50% city
  // min(2,40,000, 2,40,000 − 60,000 = 1,80,000, 3,00,000) = 1,80,000
  hra: { basicPlusDA: 6_00_000, hraReceived: 2_40_000, rent: 2_40_000, metro: true, exempt: 1_80_000 },
  // Let-out (old): rent 3,00,000, municipal 20,000 → NAV 2,80,000; 30% = 84,000; interest 5,00,000
  // HP = 2,80,000 − 84,000 − 5,00,000 = −3,04,000 → set-off 2,00,000, carry forward 1,04,000
  letOutOld: { rent: 3_00_000, municipal: 20_000, interest: 5_00_000, hp: -3_04_000, setOff: -2_00_000, carried: 1_04_000 },
};

export const handLoans = {
  // EMI on ₹10,00,000 at 12% p.a. (1%/month) for 12 months = 10,00,000 × 0.01 / (1 − 1.01^−12) = 88,848.79
  emi10L12pct12m: 88_848.79,
  // Zero rate: 12,00,000 / 24 = 50,000
  zeroRate: 50_000,
};
