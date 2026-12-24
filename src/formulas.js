/* The formula library: one entry per formula, in chapters. Every form, unit and limit was read on the page named in its source.
   The numbers are examples to start from. An input is [label, unit, smallest, largest]; a unit of '' has none on purpose.
   In place of the two ends, true marks a constant and a list [[value, 'name']] marks a choice. A share such as 30% ± 4% is 4 points either way.
   check is the answer with every input at its typical value, worked out apart from this file in qa/formulas.py. */
window.TraceFormulas = (() => {
const CHAPTERS = [['precision', 'Precision and samples'], ['risk', 'Tests and risk'], ['drug', 'Drugs and dosing'], ['chem', 'Chemistry'], ['bio', 'Biology'], ['phys', 'Physics and engineering'], ['money', 'Money and decisions']];
const LIST = [], OS = 'https://openstax.org/books/', NIST = 'https://physics.nist.gov/cgi-bin/cuu/Value?', UF = ['University of Florida, Pharmacokinetics equations', 'https://pharmacy.ufl.edu/files/2013/01/5127-28-equations.pdf'];
function add(ch, id, name, lines, unit, inputs, check, source, also, more) {
  lines = lines.trim().split(/\s*\n\s*/).join('\n');
  const entry = { id, ch, name, lines, answer: lines.split('\n').pop().split(' = ')[0], unit, inputs: {}, check, also, ...more, source: { name: source[0], url: source[1] } };
  for (const [k, [label, u, min, max]] of Object.entries(inputs)) entry.inputs[k] = { label, unit: u, ...(min === true ? { constant: true } : Array.isArray(min) ? { options: min } : { min, max }) };
  LIST.push(entry);
}
const R = ['Gas constant', 'J/mol/K', true];

/* Precision and samples */
add('precision', 'standard-error', 'Standard error of a mean', `sd = 10 ± 14%
  n = 25
  SE = sd / sqrt(n)`, '', { sd: ['Standard deviation', '', 1, 40], n: ['Sample size', 'records', 2, 500] }, 2,
  ['OpenStax, Introductory Statistics 2e, 7.1', OS + 'introductory-statistics-2e/pages/7-1-the-central-limit-theorem-for-sample-means-averages'], 'SEM uncertainty of the average sampling error precision', { usual: 'Independent records' });
add('precision', 'margin', '95% margin of a mean', `z = 1.96
  sd = 10 ± 14%
  n = 25
  margin = z * sd / sqrt(n)`, '', { z: ['Normal value for 95%', '', true], sd: ['Standard deviation', '', 1, 40], n: ['Sample size', 'records', 2, 500] }, 3.92,
  ['NIST/SEMATECH e-Handbook, 7.2.2.2', 'https://www.itl.nist.gov/div898/handbook/prc/section2/prc222.htm'], 'confidence interval half width margin of error CI', { approx: true, usual: 'Large samples; small ones need t' });
add('precision', 'effect-size', 'Effect size d', `mean1 = 105 ± 2
  mean2 = 100 ± 2
  sd = 10 ± 10%
  d = (mean1 - mean2) / sd`, 'SD', { mean1: ['Mean of group 1', '', 50, 150], mean2: ['Mean of group 2', '', 50, 150], sd: ['Pooled SD', '', 1, 40] }, .5,
  ['Lakens 2013, Frontiers in Psychology', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3840331/'], 'Cohen standardised standardized mean difference', { usual: 'Similar SDs, more than 20 records' });
add('precision', 'n-per-group', 'Sample size per group', `z_a = 1.96
  z_b = 0.8416
  d = 0.5 ± 20%
  n = 2 * ((z_a + z_b) / d) ^ 2`, 'per group', { z_a: ['Confidence', '', [[1.6449, '90%'], [1.96, '95%'], [2.5758, '99%']]], z_b: ['Power', '', [[.8416, '80%'], [1.2816, '90%'], [1.6449, '95%']]], d: ['Effect size', 'SD', .1, 2] }, 62.79170048,
  ['Sample size estimation in epidemiologic studies', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3895825/'], 'power how many people do I need two means trial', { approx: true, usual: 'Two equal groups; t needs slightly more' });
add('precision', 'design-effect', 'Design effect', `m = 30 ± 10%
  ICC = 5% ± 1.5%
  deff = 1 + (m - 1) * ICC`, 'times', { m: ['Records in each area', 'records', 2, 200], ICC: ['Share between areas', '', 0, 1] }, 2.45,
  ['Cochrane Handbook, chapter 23', 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23'], 'cluster clustering intraclass correlation variance inflation ICC', { approx: true, usual: 'Areas of similar size' });
add('precision', 'effective-sample', 'Effective sample size', `N = 600
  m = 30 ± 10%
  ICC = 5% ± 1.5%
  deff = 1 + (m - 1) * ICC
  n_eff = N / deff`, 'records', { N: ['Records in all', 'records', 20, 5000], m: ['Records in each area', 'records', 2, 200], ICC: ['Share between areas', '', 0, 1] }, 244.8979592,
  ['Cochrane Handbook, chapter 23', 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23'], 'cluster clustering ESS intraclass correlation ICC', { approx: true, usual: 'Areas of similar size' });
add('precision', 'se-proportion', 'Standard error of a proportion', `p = 30% ± 4.6%
  n = 100
  SE = sqrt(p * (1 - p) / n)`, '', { p: ['Proportion', '', 0, 1], n: ['Sample size', 'records', 5, 2000] }, .04582575695,
  ['OpenStax, Introductory Statistics 2e, 8.3', OS + 'introductory-statistics-2e/pages/8-3-a-population-proportion'], 'percentage share rate poll binomial', { approx: true, usual: 'More than 5 yes and 5 no' });
add('precision', 'se-difference', 'Standard error of a difference in proportions', `p1 = 30% ± 4.6%
  p2 = 20% ± 4%
  n1 = 100
  n2 = 100
  SE = sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2)`, '', { p1: ['Proportion in group 1', '', 0, 1], p2: ['Proportion in group 2', '', 0, 1], n1: ['Size of group 1', 'records', 5, 2000], n2: ['Size of group 2', 'records', 5, 2000] }, .0608276253,
  ['Penn State, STAT 200', 'https://online.stat.psu.edu/stat200/book/export/html/193'], 'risk difference percentage two groups A/B test', { approx: true, usual: 'At least 10 yes and 10 no per group' });
add('precision', 'pooled-sd', 'Pooled standard deviation', `n1 = 20
  n2 = 30
  s1 = 10 ± 16%
  s2 = 12 ± 13%
  s_p = sqrt(((n1 - 1) * s1 ^ 2 + (n2 - 1) * s2 ^ 2) / (n1 + n2 - 2))`, '', { n1: ['Size of group 1', 'records', 2, 500], n2: ['Size of group 2', 'records', 2, 500], s1: ['SD of group 1', '', 1, 40], s2: ['SD of group 2', '', 1, 40] }, 11.25092589,
  ['NIST/SEMATECH e-Handbook, 1.3.5.3', 'https://itl.nist.gov/div898/handbook/eda/section3/eda353.htm'], 'common variance two groups t test', { usual: 'Both groups share one true SD' });

/* Tests and risk */
const AHRQ = ['AHRQ Methods Guide for Medical Test Reviews', 'https://www.ncbi.nlm.nih.gov/books/NBK98249/table/appendix.t1/'], CDC = ['CDC, Principles of Epidemiology, 3.5', 'https://archive.cdc.gov/www_cdc_gov/csels/dsepd/ss1978/lesson3/section5.html'];
const TEST = { Se: ['Sensitivity', '', 0, 1], Sp: ['Specificity', '', 0, 1], P: ['Share who have it', '', 0, 1] };
add('risk', 'positive-predictive-value', 'Positive predictive value', `Se = 90% ± 3%
  Sp = 95% ± 1%
  P = 1% ± 0.2%
  PPV = Se * P / (Se * P + (1 - Sp) * (1 - P))`, '', TEST, .1538461538, AHRQ, 'PPV Bayes screening diagnostic test positive result chance of disease');
add('risk', 'negative-predictive-value', 'Negative predictive value', `Se = 90% ± 3%
  Sp = 95% ± 1%
  P = 1% ± 0.2%
  NPV = Sp * (1 - P) / (Sp * (1 - P) + (1 - Se) * P)`, '', TEST, .9989378651, AHRQ, 'NPV Bayes screening diagnostic test negative result');
add('risk', 'likelihood-ratio', 'Positive likelihood ratio', `Se = 90% ± 3%
  Sp = 95% ± 1%
  LR = Se / (1 - Sp)`, 'times', { Se: TEST.Se, Sp: TEST.Sp }, 18, AHRQ, 'LR+ diagnostic test evidence Bayes');
add('risk', 'risk-ratio', 'Risk ratio', `p1 = 10% ± 2%
  p2 = 20% ± 3%
  RR = p1 / p2`, 'times', { p1: ['Risk, exposed group', '', 0, 1], p2: ['Risk, other group', '', 0, 1] }, .5, CDC, 'relative risk RR cohort');
add('risk', 'odds-ratio', 'Odds ratio', `p1 = 10% ± 2%
  p2 = 20% ± 3%
  OR = (p1 / (1 - p1)) / (p2 / (1 - p2))`, 'times', { p1: ['Risk, exposed group', '', 0, 1], p2: ['Risk, other group', '', 0, 1] }, .4444444444, CDC, 'OR case control logistic', { show: 'p1 * (1 - p2) / (p2 * (1 - p1))' });
add('risk', 'number-needed-to-treat', 'Number needed to treat', `p_c = 20% ± 2%
  p_t = 10% ± 1.5%
  NNT = 1 / (p_c - p_t)`, 'people', { p_c: ['Risk without treatment', '', 0, 1], p_t: ['Risk with treatment', '', 0, 1] }, 10,
  ['BMJ Best Practice, Understanding statistics: risk', 'https://bestpractice.bmj.com/info/us/evidence/learn-ebm/understanding-statistics-risk'], 'NNT absolute risk reduction ARR benefit', { usual: 'Only when treatment lowers the risk' });
add('risk', 'herd-immunity', 'Herd immunity threshold', `R0 = 3 ± 20%
  H = 1 - 1 / R0`, '', { R0: ['Infected by one case', 'people', 1.1, 20] }, .6666666667,
  ['JAMA 2020, Herd immunity', 'https://jamanetwork.com/journals/jama/fullarticle/2772167'], 'vaccination epidemic basic reproduction number R0 share immune', { approx: true, usual: 'Simplest model: people mix evenly' });
add('risk', 'doubling-time', 'Doubling time', `r = 0.1 ± 20%
  T_d = ln(2) / r`, 'days', { r: ['Growth rate', 'per day', .01, 1] }, 6.931471806,
  ['CDC, Emerging Infectious Diseases', 'https://wwwnc.cdc.gov/eid/article/26/8/20-0219_article'], 'epidemic outbreak exponential growth cases', { usual: 'While growth is steady' });
add('risk', 'steady-prevalence', 'Steady prevalence', `I = 0.01 ± 15%
  D = 5 ± 20%
  P = I * D`, '', { I: ['New cases per person', 'per year', .0005, .05], D: ['Time with the disease', 'years', .1, 20] }, .05,
  ['Relating prevalence, incidence and duration', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5363133/'], 'incidence duration epidemiology how common', { approx: true, usual: 'Steady state, under 10%' });

/* Drugs and dosing */
const CL = ['Clearance', 'L/h', .1, 50], V = ['Volume of distribution', 'L', 3, 500], dose = ['Dose', 'mg', 10, 2000], Fa = ['Share absorbed', '', 0, 1], tau = ['Time between doses', 'h', 1, 48];
add('drug', 'half-life', 'Half-life', `CL = 5 ± 30%
  V = 40 ± 30%
  t_half = ln(2) * V / CL`, 'h', { CL, V }, 5.545177444, ['StatPearls, Half life', 'https://www.ncbi.nlm.nih.gov/books/NBK554498/'], 'elimination pharmacokinetics PK clearance volume', { usual: 'One compartment, first order' });
add('drug', 'starting-level', 'Starting drug level', `Dose = 500
  V = 40 ± 30%
  C0 = Dose / V`, 'mg/L', { Dose: dose, V }, 12.5, UF, 'peak initial concentration bolus loading dose PK', { usual: 'One fast injection, one compartment' });
add('drug', 'auc', 'Total exposure, AUC', `Dose = 500
  F = 80% ± 8%
  CL = 5 ± 30%
  AUC = F * Dose / CL`, 'mg·h/L', { Dose: dose, F: Fa, CL }, 80, UF, 'area under the curve bioavailability PK', { usual: 'First-order removal' });
add('drug', 'steady-level', 'Average steady level', `Dose = 500
  F = 80% ± 8%
  CL = 5 ± 30%
  tau = 12
  C_ss = F * Dose / (CL * tau)`, 'mg/L', { Dose: dose, F: Fa, CL, tau }, 6.666666667, UF, 'steady state concentration repeated dosing maintenance dose PK Css', { usual: 'Once levels have settled' });
add('drug', 'accumulation', 'Accumulation ratio', `CL = 5 ± 30%
  V = 40 ± 30%
  tau = 12
  k = CL / V
  R_ac = 1 / (1 - exp(-k * tau))`, 'times', { CL, V, tau }, 1.287216917, UF, 'build up repeated dosing steady state PK', { usual: 'One compartment, equal doses' });
add('drug', 'cockcroft-gault', 'Kidney clearance, Cockcroft-Gault', `age = 60
  kg = 72 ± 2
  SCr = 1 ± 8%
  sex = 1
  CrCl = (140 - age) * kg / (72 * SCr) * sex`, 'mL/min', { age: ['Age', 'years', 18, 100], kg: ['Weight', 'kg', 35, 150], SCr: ['Creatinine in blood', 'mg/dL', .3, 8], sex: ['Sex', '', [[1, 'Male'], [.85, 'Female']]] }, 80,
  ['StatPearls, Creatinine clearance', 'https://ncbi.nlm.nih.gov/books/NBK544228/'], 'creatinine renal function GFR dose adjustment CrCl', { approx: true, usual: 'Adults; if overweight, use adjusted weight' });
add('drug', 'dose-response', 'Dose response, Hill', `E_max = 100 ± 5%
  EC50 = 20 ± 20%
  h = 1.5 ± 10%
  C = 10
  E = E_max * C ^ h / (EC50 ^ h + C ^ h)`, '%', { E_max: ['Largest effect', '%', 10, 150], EC50: ['Half-effect level', 'nM', 1, 200], h: ['Steepness', '', .3, 5], C: ['Drug level', 'nM', .1, 500] }, 26.1203875,
  ['Hill equation in pharmacology', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7713860/'], 'EC50 Emax sigmoid potency pharmacodynamics PD');
add('drug', 'cheng-prusoff', 'Inhibition constant, Cheng-Prusoff', `IC50 = 100 ± 20%
  S = 10
  K_m = 5 ± 20%
  K_i = IC50 / (1 + S / K_m)`, 'nM', { IC50: ['Half-inhibition level', 'nM', 1, 1000], S: ['Substrate level', 'µM', .1, 200], K_m: ['Michaelis constant', 'µM', .1, 100] }, 33.33333333,
  ['Journal of Medicinal Chemistry, Ki Revisited', 'https://pubs.acs.org/jmcmar/article/69/20/23055/5446491/Ki-Revisited-Principles-Pitfalls-and-Best'], 'Ki IC50 enzyme inhibitor affinity potency', { usual: 'Competitive, reversible, not tight-binding' });

/* Chemistry */
add('chem', 'henderson-hasselbalch', 'pH of a buffer, Henderson-Hasselbalch', `pK_a = 4.76 ± 0.02
  base = 0.2 ± 3%
  acid = 0.1 ± 3%
  pH = pK_a + log10(base / acid)`, '', { pK_a: ['Acid strength, pKa', '', 0, 14], base: ['Base', 'mol/L', .01, 1], acid: ['Acid', 'mol/L', .01, 1] }, 5.061029996,
  ['OpenStax, Chemistry 2e, 14.6', OS + 'chemistry-2e/pages/14-6-buffers'], 'pKa acid base acetate', { approx: true, usual: 'Base to acid from 0.1 to 10' });
add('chem', 'beer-lambert', 'Concentration from absorbance, Beer-Lambert', `A = 0.5 ± 0.01
  eps = 5000 ± 3%
  l = 1 ± 1%
  c = A / (eps * l) * 1e6`, 'µmol/L', { A: ['Absorbance', '', .01, 2], eps: ['Molar absorption', 'L/mol/cm', 100, 200000], l: ['Path length', 'cm', .1, 10] }, 100,
  ['IUPAC Gold Book, Beer-Lambert law', 'https://goldbook.iupac.org/terms/view/B00626'], 'spectrophotometer extinction coefficient optical density OD', { usual: 'One wavelength, dilute solution', show: 'A / (eps * l)' });
add('chem', 'dilution', 'Dilution', `C1 = 10 ± 1%
  V1 = 5 ± 1%
  V2 = 100 ± 0.5%
  C2 = C1 * V1 / V2`, 'mmol/L', { C1: ['Strength of the stock', 'mmol/L', .1, 100], V1: ['Volume of stock', 'mL', .1, 50], V2: ['Final volume', 'mL', 10, 1000] }, .5,
  ['OpenStax, Chemistry 2e, 3.3', OS + 'chemistry-2e/pages/3-3-molarity'], 'C1V1 C2V2 molarity stock solution');
add('chem', 'arrhenius', 'Reaction rate, Arrhenius', `A = 1e13 ± 30%
  E_a = 80 ± 1
  R = 8.314462618
  T = 298.15 ± 0.5
  k = A * exp(-E_a * 1000 / (R * T))`, 'per second', { A: ['Pre-exponential factor', 'per second', 1e11, 1e15], E_a: ['Activation energy', 'kJ/mol', 20, 200], R, T: ['Temperature', 'K', 250, 400] }, .09651756879,
  ['IUPAC Gold Book, Arrhenius equation', 'https://goldbook.iupac.org/terms/view/A00446.html'], 'activation energy kinetics temperature rate constant', { usual: 'A and Ea taken as constant', show: 'A * exp(-E_a / (R * T))' });
add('chem', 'nernst', 'Membrane potential of one ion, Nernst', `R = 8.314462618
  T = 310.15 ± 0.5
  F = 96485.33212
  z = 1
  C_out = 5 ± 10%
  C_in = 140 ± 5%
  E = 1000 * R * T / (z * F) * ln(C_out / C_in)`, 'mV', { R, T: ['Temperature', 'K', 273, 320], F: ['Faraday constant', 'C/mol', true], z: ['Charge of the ion', '', [[-1, '−1'], [1, '+1'], [2, '+2']]], C_out: ['Level outside', 'mmol/L', .1, 200], C_in: ['Level inside', 'mmol/L', .1, 200] }, -89.05869404,
  ['Stony Brook University, Cellular Neurophysiology', 'https://neurotext.library.stonybrook.edu/C2/C2_4/C2_4.html'], 'equilibrium potential potassium sodium neuron electrochemistry voltage', { usual: 'Membrane open to one ion', show: 'R * T / (z * F) * ln(C_out / C_in)' });
add('chem', 'gibbs', 'Gibbs energy', `dH = -50 ± 1
  dS = -100 ± 3
  T = 298.15
  dG = dH - T * dS / 1000`, 'kJ/mol', { dH: ['Enthalpy change', 'kJ/mol', -200, 200], dS: ['Entropy change', 'J/mol/K', -400, 400], T: ['Temperature', 'K', 200, 1000] }, -20.185,
  ['OpenStax, Chemistry 2e, 16.4', OS + 'chemistry-2e/pages/16-4-free-energy'], 'free energy spontaneous enthalpy entropy thermodynamics', { usual: 'Constant temperature and pressure', show: 'dH - T * dS' });
add('chem', 'ideal-gas', 'Pressure of an ideal gas', `n = 1 ± 1%
  R = 8.314462618
  T = 298.15 ± 0.5
  V = 24.8 ± 1%
  p = n * R * T / V`, 'kPa', { n: ['Amount of gas', 'mol', .01, 10], R, T: ['Temperature', 'K', 200, 1000], V: ['Volume', 'L', 1, 200] }, 99.95794474,
  ['OpenStax, Chemistry 2e, 9.2', OS + 'chemistry-2e/pages/9-2-relating-pressure-volume-amount-and-temperature-the-ideal-gas-law'], 'PV = nRT gas law', { approx: true, usual: 'Low pressure, not too cold' });

/* Biology */
const Vm = ['Fastest rate', 'µmol/min', 1, 500], S = ['Substrate level', 'µmol/L', .1, 500], Km = ['Michaelis constant', 'µmol/L', .1, 200];
add('bio', 'michaelis-menten', 'Enzyme rate, Michaelis-Menten', `V_max = 100 ± 10%
  K_m = 15 ± 15%
  S = 10
  v = V_max * S / (K_m + S)`, 'µmol/min', { V_max: Vm, K_m: Km, S }, 40, ['IUPAC Gold Book, Michaelis-Menten equation', 'https://goldbook.iupac.org/terms/view/11546'], 'Vmax Km kinetics substrate saturation', { usual: 'Rate at the start of the reaction' });
add('bio', 'competitive-inhibition', 'Enzyme rate with an inhibitor', `V_max = 100 ± 10%
  K_m = 15 ± 15%
  S = 10
  I = 10
  K_i = 5 ± 20%
  v = V_max * S / (K_m * (1 + I / K_i) + S)`, 'µmol/min', { V_max: Vm, K_m: Km, S, I: ['Inhibitor level', 'µmol/L', 0, 200], K_i: ['Inhibition constant', 'µmol/L', .1, 100] }, 18.18181818,
  ['MIT OpenCourseWare, Biological Chemistry I', 'https://ocw.mit.edu/courses/5-07sc-biological-chemistry-i-fall-2013/b4fd2e5ca7f7bfcffd8f98ca6afff53d_MIT5_07SCF13_Lec7_8.pdf'], 'competitive Ki Vmax Km kinetics', { usual: 'Competitive, rate at the start' });
add('bio', 'exponential-growth', 'Exponential growth', `N0 = 100 ± 10%
  r = 0.3 ± 10%
  t = 10
  N = N0 * exp(r * t)`, 'individuals', { N0: ['Starting number', 'individuals', 1, 1000], r: ['Growth rate', 'per day', -.5, 1], t: ['Time', 'days', 0, 30] }, 2008.553692,
  ['OpenStax, Calculus Volume 2, 4.4', OS + 'calculus-volume-2/pages/4-4-the-logistic-equation'], 'population bacteria', { usual: 'While nothing limits growth' });
add('bio', 'logistic-growth', 'Logistic growth', `N0 = 10 ± 10%
  K = 1000 ± 10%
  r = 0.5 ± 10%
  t = 10
  N = K / (1 + (K - N0) / N0 * exp(-r * t))`, 'individuals', { N0: ['Starting number', 'individuals', 1, 500], K: ['Carrying capacity', 'individuals', 100, 10000], r: ['Growth rate', 'per day', .01, 2], t: ['Time', 'days', 0, 50] }, 599.8596018,
  ['OpenStax, Calculus Volume 2, 4.4', OS + 'calculus-volume-2/pages/4-4-the-logistic-equation'], 'carrying capacity population S curve sigmoid', { usual: 'Constant growth rate and capacity' });
add('bio', 'q10', 'Speed-up per 10 °C, Q10', `R1 = 5 ± 5%
  R2 = 10 ± 5%
  T1 = 20
  T2 = 30
  Q10 = (R2 / R1) ^ (10 / (T2 - T1))`, 'times', { R1: ['Rate when cool', 'per minute', .1, 100], R2: ['Rate when warm', 'per minute', .1, 200], T1: ['Cool temperature', '°C', 0, 24], T2: ['Warm temperature', '°C', 25, 45] }, 2,
  ['Current Biology, Q10', 'https://www.cell.com/current-biology/fulltext/S0960-9822(13)00275-3'], 'temperature coefficient metabolism', { usual: 'Under 4 is ordinary, over 7 very heat-sensitive' });
add('bio', 'kleiber', 'Resting energy of a mammal, Kleiber', `M = 70 ± 10%
  a = 70
  b = 0.75
  B = a * M ^ b`, 'kcal/day', { M: ['Body mass', 'kg', .02, 5000], a: ['Energy at 1 kg', 'kcal/day', 40, 100], b: ['Exponent', '', .6, .8] }, 1694.031845,
  ['Smil 2000, Nature', 'https://doi.org/10.1038/35001159'], 'metabolic rate allometry scaling basal metabolism BMR', { approx: true, usual: 'Adult mammals at rest; the exponent is debated' });
add('bio', 'hardy-weinberg', 'Carriers of a gene, Hardy-Weinberg', `q = 30% ± 3%
  p = 1 - q
  carriers = 2 * p * q`, '', { q: ['Share of gene copies', '', 0, 1] }, .42,
  ['OpenStax, Biology 2e, 19.1', OS + 'biology-2e/pages/19-1-population-evolution'], '2pq heterozygote allele frequency genetics', { usual: 'Large population, random mating, no selection' });
add('bio', 'qpcr', 'Gene activity from qPCR', `dCt_treated = 5 ± 0.2
  dCt_control = 7 ± 0.2
  ddCt = dCt_treated - dCt_control
  fold = 2 ^ (-ddCt)`, 'times', { dCt_treated: ['Extra cycles, treated', 'cycles', -5, 20], dCt_control: ['Extra cycles, control', 'cycles', -5, 20] }, 4,
  ['Livak and Schmittgen 2001, Methods', 'https://www.gene-quantification.de/livak-2001.pdf'], 'fold change delta delta Ct Livak gene expression RT-PCR', { approx: true, usual: 'Both copies double each cycle' });
add('bio', 'species-area', 'Species on an island', `c = 10 ± 20%
  A = 100
  z = 0.25 ± 0.04
  S = c * A ^ z`, 'species', { c: ['Species on 1 km²', 'species', 1, 200], A: ['Area', 'km²', 1, 10000], z: ['Exponent', '', .1, .5] }, 31.6227766,
  ['Lomolino 2000, Journal of Biogeography', 'https://onlinelibrary.wiley.com/doi/10.1046/j.1365-2699.2000.00377.x'], 'species-area relationship biodiversity Arrhenius habitat loss', { approx: true, usual: 'Exponent often 0.1 to 0.5; not very small islands' });

/* Physics and engineering */
add('phys', 'density', 'Density', `m = 250 ± 1
  V = 100 ± 2
  rho = m / V`, 'g/cm³', { m: ['Mass', 'g', 1, 1000], V: ['Volume', 'cm³', 1, 1000] }, 2.5,
  ['OpenStax, University Physics 1, 14.1', OS + 'university-physics-volume-1/pages/14-1-fluids-density-and-pressure'], 'mass volume material rho');
add('phys', 'pendulum-g', 'Gravity from a pendulum', `L = 1 ± 0.002
  T = 2.006 ± 0.005
  g = 4 * pi ^ 2 * L / T ^ 2`, 'm/s²', { L: ['Length', 'm', .1, 5], T: ['Time of a full swing', 's', .5, 5] }, 9.810652192,
  ['OpenStax, University Physics 1, 15.4', OS + 'university-physics-volume-1/pages/15-4-pendulums'], 'acceleration due to gravity period swing', { approx: true, usual: 'Swings under 15°' });
add('phys', 'electric-power', 'Electrical power', `V = 12 ± 0.2
  I = 2 ± 0.05
  P = V * I`, 'W', { V: ['Voltage', 'V', .1, 400], I: ['Current', 'A', .01, 50] }, 24,
  ['OpenStax, University Physics 2, 9.5', OS + 'university-physics-volume-2/pages/9-5-electrical-energy-and-power'], 'watts volts amps VI circuit', { usual: 'Direct current only' });
add('phys', 'reynolds', 'Reynolds number in a pipe', `rho = 1000
  v = 1 ± 5%
  D = 0.05 ± 1%
  mu = 0.001 ± 3%
  Re = rho * v * D / mu`, '', { rho: ['Density of the fluid', 'kg/m³', 1, 2000], v: ['Speed', 'm/s', .001, 20], D: ['Width of the pipe', 'm', .001, 2], mu: ['Viscosity', 'Pa·s', .00001, 1] }, 50000,
  ['OpenStax, University Physics 1, 14.7', OS + 'university-physics-volume-1/pages/14-7-viscosity-and-turbulence'], 'laminar turbulent flow fluid viscosity', { usual: 'Smooth under 2,000, turbulent over 3,000' });
add('phys', 'stokes-settling', 'Settling speed of a grain, Stokes', `rho_s = 2650 ± 1%
  rho_f = 1000
  d = 50 ± 10%
  mu = 0.001 ± 3%
  g = 9.80665
  v = (rho_s - rho_f) * g * (d * 1e-6) ^ 2 / (18 * mu) * 1000`, 'mm/s', { rho_s: ['Density of the grain', 'kg/m³', 1050, 8000], rho_f: ['Density of the fluid', 'kg/m³', 1, 1040], d: ['Width of the grain', 'µm', 1, 80], mu: ['Viscosity', 'Pa·s', .0005, .1], g: ['Standard gravity', 'm/s²', true] }, 2.247357292,
  ['Coastal Dynamics, TU Delft', 'https://geo.libretexts.org/Bookshelves/Oceanography/Coastal_Dynamics_(Bosboom_and_Stive)/06%3A_Sediment_transport/6.02%3A_Sediment_properties/6.2.3%3A_Fall_velocity'], 'terminal fall velocity sediment particle sphere viscosity', { approx: true, usual: 'Round grains; in water, up to about 80 µm', show: '(rho_s - rho_f) * g * d ^ 2 / (18 * mu)' });
add('phys', 'resolution', 'Smallest angle a lens can resolve', `lambda = 500 ± 10
  D = 0.1 ± 1%
  theta = 1.22 * (lambda * 1e-9) / D * 1e6`, 'µrad', { lambda: ['Wavelength', 'nm', 200, 2000], D: ['Width of the lens', 'm', .001, 10] }, 6.1,
  ['OpenStax, University Physics 3, 4.5', OS + 'university-physics-volume-3/pages/4-5-circular-apertures-and-resolution'], 'Rayleigh criterion diffraction limit telescope microscope optics', { usual: 'Round opening, perfect optics', show: '1.22 * lambda / D' });
add('phys', 'radioactive-dating', 'Age from radioactive decay', `t_half = 5730 ± 40
  left = 50% ± 0.5%
  t = t_half * ln(1 / left) / ln(2)`, 'years', { t_half: ['Half-life', 'years', 100, 10000], left: ['Share that is left', '', .002, 1] }, 5730,
  ['Hajdas 2008, E&G Quaternary Science Journal', 'https://egqsj.copernicus.org/articles/57/2/2008/egqsj-57-2-2008.pdf'], 'carbon-14 radiocarbon C14 half-life isotope', { approx: true, usual: 'Nothing gained or lost; carbon ages still need calibration' });
add('phys', 'heat-radiated', 'Heat radiated, Stefan-Boltzmann', `eps = 0.95 ± 0.01
  sigma = 5.670374419e-8
  T = 300 ± 2
  q = eps * sigma * T ^ 4`, 'W/m²', { eps: ['Emissivity', '', .01, 1], sigma: ['Stefan-Boltzmann constant', 'W/m²/K⁴', true], T: ['Surface temperature', 'K', 100, 2000] }, 436.3353116,
  ['OpenStax, University Physics 2, 1.6', OS + 'university-physics-volume-2/pages/1-6-mechanisms-of-heat-transfer'], 'black body emissivity infrared thermal', { usual: 'Heat sent out, not the net loss' });

/* Money and decisions */
const rate = ['Yearly rate', '', 0, .5], years = ['Years', 'years', 1, 50];
add('money', 'compound-growth', 'Compound growth', `PV = 1000
  r = 0.05 ± 0.01
  n = 10
  FV = PV * (1 + r) ^ n`, '$', { PV: ['Amount today', '$', 10, 100000], r: rate, n: years }, 1628.894627,
  ['OpenStax, Principles of Finance 2e, 7.2', OS + 'principles-finance-2e/pages/7-2-time-value-of-money-tvm-basics'], 'interest savings investment future value FV', { usual: 'The same rate every year' });
add('money', 'present-value', 'Present value', `FV = 1000
  r = 0.05 ± 0.01
  n = 10
  PV = FV / (1 + r) ^ n`, '$', { FV: ['Amount later', '$', 10, 100000], r: rate, n: years }, 613.9132535,
  ['OpenStax, Principles of Finance, 7.4', OS + 'principles-finance/pages/7-4-applications-of-tvm-in-finance'], 'discount rate discounting time value of money NPV', { usual: 'The same rate every year' });
add('money', 'icer', 'Cost per extra unit of health, ICER', `dC = 2000 ± 20%
  dE = 0.1 ± 20%
  ICER = dC / dE`, '$/QALY', { dC: ['Extra cost', '$', 10, 50000], dE: ['Extra health', 'QALY', .005, 5] }, 20000,
  ['York Health Economics Consortium, ICER', 'https://www.yhec.co.uk/glossary-term/incremental-cost-effectiveness-ratio-icer/'], 'cost-effectiveness health economics QALY incremental', { usual: 'Only if it costs more and works better' });
add('money', 'expected-cost', 'Expected cost', `p = 20% ± 4%
  hit = 500 ± 15%
  miss = 50 ± 10%
  EV = p * hit + (1 - p) * miss`, '$', { p: ['Chance that it happens', '', 0, 1], hit: ['Cost if it happens', '$', 0, 5000], miss: ['Cost if it does not', '$', 0, 5000] }, 140,
  ['OpenStax, Introductory Statistics 2e, 4.2', OS + 'introductory-statistics-2e/pages/4-2-mean-or-expected-value-and-standard-deviation'], 'expected value decision tree average EV risk');

/* ---------- a formula in proper type ---------- */
/* The same grammar as a recipe: + - * / ^ with brackets, function names and named inputs. Returns { op, a } nodes. */
function read(text) {
  const tok = [...text.matchAll(/\s*(?:(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_]*)|(\S))/gu)].map(m => m[1] ? ['n', m[1]] : m[2] ? ['v', m[2]] : ['o', m[3]]); let i = 0;
  const is = o => tok[i]?.[0] === 'o' && tok[i][1] === o, need = o => { if (!is(o)) throw new Error('Expected ' + o); i++; };
  const sum = () => { let l = term(); while (is('+') || is('-')) { const op = tok[i++][1]; l = { op, a: [l, term()] }; } return l; };
  const term = () => { let l = sign(); while (is('*') || is('/')) { const op = tok[i++][1]; l = { op, a: [l, sign()] }; } return l; };
  const sign = () => { if (is('-')) { i++; return { op: 'neg', a: [sign()] }; } if (is('+')) i++; return power(); };
  const power = () => { const l = atom(); if (!is('^')) return l; i++; return { op: '^', a: [l, sign()] }; };
  const atom = () => {
    if (is('(')) { i++; const a = sum(); need(')'); return a; }
    const t = tok[i++]; if (!t || t[0] === 'o') throw new Error('Something is missing');
    if (t[0] === 'n') return { op: 'num', a: [], v: t[1] };
    if (is('(')) { i++; const a = [sum()]; while (is(',')) { i++; a.push(sum()); } need(')'); return { op: 'call', a, v: t[1] }; }
    return { op: 'name', a: [], v: t[1] };
  };
  const all = sum(); if (i < tok.length) throw new Error('Unexpected ' + tok[i][1]); return all;
}
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', eps: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω' }, NS = 'http://www.w3.org/1998/Math/MathML';
const el = (tag, ...kids) => { const n = document.createElementNS(NS, tag); n.append(...kids); return n; }, op = t => el('mo', t), tall = t => t.op === '/' || t.d || (t.op !== '^' && t.a.some(tall));
/* Brackets grow around a fraction and keep their size around a line of text. The page brings its own font for this, src/fonts. */
const held = (...kids) => { const big = kids.pop(), n = el('mrow', op('('), ...kids, op(')')); if (!big) for (const b of [n.firstChild, n.lastChild]) b.setAttribute('stretchy', 'false'); return n; };
/* dy_dx, d2y_dx2, dC_dt, dEV_dhit: a derivative, drawn as the fraction it is. The name below the line is a letter, a Greek letter or a short name with a capital, or one of the names given, so that dose_day stays two words. */
const SHORT = /^(?:\p{L}|\p{Lu}\p{L}{0,3}|alpha|beta|gamma|delta|eps|theta|lambda|mu|nu|pi|rho|sigma|tau|phi|omega)\d*(?:_[\p{L}\p{N}]+)*$/u;
function slope(t, names) { const m = /^d([2-9]?)(\p{L}[\p{L}\p{N}_]*?)?_d(\p{L}[\p{L}\p{N}_]*)$/u.exec(t); if (!m) return null; const [, n, y = ''] = m; let x = m[3]; if (n) { if (!x.endsWith(n)) return null; x = x.slice(0, -1); } const own = q => !!names?.has(q); if (!own(x) && !SHORT.test(x) || /^(?:ose|ays?|ata|epth|elay|eath|eaths|istance|uration|rug|iff|ensity)$/.test(y) && !own(y)) return null; return { n, y, x }; }
const over = ({ n, y, x }) => { const d = () => word('d', true), up = k => n ? el('msup', k, el('mn', n)) : k; return el('mfrac', el('mrow', up(d()), ...(y ? [letters(y)] : [])), el('mrow', d(), up(letters(x)))); };
const word = (t, up) => { const n = el('mi', t); if (up || t.length > 1) n.setAttribute('mathvariant', 'normal'); return n; };
/* rho_s is ρ with a small s; EC50 and C0 carry their digits below the line; dH is ΔH; half_life is two words. */
function parts(name) {
  let [base, ...low] = name.split('_'); const m = /^(\p{L}+?)(\d+)$/u.exec(base); if (m && !low.length) { base = m[1]; low = [m[2]]; }
  const deltas = /^d+(?=\p{Lu})/u.exec(base)?.[0].length || 0; base = 'Δ'.repeat(deltas) + (GREEK[base] || base.slice(deltas));
    if (low.length && base.length > 3 && !/^\d+$/.test(low[0])) return [[base, ...low].join('\u00a0'), ''];
  return [base, low.join(' ')];
}
function letters(name) { const [base, low] = parts(name); return low ? el('msub', word(base), /^\d+$/.test(low) ? el('mn', low) : word(low)) : word(base); }
/* A name of several letters next to another factor needs a visible times sign, or the two read as words. */
const wordy = t => t.op === 'name' && !t.d && !/^(d+\p{Lu}\p{L}?|\p{L}|[a-z]+(?<=^(?:alpha|beta|gamma|delta|eps|theta|lambda|mu|nu|pi|rho|sigma|tau|phi|omega)))\d*(_.*)?$/u.test(t.v);
const TIGHT = { '+': 1, '-': 1, neg: 1, '*': 2, '/': 5, '^': 3, num: 5, name: 5, call: 4 };
/* A minus in front of a product or a quotient belongs to all of it. */
const pull = t => { if (t.op !== '*' && t.op !== '/') return t; const a = pull(t.a[0]); return a.op === 'neg' ? { op: 'neg', a: [{ op: t.op, a: [a.a[0], t.a[1]] }] } : t; };
function draw(t) {
  t = pull(t);
  const [a, b] = t.a, wrap = (n, p) => TIGHT[n.op] < p ? held(draw(n), tall(n)) : draw(n);
  if (t.op === 'num') { const m = /^(.*?)e([-+]?\d+)$/.exec(t.v); if (!m) return el('mn', t.v); const ten = el('msup', el('mn', '10'), el('mn', m[2].replace('+', '').replace('-', '−'))); return +m[1] === 1 ? ten : el('mrow', el('mn', m[1]), op('×'), ten); }
  if (t.op === 'name') return t.d ? over(t.d) : letters(t.v);
  if (t.op === 'neg') return el('mrow', op('−'), wrap(a, 2));
  if (t.op === '+') return el('mrow', draw(a), op('+'), draw(b));
  if (t.op === '-') return el('mrow', draw(a), op('−'), wrap(b, 2));
  if (t.op === '*') { const end = n => n.op === '*' ? end(n.a[1]) : n, start = n => n.op === '*' || n.op === '^' ? start(n.a[0]) : n, gap = el('mspace'); gap.setAttribute('width', '.18em'); const tie = start(b).op === 'num' || wordy(end(a)) || wordy(start(b)) || ((end(a).op === '/' || end(a).d) && (start(b).op === '/' || start(b).d)) ? op('·') : gap; return el('mrow', wrap(a, 2), tie, wrap(b, 2)); }
  if (t.op === '/') return el('mfrac', draw(a), draw(b));
  /* the power of a name with small letters stands above them */
  if (t.op === '^' && a.d) return el('msup', held(draw(a), true), draw(b));
  if (t.op === '^' && a.op === 'name') { const n = letters(a.v); if (n.localName === 'msub') return el('msubsup', ...n.childNodes, draw(b)); }
  if (t.op === '^') return el('msup', a.op === '/' || a.op === '^' ? held(draw(a), tall(a)) : wrap(a, 5), draw(b));
  if (t.v === 'sqrt') return el('msqrt', draw(a)); if (t.v === 'exp') return el('msup', el('mi', 'e'), draw(a));
  const m = /^(log)(\d+)$/.exec(t.v), f = t.d ? over(t.d) : m ? el('msub', word(m[1]), el('mn', m[2])) : word(t.v);
  return el('mrow', f, held(...t.a.flatMap((x, i) => i ? [op(','), draw(x)] : [draw(x)]), t.a.some(tall)));
}
/* An expression, or a whole "name = expression" line. Broken, it takes less width: at 1 the name has its own line, at 2 a long sum has one line for each part. */
const space = w => { const n = el('mspace'); n.setAttribute('width', w); return n; }, lines = (...rows) => el('mtable', ...rows.map(r => el('mtr', el('mtd', ...r)))), size = t => 1 + t.a.reduce((n, q) => n + size(q), 0);
const stack = t => { t = pull(t); if ((t.op === '+' || t.op === '-') && size(t) > 8) return lines([stack(t.a[0])], [op(t.op === '-' ? '−' : '+'), space('.25em'), t.op === '-' && TIGHT[t.a[1].op] < 2 ? held(draw(t.a[1]), tall(t.a[1])) : draw(t.a[1])]); if (t.op === '/') return el('mfrac', stack(t.a[0]), stack(t.a[1])); return t.op === 'call' && t.v === 'sqrt' ? el('msqrt', stack(t.a[0])) : draw(t); };
/* dy/dx typed as a quotient of two names is the same thing. */
const mark = (t, names) => { t.a.forEach(q => mark(q, names)); if (t.op === 'name' || t.op === 'call') t.d = slope(t.v, names); else if (t.op === '/' && t.a.every(q => q.op === 'name') && /^d\p{L}/u.test(t.a[0].v) && /^d(?:\p{Ll}|theta|tau|phi|rho)$/u.test(t.a[1].v)) { const d = slope(`${t.a[0].v}_${t.a[1].v}`, names); if (d) Object.assign(t, { op: 'name', v: `${t.a[0].v}_${t.a[1].v}`, a: [], d }); } return t; };
function math(text, broken = 0, names = null) {
  const at = text.indexOf('='), n = el('math'), tree = mark(read(text.slice(at + 1)), names), body = broken > 1 ? stack(tree) : draw(tree), left = text.slice(0, at).trim(), rate = at > 0 && slope(left, names), name = at > 0 ? [rate ? over(rate) : letters(left), op('=')] : [];
  n.setAttribute('displaystyle', 'true'); n.setAttribute('class', 'formula'); if (broken && at > 0) n.append(lines(name, [body])); else n.append(...name, body); return n;
}
const ready = window.document?.fonts?.load('16px "Traceboard Math"').catch(() => {}) || Promise.resolve();
ready.then(() => { ready.done = true; });
/* Sets formulas in their places, each { host, text, W, H, max }, as large as fits: first smaller, then on more lines. Without a formula that can be read, false. */
function fit(items) {
  const EASY = 12.5, LEAST = 11, set = (q, l, s) => { q.host.replaceChildren(q.m = math(q.text, l)); q.size = s; q.m.style.fontSize = s + 'px'; };
  let todo = items.filter(q => { try { read(q.text.slice(q.text.indexOf('=') + 1)); q.best = null; return true; } catch { q.host.textContent = q.text; return false; } });
  for (const l of [0, 1, 2]) {
    for (const q of todo) set(q, l, q.max);
    for (let i = 0; i < 6; i++) { for (const q of todo) { const r = q.m.getBoundingClientRect(), z = q.host.offsetWidth ? q.host.getBoundingClientRect().width / q.host.offsetWidth || 1 : 1; q.k = Math.min(q.W * z / r.width, q.H * z / r.height); } for (const q of todo) if (q.k < 1) { q.size *= Math.min(.99, q.k); q.m.style.fontSize = q.size + 'px'; } }
    for (const q of todo) if (!q.best || q.size > 1.05 * q.best[1]) q.best = [l, q.size]; todo = todo.filter(q => q.best[1] < EASY);
  }
  for (const q of items) if (q.best) { if (q.best[1] < LEAST) q.host.textContent = q.text; else if (q.size !== q.best[1]) set(q, ...q.best); }
  return items.every(q => q.best?.[1] >= LEAST);
}
/* What a card shows: the answer and the last line, without the factors that only change units. */
const face = e => `${e.answer} = ${e.show || e.lines.split('\n').pop().split(' = ')[1]}`;
/* Where a formula holds, in the same words on its page, in Methods and in the search. */
const note = e => [e?.approx && 'Approximate', e?.usual].filter(Boolean).join(' · ');
/* One quiet line under the formula: its limit and its source. A narrow line keeps only the arrow of the source; where the words still do not fit, a button opens both. */
function noteLine(host) {
  const tag = (name, cls, t) => { const n = document.createElement(name); n.className = cls; if (t) n.textContent = t; return n; };
  const link = (e, t) => { const a = tag('a', 'formulaSource', t); a.href = e.source.url; a.target = '_blank'; a.rel = 'noopener'; a.title = e.source.name; a.setAttribute('aria-label', `Source: ${e.source.name}, opens in a new tab`); a.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h9v9M18 6 7 17"/></svg>'); return a; };
  const line = host.appendChild(tag('div', 'formulaNote')); line.hidden = true;
  const tell = (e, back) => {
    const d = document.body.appendChild(tag('dialog', 'sheet modal labDialog formulaLimit')), top = tag('div', 'labTop'), h = tag('h2', '', e.name), shut = tag('button', 'minor', 'Close'); h.id = 'formula-limit'; shut.type = 'button'; d.setAttribute('aria-labelledby', h.id); top.append(h, shut); d.append(top, tag('p', '', note(e)), link(e, e.source.name));
    shut.addEventListener('click', () => d.close()); d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); }); d.showModal();
  };
  return e => {
    line.hidden = !e; line.replaceChildren(); if (!e) return; const words = note(e), t = tag('span', 'formulaWords', words); const from = link(e, 'Source'), fits = () => t.scrollWidth <= t.clientWidth; line.append(t, from); if (fits()) return; from.classList.add('short'); if (fits()) return;
    const b = tag('button', 'formulaMore', e.approx ? 'Approximate' : 'Limits'); b.type = 'button'; b.setAttribute('aria-label', e.approx ? 'Approximate: limits and source' : 'Limits and source'); b.setAttribute('aria-haspopup', 'dialog'); b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/></svg>'); b.addEventListener('click', () => tell(e, b)); line.replaceChildren(b);
  };
}
return { CHAPTERS, LIST, slope, math, parts, fit, ready, face, read, note, noteLine };
})();
