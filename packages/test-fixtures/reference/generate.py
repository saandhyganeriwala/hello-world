#!/usr/bin/env python3
"""Independent reference fixtures. Decimal arithmetic, paise rounding, written from first principles."""
import json, math, os, datetime
from decimal import Decimal as D, getcontext, ROUND_HALF_UP, ROUND_CEILING
getcontext().prec = 50
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "generated")
os.makedirs(OUT, exist_ok=True)

def rnd(x):  # to integer paise, half away from zero (matches Math.round for positives)
    return int(D(x).quantize(D(1), rounding=ROUND_HALF_UP))

def emi_exact(P, i, n):
    P, i = D(P), D(i)
    if i == 0: return P / n
    return P * i / (1 - (1 + i) ** (-n))

def emi_paise_ceil_rupee(bal_paise, i, n):
    e = emi_exact(D(bal_paise) / 100, i, max(1, n))
    return int(e.to_integral_value(rounding=ROUND_CEILING)) * 100

def months_to_repay(bal, i, pay):
    bal, i, pay = D(bal), D(i), D(pay)
    if bal <= 0: return 0
    if i == 0: return int(math.ceil(float(bal / pay) - 1e-9))
    if pay <= bal * i: return None
    n = -(1 - bal * i / pay).ln() / (1 + i).ln()
    return int(math.ceil(float(n) - 1e-9))

def schedule(principal, annual, months, prepay=None, mode="reduce-tenure", resets=None, fee=0):
    i = D(annual) / 12
    bal = rnd(D(principal) * 100)
    emi = emi_paise_ceil_rupee(bal, i, months)
    first_emi = emi
    end = months
    tot_int = tot_pay = tot_pre = tot_fee = 0
    payoff = None
    prepay = prepay or {}
    resets = resets or {}
    m = 0
    while bal > 0 and m < 1000:
        m += 1
        if m in resets:
            i = D(resets[m]) / 12
            need = months_to_repay(D(bal) / 100, i, D(emi) / 100)
            end = m - 1 + need
        interest = rnd(D(bal) * i)
        pay = min(emi, bal + interest)
        bal = bal + interest - pay
        pre = rnd(D(prepay.get(m, 0)) * 100)
        f = 0
        if pre > 0:
            pre = min(pre, bal)
            f = rnd(D(pre) * D(fee))
            bal -= pre
            if bal > 0 and mode == "reduce-emi":
                emi = emi_paise_ceil_rupee(bal, i, max(1, end - m))
            elif bal > 0:
                end = m + months_to_repay(D(bal) / 100, i, D(emi) / 100)
        tot_int += interest; tot_pay += pay; tot_pre += pre; tot_fee += f
        if bal <= 0 and payoff is None: payoff = m
    return {"initialEmi": first_emi / 100, "totalInterest": tot_int / 100, "totalPayments": tot_pay / 100,
            "totalPrepaid": tot_pre / 100, "totalFees": tot_fee / 100, "payoffMonth": payoff, "finalEmi": emi / 100}

loans = []
cases = [
    dict(name="10L @12% 12m", principal=1000000, annual="0.12", months=12),
    dict(name="50L @8.5% 180m", principal=5000000, annual="0.085", months=180),
    dict(name="64L @8.5% 240m", principal=6400000, annual="0.085", months=240),
    dict(name="zero rate 12L 24m", principal=1200000, annual="0", months=24),
    dict(name="50L 8.5% 180m prepay 5L m1 reduce tenure", principal=5000000, annual="0.085", months=180, prepay={1: 500000}),
    dict(name="50L 8.5% 180m prepay 5L m1 reduce emi", principal=5000000, annual="0.085", months=180, prepay={1: 500000}, mode="reduce-emi"),
    dict(name="50L 8.5% 180m reset to 10.5% m25 tenure", principal=5000000, annual="0.085", months=180, resets={25: "0.105"}),
    dict(name="30L 9% 120m prepay 2L m12 fee 2%", principal=3000000, annual="0.09", months=120, prepay={12: 200000}, fee="0.02"),
]
for c in cases:
    r = schedule(c["principal"], c["annual"], c["months"], c.get("prepay"), c.get("mode", "reduce-tenure"), c.get("resets"), c.get("fee", 0))
    spec = {"principal": c["principal"], "annualRate": float(c["annual"]), "months": c["months"]}
    if c.get("prepay"): spec["prepayments"] = [{"month": k, "amount": v} for k, v in c["prepay"].items()]
    if c.get("mode"): spec["prepayMode"] = c["mode"]
    if c.get("resets"): spec["rateChanges"] = [{"month": k, "annualRate": float(v)} for k, v in c["resets"].items()]; spec["maxMonths"] = 360
    if c.get("fee"): spec["prepaymentFeeRate"] = float(c["fee"])
    loans.append({"name": c["name"], "spec": spec, "expected": r, "emiExact": float(emi_exact(c["principal"], D(c["annual"]) / 12, c["months"]))})

# ---------------- Tax reference (independent, explicit if/else) ----------------
def slab_new(t):
    bands = [(400000, 0), (800000, .05), (1200000, .10), (1600000, .15), (2000000, .20), (2400000, .25), (10**12, .30)]
    tax, lo = D(0), 0
    for hi, rate in bands:
        if t > lo: tax += (min(t, hi) - lo) * D(str(rate))
        lo = hi
    return tax

def slab_old(t, exempt=250000):
    tax = D(0)
    if t > exempt: tax += (min(t, 500000) - exempt) * D("0.05") if exempt < 500000 else 0
    if t > 500000: tax += (min(t, 1000000) - 500000) * D("0.20")
    if t > 1000000: tax += (t - 1000000) * D("0.30")
    return tax

def r10(x): return int((D(x) / 10).quantize(D(1), rounding=ROUND_HALF_UP)) * 10

def surcharge(t, tax, slab_fn, table):
    rate = 0; th = 0; prev = 0
    for k, (thr, rt) in enumerate(table):
        if t > thr: prev = rate; rate = rt; th = thr
    if rate == 0: return D(0)
    s = tax * D(str(rate))
    cap = slab_fn(th) * (1 + D(str(prev))) + (t - th)
    relief = max(D(0), tax + s - cap)
    return max(D(0), s - relief)

NEW_SUR = [(5000000, .10), (10000000, .15), (20000000, .25)]
OLD_SUR = [(5000000, .10), (10000000, .15), (20000000, .25), (50000000, .37)]

def tax_new_on_taxable(t):
    t = r10(t)
    base = slab_new(t)
    if t <= 1200000: reb = min(base, D(60000))
    else: reb = max(D(0), base - (t - 1200000))
    after = base - reb
    s = surcharge(t, after, slab_new, NEW_SUR)
    return {"taxable": t, "slab": float(base), "rebate": float(reb), "surcharge": float(s), "total": r10((after + s) * D("1.04"))}

def tax_old_on_taxable(t, exempt=250000):
    t = r10(t)
    base = slab_old(t, exempt)
    reb = min(base, D(12500)) if t <= 500000 else D(0)
    after = base - reb
    s = surcharge(t, after, lambda x: slab_old(x, exempt), OLD_SUR)
    return {"taxable": t, "slab": float(base), "rebate": float(reb), "surcharge": float(s), "total": r10((after + s) * D("1.04"))}

tax_new = [dict(taxable=t, **{k: v for k, v in tax_new_on_taxable(t).items() if k != "taxable"}) for t in
           [0, 400000, 400010, 800000, 1200000, 1200010, 1210000, 1260000, 1270000, 1600000, 1725000, 2400000, 3000000, 5000000, 5010000, 5100000, 10000000, 10050000, 20000000, 20100000, 60000000]]
tax_old = [dict(taxable=t, **{k: v for k, v in tax_old_on_taxable(t).items() if k != "taxable"}) for t in
           [0, 250000, 500000, 500010, 1000000, 1750000, 5000000, 5050000, 10000000, 10100000, 50000000, 50200000]]
tax_old_senior = [dict(taxable=t, **{k: v for k, v in tax_old_on_taxable(t, 300000).items() if k != "taxable"}) for t in [300000, 500000, 900000]]

meta = {"generatedBy": "packages/test-fixtures/reference/generate.py (Python decimal, independent of TS engine)", "date": datetime.date.today().isoformat()}
json.dump({**meta, "loans": loans}, open(os.path.join(OUT, "loans.json"), "w"), indent=1)
json.dump({**meta, "new": tax_new, "old": tax_old, "oldSenior": tax_old_senior}, open(os.path.join(OUT, "tax.json"), "w"), indent=1)
print("wrote", len(loans), "loan cases,", len(tax_new) + len(tax_old) + len(tax_old_senior), "tax cases")

# ---------------- Tool 7 reference: invest-all vs prepay-all (deterministic) ----------------
def t07_reference(P, annual, months, lump, extra, ret, fee, gtax, H):
    """Straightforward re-implementation from the spec: same budget, same horizon, gains taxed at exit."""
    i = D(annual) / 12
    emi = emi_paise_ceil_rupee(rnd(D(P) * 100), i, months)  # paise
    B = emi + rnd(D(extra) * 100)
    mret = (((1 + D(ret)) * (1 - D(fee))) ** (D(1) / 12)) - 1
    out = {}
    for split in (0, 1):
        bal = rnd(D(P) * 100); val = D(0); basis = D(0); paid_int = 0; end = months
        for m in range(1, H + 1):
            val = val * (1 + mret)
            cash = B + (rnd(D(lump) * 100) if m == 1 else 0)
            if bal > 0:
                interest = rnd(D(bal) * i); pay = min(emi, bal + interest); bal = bal + interest - pay; paid_int += interest
                cash -= pay
                pre = (rnd(D(lump) * 100) if m == 1 else 0) * split + rnd(D(extra) * 100) * split
                pre = min(pre, bal)
                if pre > 0:
                    bal -= pre; cash -= pre
            val += D(cash); basis += D(cash)
        gain = max(D(0), val - basis)
        nw = (val - gain * D(gtax)) / 100 - D(bal) / 100
        out["invest" if split == 0 else "prepay"] = float(nw)
    return out

t07 = {"case": dict(P=5000000, annual="0.085", months=180, lump=500000, extra=0, ret="0.10", fee="0.005", gtax="0.125", H=180)}
t07["expected"] = t07_reference(**t07["case"])
t07["case2"] = dict(P=3000000, annual="0.09", months=240, lump=0, extra=10000, ret="0.08", fee="0", gtax="0", H=120)
t07["expected2"] = t07_reference(**t07["case2"])
json.dump({**meta, **t07}, open(os.path.join(OUT, "t07.json"), "w"), indent=1)
print("t07", t07["expected"], t07["expected2"])
