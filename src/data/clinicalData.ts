export interface ClinicalService {
  id: string;
  number: string;
  category: string;
  title: string;
  tagline: string;
  description: string;
  expectedOutcomes: string[];
  therapeuticSynergists: string[];
  clinicalFocus: string;
  idealFor: string;
  image?: string;
}

export interface ConsultationTier {
  id: string;
  name: string;
  badge?: string;
  duration: string;
  priceAUD: number;
  priceUSD: number;
  subtitle: string;
  description: string;
  features: string[];
  isPopular?: boolean;
}

export interface PatientReview {
  id: string;
  patientName: string;
  location: string;
  date: string;
  serviceFocus: string;
  rating: number;
  quoteTitle: string;
  reviewText: string;
  practitionerNote: string;
}

export interface ClinicalArticle {
  id: string;
  category: string;
  title: string;
  date: string;
  readTime: string;
  summary: string;
  author: string;
  authorRole: string;
  content: string[];
  keyTakeaways: string[];
  image?: string;
  type?: 'blog' | 'education';
}

export const PRACTITIONER_SELVI = {
  name: 'Selvi',
  title: 'Clinical Nutritionist & Supplement Specialist',
  credentials: 'RDN, AHPRA / Professional Clinical Reg.',
  experienceYears: '12+',
  consultationsDelivered: '2,800+',
  satisfactionRate: '98%',
  telehealthReach: 'Worldwide (Australia, USA, UK, NZ)',
  philosophyHeadline: 'Compassionate, Science-Driven Nutrition Rooted in Cellular Biochemistry',
  philosophyQuote:
    "My mission at JJ Nutrition is straightforward: to cut through contradictory internet trends, marketing hype, and generic diet dogma. Your body's biochemical pathways are as unique as your fingerprint. Whether you are dealing with chronic iron deficiency, an agonizing stomach ulcer, elevated cardiovascular markers, or debilitating fatigue, we look at where your cellular physiology is struggling and provide the exact cofactors required to heal.",
  zeroAIPromise:
    'At JJ Nutrition, you are never evaluated by an automated algorithm or AI chatbot. Every clinical protocol, dietary suggestion, and supplement dosage is personally authored and supervised by Selvi.',
  pillars: [
    {
      num: '01',
      title: 'Biochemical Individuality',
      desc: 'We examine unique nutrient pathways, gut microbiome balance, methylation cofactors, and genetic predispositions—never generic one-size-fits-all meal plans.',
    },
    {
      num: '02',
      title: 'Targeted Nutraceuticals',
      desc: 'Only therapeutic, pharmaceutical-grade supplements with verified bioavailability (true chelates, active coenzymes, standardized bio-actives).',
    },
    {
      num: '03',
      title: 'Food-as-Medicine Core',
      desc: 'Targeted nutraceuticals act as the acute catalyst, while therapeutic culinary foods anchor lifelong cellular vitality and metabolic resilience.',
    },
    {
      num: '04',
      title: 'Medication Safety Screening',
      desc: 'Every single nutrient recommendation is cross-checked against prescription medications (statins, SSRIs, blood thinners, PPIs) to ensure absolute safety.',
    },
  ],
};

export const CLINICAL_SERVICES: ClinicalService[] = [
  {
    id: 'cardiovascular-combo',
    number: '01',
    category: 'Cardiovascular',
    title: 'Heart Health Combo',
    tagline: 'Cardiovascular nutrition and practitioner-guided support tailored to your health profile.',
    image: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=80',
    description:
      'A practitioner-guided cardiovascular nutrition protocol designed to work alongside your GP and regular medical care, focusing on heart-supportive whole foods, dietary fat balance, and lifestyle habits.',
    expectedOutcomes: [
      'Practical cardiovascular nutrition strategies to support healthy circulation and blood pressure habits',
      'Guided dietary planning aimed at supporting balanced lipid markers and sustained daily vitality',
      'Individualised practitioner review coordinated alongside your existing medical care',
    ],
    therapeuticSynergists: [
      'Cardiovascular Nutrition',
      'Practitioner-Guided Support',
      'Individualised Assessment',
    ],
    clinicalFocus: 'Heart-supportive nutrition, dietary balance, and practitioner-guided care.',
    idealFor: 'Individuals seeking structured cardiovascular nutrition support alongside guidance from their GP.',
  },
  {
    id: 'detox-weight-loss',
    number: '02',
    category: 'Metabolic & Detox',
    title: 'Detox and Weight Loss',
    tagline: 'Sustainable nutrition and metabolic support tailored for realistic, steady progress.',
    image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
    description:
      'A structured, food-first metabolic support protocol focusing on sustainable nutrition, balanced meal timing, and gentle dietary habits that support healthy liver function and steady energy without extreme restrictions.',
    expectedOutcomes: [
      'Sustainable nutrition habits designed to support healthy weight management over time',
      'Balanced meal planning aimed at supporting steady energy and fewer post-meal slumps',
      'Practitioner-guided metabolic and digestive support tailored to your daily routine',
    ],
    therapeuticSynergists: [
      'Sustainable Nutrition',
      'Metabolic Support',
      'Practitioner-Guided Care',
    ],
    clinicalFocus: 'Sustainable dietary habits, metabolic balance, and steady energy support.',
    idealFor: 'Individuals seeking realistic, practitioner-guided nutrition for metabolic balance and weight management.',
  },
  {
    id: 'bone-health',
    number: '03',
    category: 'Structural',
    title: 'Bone Health',
    tagline: 'Supporting bone strength, muscle comfort, collagen nutrition, massage techniques, and exercise.',
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1200&q=80',
    description:
      'A comprehensive approach focused on supporting bone strength while addressing muscle weakness and pain through targeted nutrition, specific practitioner-guided supplementation, practitioner-grade collagen powder, collagen-supporting foods, massage techniques, and tailored exercise suggestions.',
    expectedOutcomes: [
      'Support for bone strength and skeletal resilience through targeted nutrition and specific supplementation',
      'Practical strategies to help address muscle weakness and discomfort using massage techniques and exercise suggestions',
      'Incorporation of practitioner-grade collagen powder alongside collagen-supporting whole foods',
    ],
    therapeuticSynergists: [
      'Practitioner-Grade Collagen Powder',
      'Collagen-Supporting Foods',
      'Massage & Exercise Suggestions',
    ],
    clinicalFocus: 'Bone strength, muscle comfort, collagen nutrition, and supportive movement.',
    idealFor: 'Individuals looking to support bone strength, ease muscle weakness or discomfort, and build resilient daily habits.',
  },
  {
    id: 'energy-enhancement',
    number: '04',
    category: 'Cellular Energy',
    title: 'Energy Enhancement',
    tagline: 'Individualised nutritional interventions and practitioner-guided supplements selected after consultation.',
    image: 'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=1200&q=80',
    description:
      'Addresses persistent tiredness and low stamina through a thorough clinical consultation, where nutritional interventions and practitioner-guided supplements are carefully selected according to your individual needs and medical context.',
    expectedOutcomes: [
      'Targeted dietary strategies aimed at supporting steadier morning-to-evening energy',
      'Individualised interventions and supplements selected after a full clinical consultation',
      'Practical lifestyle and meal adjustments designed to help reduce afternoon sluggishness',
    ],
    therapeuticSynergists: [
      'Individualised Assessment',
      'Therapeutic Nutrition',
      'Practitioner-Guided Supplements',
    ],
    clinicalFocus: 'Individualised energy support, restorative nutrition, and post-consultation supplement selection.',
    idealFor: 'Individuals experiencing ongoing tiredness or low stamina who want interventions tailored to their specific needs.',
  },
  {
    id: 'insomnia-support',
    number: '05',
    category: 'Neurological & Sleep',
    title: 'Insomnia Support',
    tagline: 'Practitioner-only nutraceuticals, herbal tea combinations, and stress-management techniques.',
    image: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
    description:
      'A calming evening and sleep-supportive protocol combining practitioner-only nutraceuticals, tailored teas and herbal combinations, and practical stress-management techniques to help support restful sleep.',
    expectedOutcomes: [
      'Structured evening wind-down routines using stress-management techniques and herbal tea combinations',
      'Individualised support with practitioner-only nutraceuticals selected following consultation',
      'Nutritional guidance aimed at supporting calmer nights and more refreshed mornings',
    ],
    therapeuticSynergists: [
      'Practitioner-Only Nutraceuticals',
      'Teas & Herbal Combinations',
      'Stress-Management Techniques',
    ],
    clinicalFocus: 'Restorative sleep habits, herbal combinations, and stress-management support.',
    idealFor: 'Individuals experiencing difficulty winding down at night or interrupted sleep seeking gentle, structured support.',
  },
  {
    id: 'anxiety-support',
    number: '06',
    category: 'Neurological & Sleep',
    title: 'Anxiety Support',
    tagline: 'Food, practitioner-only supplements, and techniques intended to calm a racing mind and support stable energy.',
    image: 'https://images.unsplash.com/photo-1514733670139-4d87a1941d55?auto=format&fit=crop&w=1200&q=80',
    description:
      'Designed to support positive mental wellbeing through nourishing food strategies, practitioner-only supplements, and practical calming techniques intended to quiet a racing mind while maintaining stable daily energy—complementing your regular medical or psychological care.',
    expectedOutcomes: [
      'Food and lifestyle strategies intended to help calm a racing mind without energy crashes',
      'Practitioner-only supplements selected individually to support calm focus and steady daily energy',
      'Practical grounding techniques designed to complement your ongoing healthcare',
    ],
    therapeuticSynergists: [
      'Nourishing Food Strategies',
      'Practitioner-Only Supplements',
      'Mind-Calming Techniques',
    ],
    clinicalFocus: 'Calming a racing mind, stable daily energy, and practitioner-guided nutritional care.',
    idealFor: 'People seeking gentle food, supplement, and calming-technique support for a busy or overwhelmed mind.',
  },
  {
    id: 'ulcer-healing',
    number: '07',
    category: 'Gastrointestinal',
    title: 'Ulcer Management & Healing Support',
    tagline: 'Collaborative support involving your GP, soothing foods, practitioner-only supplements, and specific probiotics.',
    image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80',
    description:
      'A collaborative digestive care protocol designed to work alongside your GP, combining gentle, stomach-soothing foods, practitioner-only supplements, and specific probiotics selected to support upper-gut comfort and recovery.',
    expectedOutcomes: [
      'Coordinated nutrition planning that works safely alongside your GP’s medical management',
      'Gentle meal guidance designed to minimise irritation and support digestive comfort',
      'Targeted use of practitioner-only supplements and specific probiotics tailored to your needs',
    ],
    therapeuticSynergists: [
      'GP-Coordinated Care',
      'Soothing Therapeutic Foods',
      'Practitioner-Only Supplements & Probiotics',
    ],
    clinicalFocus: 'GP-aligned digestive support, gentle foods, and targeted probiotic care.',
    idealFor: 'Individuals managing gastric discomfort or ulcer recovery who want nutritional support alongside their GP.',
  },
  {
    id: 'alcohol-weaning',
    number: '08',
    category: 'Recovery & Support',
    title: 'Alcohol Weaning Support',
    tagline: 'Counselling (separate 30-min session, AUD $100), appropriate food, practitioner-only supplements & exercise.',
    image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?auto=format&fit=crop&w=1200&q=80',
    description:
      'Structured support for individuals reducing or weaning off alcohol through dedicated counselling, appropriate nourishing foods, practitioner-only supplements, and regular exercise. Please note: counselling is booked as a separate 30-minute session costing AUD $100 and is not silently added to another consultation.',
    expectedOutcomes: [
      'Dedicated 30-minute counselling session (booked separately at AUD $100) for structured behavioural support',
      'Appropriate food and exercise guidance to support physical recovery and daily routine stability',
      'Practitioner-only supplements selected after assessment to support nutritional replenishment',
    ],
    therapeuticSynergists: [
      'Counselling (Separate 30-min · AUD $100)',
      'Appropriate Food & Exercise',
      'Practitioner-Only Supplements',
    ],
    clinicalFocus: 'Structured counselling, nutritional replenishment, appropriate food, and exercise.',
    idealFor: 'Individuals reducing alcohol intake who want transparent, separate counselling (30 min · AUD $100) plus nutrition support.',
  },
  {
    id: 'iron-deficiency',
    number: '09',
    category: 'Haematology',
    title: 'Iron Deficiency / Anaemia',
    tagline: 'Addressing tiredness through an appropriate form of iron alongside targeted food and nutrition.',
    image: 'https://images.unsplash.com/photo-1541344999736-83eca272f6fc?auto=format&fit=crop&w=1200&q=80',
    description:
      'Focused on addressing ongoing tiredness and low iron levels by pairing an appropriate, well-tolerated form of iron—selected after reviewing your pathology with your GP—alongside iron-supporting food and nutrition strategies.',
    expectedOutcomes: [
      'Guided selection of an appropriate form of iron tailored to your tolerance and pathology',
      'Practical food and meal-pairing nutrition to support healthy dietary iron intake',
      'Measured support aimed at helping address tiredness and everyday fatigue alongside medical care',
    ],
    therapeuticSynergists: [
      'Appropriate Form of Iron',
      'Iron-Supporting Food & Nutrition',
      'Meal-Pairing Guidance',
    ],
    clinicalFocus: 'Addressing tiredness, appropriate iron selection, and iron-supportive nutrition.',
    idealFor: 'Individuals experiencing tiredness or low iron levels seeking an appropriate iron option and food-based support.',
  },
  {
    id: 'prostate-health',
    number: '10',
    category: 'Endocrine & Men',
    title: 'Prostate Health',
    tagline: 'Weight-management techniques and nutritional support for prostate health and urinary continence.',
    image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=1200&q=80',
    description:
      'A practical men’s health protocol focusing on weight-loss and weight-management techniques alongside targeted nutrition to support prostate health and urinary continence. Where appropriate after individual assessment, practitioner-guided supplementation may also be prescribed.',
    expectedOutcomes: [
      'Sustainable weight-loss and weight-management techniques to reduce pelvic and metabolic strain',
      'Nutritional and lifestyle guidance aimed at supporting prostate health and urinary continence',
      'General supplementation prescribed only where appropriate following individual assessment',
    ],
    therapeuticSynergists: [
      'Weight-Management Techniques',
      'Prostate & Urinary Continence Support',
      'Assessment-Based Supplementation',
    ],
    clinicalFocus: 'Weight-management techniques, prostate health, urinary continence, and post-assessment care.',
    idealFor: 'Men seeking weight-management strategies and nutritional support for prostate health and urinary continence.',
  },
];

export const CONSULTATION_TIERS: ConsultationTier[] = [
  {
    id: '30-min-consult',
    name: '30-Minute Consultation',
    duration: '30 Minutes',
    priceAUD: 100,
    priceUSD: 100,
    subtitle: 'Focused 1-on-1 Clinical Nutrition & Protocol Review',
    description:
      'A focused 30-minute telehealth consultation with Practitioner Selvi to review your primary health concerns, pathology or medications, and receive a clear, tailored nutritional plan.',
    features: [
      '30-minute 1-on-1 direct telehealth video or phone consultation with Selvi',
      'Targeted review of primary symptoms, diet, and key medications',
      'Personalised food-as-medicine guidance and practitioner-only supplement advice where appropriate',
      'Concise post-consultation clinical summary via email',
      'Separate 30-minute Alcohol Counselling session also available at AUD $100',
    ],
  },
  {
    id: '60-min-consult',
    name: '60-Minute Consultation',
    badge: 'MOST COMPREHENSIVE',
    duration: '60 Minutes',
    priceAUD: 200,
    priceUSD: 200,
    subtitle: 'Comprehensive Biochemical Assessment & Personalised Protocol',
    description:
      'An in-depth 60-minute clinical consultation covering your complete health history, pathology results, medication safety screening, and a personalised nutrition and lifestyle roadmap.',
    features: [
      '60-minute comprehensive 1-on-1 telehealth consultation with Practitioner Selvi',
      'In-depth analysis of health history, symptoms, diet, and pathology/bloodwork',
      'Medication-nutrient interaction and safety screening alongside your GP care',
      'Personalised biochemical & nutritional protocol tailored to your goals',
      'Written Clinical Summary & Action Plan provided after your session',
      '14 days of direct email follow-up support for protocol clarification',
    ],
    isPopular: true,
  },
];

export const PATIENT_REVIEWS: PatientReview[] = [
  {
    id: 'asha-r',
    patientName: 'Asha R.',
    location: 'Melbourne, Australia',
    date: 'March 14, 2026',
    serviceFocus: 'Energy Enhancement & Gut Recovery',
    rating: 5,
    quoteTitle: 'Transformed my daily energy within four weeks!',
    reviewText:
      'I had been struggling with chronic fatigue and stubborn digestive issues for nearly two years. Doctors told me my blood tests were "normal", but I could barely make it through the workday. Selvi took the time to truly listen and examine my symptoms clinically. Her targeted protocol and supplement adjustments completely transformed my daily energy within four weeks. I finally feel like myself again. Selvi\'s depth of knowledge is unmatched!',
    practitionerNote:
      'Asha was a pleasure to support. By addressing cellular mitochondrial cofactors and restoring her mucosal lining, her body naturally regained metabolic stamina.',
  },
  {
    id: 'david-k',
    patientName: 'David K.',
    location: 'Sydney, Australia',
    date: 'February 28, 2026',
    serviceFocus: 'Heart Health Combo',
    rating: 5,
    quoteTitle: 'Triglycerides dropped and my cardiologist was impressed',
    reviewText:
      'After my routine physical showed elevated triglycerides and arterial stiffness markers, I booked a Standard Consultation with Selvi. Her explanation of CoQ10 ubiquinol and specific EPA/DHA ratios was eye-opening. Three months on her protocol and my follow-up blood lipid panel showed a dramatic improvement. No side effects, just pure clinical nutrition that works.',
    practitionerNote:
      'David followed his cardiovascular cofactor protocol with exemplary discipline. The reduction in lipid peroxidative stress speaks for itself.',
  },
  {
    id: 'elena-m',
    patientName: 'Elena M.',
    location: 'California, USA',
    date: 'January 19, 2026',
    serviceFocus: 'Iron Deficiency / Anaemia',
    rating: 5,
    quoteTitle: 'Finally an iron protocol that didn\'t hurt my stomach',
    reviewText:
      'Standard pharmacy iron tablets caused me severe constipation and cramps for years, yet my ferritin remained stuck at 14. Selvi introduced me to iron bisglycinate chelate with apolactoferrin and absorption timing adjustments. In just 8 weeks, my ferritin reached 58 and I can hike up hills without feeling out of breath. Cannot recommend JJ Nutrition enough!',
    practitionerNote:
      'Elena is living proof that nutrient form matters just as much as dosage. Chelated bisglycinate bypassed her mucosal barrier irritation safely.',
  },
  {
    id: 'marcus-t',
    patientName: 'Marcus T.',
    location: 'Auckland, New Zealand',
    date: 'December 12, 2025',
    serviceFocus: 'Ulcer Management & Healing Support',
    rating: 5,
    quoteTitle: 'Relief from relentless stomach burning in 3 weeks',
    reviewText:
      'Dealing with a duodenal ulcer and gastritis was agonizing. Selvi\'s targeted zinc carnosine, DGL, and soothing meal sequencing allowed my stomach lining to finally heal. The burning pain subsided within weeks. Her compassionate approach made all the difference.',
    practitionerNote:
      'Targeted epithelial mucosal healing cofactors provide the restorative biological environment stomach lining cells need to regenerate.',
  },
  {
    id: 'sarah-l',
    patientName: 'Sarah L.',
    location: 'London, UK',
    date: 'November 22, 2025',
    serviceFocus: 'Insomnia Support',
    rating: 5,
    quoteTitle: 'Sleeping 7.5 hours uninterrupted for the first time in years',
    reviewText:
      'I used to wake up every night between 2 and 3 AM with racing thoughts. The Quick Consultation first gave me immediate dosage shifts, followed by a Standard Consult where Selvi rebuilt my circadian neurotransmitters with magnesium threonate and phytomelatonin precursors. I am sleeping soundly and waking clear-headed.',
    practitionerNote:
      'Resynchronizing Sarah\'s neurochemical GABA pathway and blunting nocturnal cortisol was the biological key to deep delta sleep architecture.',
  },
  {
    id: 'robert-p',
    patientName: 'Robert P.',
    location: 'Texas, USA',
    date: 'October 30, 2025',
    serviceFocus: 'Prostate Health',
    rating: 5,
    quoteTitle: 'Nighttime bathroom trips reduced from 4 times to 1',
    reviewText:
      'At 54, waking up 4 times every night was ruining my work life. Selvi\'s prostate protocol with standardized saw palmetto, beta-sitosterol, and bioavailable zinc worked wonders within 6 weeks. Selvi is respectful, methodical, and deeply knowledgeable.',
    practitionerNote:
      'Saw palmetto sterols paired with targeted zinc micro-nutrition directly stabilized Robert\'s glandular pelvic comfort.',
  },
];

export const CLINICAL_BLOGS: ClinicalArticle[] = [
  {
    id: 'gut-brain-axis-anxiety',
    type: 'blog',
    category: 'Neurological Health',
    title: 'The Gut-Brain Axis in Anxiety: Evidence-Based Nutritional Protocols',
    date: 'NOV 2026',
    readTime: '6 min read',
    summary:
      'Explore how enteric neurotransmitter synthesis, vagal nerve communication, and microbiome integrity dictate central nervous calm and panic susceptibility.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&q=80',
    content: [
      'Over 90% of the body’s serotonin and a substantial fraction of circulating GABA are synthesized within the gastrointestinal tract. When intestinal mucosal integrity is degraded or dysbiosis prevails, inflammatory cytokines cross the gut-vascular barrier and activate microglial neuroinflammation in the brain.',
      'Clinical nutrition addresses anxiety not as a purely psychological phenomenon, but as a biological dialogue between the microbiome, the vagus nerve, and neuro-endocrine receptors. By providing therapeutic cofactors—such as active Pyridoxal-5-Phosphate, suntheanine-grade L-Theanine, and gut-soothing adaptogens—we can restore parasympathetic tone and alleviate autonomic nervous trembling.',
      'Practical dietary intervention begins with eliminating hidden excitoneurotoxins and stabilizing glycemic peaks that trigger emergency epinephrine surges. Food is the foundation upon which nervous system resilience is permanently rebuilt.',
    ],
    keyTakeaways: [
      'Enteric serotonin and GABA synthesis depend directly on mucosal gut integrity.',
      'Microbiome dysbiosis stimulates vagal neuroinflammatory signaling.',
      'L-Theanine and active P-5-P cofactors safely up-regulate calming alpha brainwaves.',
    ],
  },
  {
    id: 'restoring-ferritin-iron-protocols',
    type: 'blog',
    category: 'Haematology & Energy',
    title: 'Restoring Ferritin: Why Traditional Iron Pills Fail & How Bioavailable Protocols Work',
    date: 'NOV 2026',
    readTime: '7 min read',
    summary:
      'Why standard ferrous sulfate causes severe gastric distress, and how chelated bisglycinate with apolactoferrin optimizes deep cellular iron storage.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80',
    content: [
      'Millions of individuals are prescribed harsh ferrous sulfate tablets, only to experience unbearable constipation, dark stool, and nausea, while their serum ferritin remains stubbornly below 20 ng/mL. Traditional inorganic iron salts trigger hydroxyl free-radical cascades in the gut lumen, causing inflammation and triggering the liver to secrete hepcidin.',
      'Hepcidin actively blocks iron absorption channels in the duodenum. As a result, increasing the dose of standard iron only increases gastrointestinal misery rather than resolving the deficiency.',
      'True clinical resolution requires gentle amino-acid chelates (such as Iron Bisglycinate Ferrochel®) that pass intact through the stomach without oxidizing. Pairing this with apolactoferrin—an iron-binding glycoprotein—directs iron safely into marrow receptor sites while bypassing bacterial feeding pathways in the colon.',
    ],
    keyTakeaways: [
      'Inorganic iron salts trigger hepcidin elevation, which shuts down intestinal iron uptake.',
      'Chelated iron bisglycinate eliminates constipation and gastric nausea.',
      'Apolactoferrin maximizes intracellular transport into deep ferritin stores.',
    ],
  },
  {
    id: 'mitochondrial-energy-chronic-fatigue',
    type: 'blog',
    category: 'Cellular Biochemistry',
    title: 'Cellular Mitochondrial Energy & Chronic Fatigue: CoQ10 & Carnitine Synergy',
    date: 'OCT 2026',
    readTime: '6 min read',
    summary:
      'Unlocking electron transport chain efficiency, ATP resynthesis, and targeted micronutrient cofactors to overcome unrelenting morning-to-night exhaustion.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1616683693504-3ea7e9ad6fec?auto=format&fit=crop&w=800&q=80',
    content: [
      'Chronic daily fatigue is rarely a lack of willpower; at its root, it is an energetic defect occurring inside the inner mitochondrial membrane where adenosine triphosphate (ATP) is generated.',
      'When cellular toxins, chronic stress, or post-viral states deplete ubiquinol and acetyl-L-carnitine, long-chain fatty acids cannot cross into the mitochondrial matrix for beta-oxidation. The cell starves for usable chemical energy despite high calorie consumption.',
      'Administering bioactive ubiquinol alongside D-ribose and magnesium malate provides the precise molecular substrate required to recharge adenylate energy pools within weeks.',
    ],
    keyTakeaways: [
      'Ubiquinol acts as the essential rate-limiting electron donor in complexes I and II.',
      'Acetyl-L-Carnitine shuttles essential fatty acids across mitochondrial membranes.',
      'Active methylation cofactors clear metabolic bottlenecks causing morning brain fog.',
    ],
  },
  {
    id: 'hormone-thyroid-nutrient-cofactors',
    type: 'blog',
    category: 'Endocrine & Thyroid',
    title: 'Hormone & Thyroid Nutrient Cofactors: Selenium, Zinc & Tyrosine Dynamics',
    date: 'OCT 2026',
    readTime: '5 min read',
    summary:
      'Why T4 to T3 conversion frequently stalls in peripheral tissues, and how specific mineral ratios restore metabolic hormone receptivity.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=800&q=80',
    content: [
      'Many individuals with sluggish metabolism receive lab reports stating their Thyroid Stimulating Hormone (TSH) is normal, yet experience thinning hair, cold extremities, and stubborn weight resistance.',
      'The thyroid gland predominantly produces inactive thyroxine (T4). Converting T4 into active triiodothyronine (T3) requires selenoprotein deiodinase enzymes located in the liver and gut mucosa.',
      'In the presence of selenium deficiency or systemic inflammatory cytokines, T4 is shunted into reverse T3 (rT3), an inert decoy that clogs cellular receptors. Replenishing selenomethionine and zinc glycinate unblocks active conversion.',
    ],
    keyTakeaways: [
      'Deiodinase enzymes require bioavailable selenium to convert inactive T4 to active T3.',
      'Elevated reverse T3 acts as an antagonist at the cellular nuclear receptor level.',
      'Zinc and L-Tyrosine are foundational cofactors for native thyroid hormone synthesis.',
    ],
  },
  {
    id: 'circadian-nutrition-deep-sleep',
    type: 'blog',
    category: 'Sleep Architecture',
    title: 'Circadian Nutrition for Deep Sleep: GABA, Magnesium & Melatonin Precursors',
    date: 'SEP 2026',
    readTime: '6 min read',
    summary:
      'Clinical nutrition focused on central nervous system down-regulation, nocturnal cortisol blunting, and neurochemical precursors for uninterrupted delta sleep.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1512069772995-ec65ed45afd6?auto=format&fit=crop&w=800&q=80',
    content: [
      'Fragmented nocturnal sleep and waking abruptly at 2:00 or 3:00 AM are hallmark indications of nocturnal cortisol surges, reactive hypoglycemia, or insufficient inhibitory GABAergic tone.',
      'Magnesium L-Threonate is one of the few mineral compounds capable of crossing the blood-brain barrier to bind NMDA receptors and calm neurological excitability.',
      'Paired with phytomelatonin from tart cherry and L-theanine, evening nutritional sequencing helps orchestrate deep stage-3 and stage-4 delta slow-wave sleep cycles.',
    ],
    keyTakeaways: [
      'Magnesium L-Threonate safely crosses the blood-brain barrier to quiet neuronal firing.',
      'Phosphatidylserine blunts nighttime cortisol surges responsible for 3 AM awakenings.',
      'Tart cherry provides bioidentical phytomelatonin and anthocyanin antioxidants.',
    ],
  },
  {
    id: 'cardiovascular-longevity-coq10',
    type: 'blog',
    category: 'Cardiovascular Health',
    title: 'Cardiovascular Longevity: Endothelial Nitric Oxide & Lipid Protection',
    date: 'SEP 2026',
    readTime: '8 min read',
    summary:
      'A clinical exploration of endothelial nitric oxide synthase, lipid particle peroxidation, and mitochondrial cardioprotection.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1505576399279-565b52d4ac71?auto=format&fit=crop&w=800&q=80',
    content: [
      'Arterial stiffness is not an inevitable consequence of aging; it is an active biochemical process driven by endothelial glycoxidation and depleted mitochondrial energy in vascular smooth muscle cells.',
      'Ubiquinol—the active, reduced electron-donor form of Coenzyme Q10—is crucial for preventing the oxidation of circulating LDL particles. Oxidized LDL, not native cholesterol, is what initiates macrophage foam-cell cascade in vascular linings.',
      'When high-potency molecularly distilled EPA and DHA fatty acids are administered alongside Ubiquinol and Vitamin K2 (MK-7), endothelial nitric oxide synthase is stimulated, restoring arterial compliance and healthy blood flow dynamics.',
    ],
    keyTakeaways: [
      'Lipid peroxidation, rather than raw cholesterol number, triggers vascular inflammation.',
      'Ubiquinol provides critical electron donation to prevent arterial plaque formation.',
      'Vitamin K2 ensures calcium is directed into bones rather than arterial walls.',
    ],
  },
  {
    id: 'mucosal-barrier-restoration-ulcers',
    type: 'blog',
    category: 'Gastrointestinal Care',
    title: 'Mucosal Barrier Restoration: Clinical Protocols for Ulcers and Gastric Healing',
    date: 'AUG 2026',
    readTime: '6 min read',
    summary:
      'How zinc-carnosine, demulcent herbs, and anti-inflammatory meal pacing allow damaged stomach epithelial tissue to regenerate.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1514733670139-4d87a1941d55?auto=format&fit=crop&w=800&q=80',
    content: [
      'The gastric mucosal barrier is one of the most rapidly regenerating tissues in the human body, replacing its entire cellular lining every 3 to 5 days under healthy physiological conditions. However, chronic stress, NSAID usage, and H. pylori colonization impair this natural restitution cycle.',
      'Zinc L-Carnosine is a unique chelate molecule that adheres directly to inflammatory ulcer lesions, resisting breakdown by gastric stomach acid. It stimulates local heat-shock proteins (HSP70) and insulin-like growth factors to accelerate epithelial repair.',
      'When combined with Deglycyrrhizinated Licorice (DGL) chewables taken before meals, the natural mucus-secreting goblet cells are activated, providing a physical protective barrier against hydrochloric acid while the deeper submucosa heals.',
    ],
    keyTakeaways: [
      'Zinc L-Carnosine adheres directly to damaged gastric lesions to trigger cellular repair.',
      'DGL stimulates natural goblet cell mucus secretion without raising blood pressure.',
      'Gentle dietary pacing and avoiding thermal/acidic triggers protects newly formed tissue.',
    ],
  },
];

export const CLINICAL_EDUCATION: ClinicalArticle[] = [
  {
    id: 'interpreting-functional-blood-biomarkers',
    type: 'education',
    category: 'Diagnostic Science',
    title: 'How to Interpret Functional Blood Biomarkers: Beyond "Normal" Reference Ranges',
    date: 'NOV 2026',
    readTime: '8 min read',
    summary:
      'Why standard laboratory reference ranges represent statistical disease averages rather than optimal cellular function, and how functional thresholds detect metabolic drift years early.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1200&q=80',
    content: [
      'When patients are told their routine blood tests are "completely normal" despite experiencing chronic fatigue, brain fog, or digestive issues, they are often encountering the fundamental limitation of standard reference ranges.',
      'Standard lab reference ranges are calculated using a bell-curve statistical average of the general population visiting hospitals and diagnostic centers—a population that includes many individuals suffering from unmanaged subclinical illness.',
      'In functional clinical nutrition, we evaluate narrow, optimal physiological ranges. For instance, while standard serum ferritin may be considered normal at 15 ng/mL, cellular mitochondrial enzyme activity requires optimal ferritin levels of 50–90 ng/mL.',
      'By examining optimal ranges for fasting insulin, hs-CRP, homocysteine, vitamin D3, and full thyroid panels, practitioners can identify metabolic drift long before irreversible pathology occurs.',
    ],
    keyTakeaways: [
      'Standard lab ranges represent broad population averages, not optimal vitality.',
      'Functional ranges detect subclinical nutrient depletions years before illness.',
      'Optimal biomarker monitoring empowers proactive, individualized health preservation.',
    ],
  },
  {
    id: 'nutraceutical-bioavailability-chelation',
    type: 'education',
    category: 'Pharmacology & Quality',
    title: 'Understanding Pharmaceutical-Grade Nutraceutical Bioavailability & Chelation',
    date: 'NOV 2026',
    readTime: '6 min read',
    summary:
      'Why synthetic oxides and carbonates offer poor bioavailability, and how amino acid chelates, liposomal spheres, and active coenzyme forms maximize cellular absorption.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80',
    content: [
      'The effectiveness of a therapeutic supplement is dictated not by the dosage printed on the label, but by the percentage of that molecule that survives gastric acid, enters systemic circulation, and is transported into the target cell.',
      'Common commercial supplements utilize inorganic mineral salts like magnesium oxide or zinc sulfate. These compounds possess low ionic stability and absorb at rates as low as 4%, often causing severe osmotic diarrhea and gastrointestinal cramping.',
      'In contrast, pharmaceutical-grade practitioner nutraceuticals employ organic bisglycinate chelates—where mineral atoms are bound to glycine amino acids. This prevents competition with other dietary minerals and enables passive absorption through intestinal peptide channels.',
    ],
    keyTakeaways: [
      'Inorganic mineral forms frequently yield less than 10% bioavailability.',
      'Amino acid chelates bypass common digestive blockages without gastric irritation.',
      'Practitioner-grade testing guarantees absence of heavy metals and verified active isomer purity.',
    ],
  },
  {
    id: 'biochemical-individuality-foundations',
    type: 'education',
    category: 'Clinical Epigenetics',
    title: 'Foundations of Metabolic & Biochemical Individuality: Why One Diet Never Fits All',
    date: 'OCT 2026',
    readTime: '7 min read',
    summary:
      'Exploring Dr. Roger Williams\' landmark framework of biochemical individuality—how unique enzyme kinetics, methylation rates, and digestive capacities define your nutrient needs.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=800&q=80',
    content: [
      'No two human bodies possess identical internal anatomy, enzyme kinetics, or cellular receptor densities. First articulated by biochemist Dr. Roger Williams, the principle of biochemical individuality demonstrates that nutritional requirements can vary up to forty-fold between healthy individuals.',
      'A diet celebrated for improving one person’s cardiovascular markers may trigger inflammatory lipid cascades or digestive distress in another due to variances in ApoE genotypes, gallbladder bile flow, or histamine clearance pathways.',
      'Practitioner-led clinical nutrition rejects dogma-driven universal diets in favor of targeted metabolic profiling. We identify your unique biochemical baseline and tailor dietary inputs to harmonize with your physiology.',
    ],
    keyTakeaways: [
      'Nutrient absorption and enzymatic turnover vary substantially across individuals.',
      'One-size-fits-all diet trends ignore fundamental genetic and epigenetic differences.',
      'Sustainable wellness requires tailoring macro- and micronutrients to individual biology.',
    ],
  },
  {
    id: 'whole-food-density-vs-synthetic',
    type: 'education',
    category: 'Nutritional Biochemistry',
    title: 'Whole-Food Nutrient Density vs. Synthetic Fortification: The Bioactive Difference',
    date: 'OCT 2026',
    readTime: '5 min read',
    summary:
      'The critical difference between isolated synthetic vitamins and whole-food complexes accompanied by natural bioflavonoid, mineral, and enzymatic co-factors.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
    content: [
      'In nature, vitamins never appear as isolated chemical crystals. Vitamin C, for instance, exists in whole plants as an intricate biological complex including ascorbic acid, bioflavonoids, rutin, ascorbinogen, and tyrosinase.',
      'Isolated synthetic ascorbic acid, frequently derived from genetically modified corn starch treated with sulfuric acid, lacks these natural synergistic co-factors. Without them, the human body must draw upon its own internal mineral reserves to utilize the isolated molecule.',
      'Prioritizing whole-food nutritional density ensures the human microbiome receives intact fiber matrices, polyphenol antioxidants, and bio-available trace minerals in the ratios evolution intended.',
    ],
    keyTakeaways: [
      'Whole foods provide intricate synergies of coenzymes and bioflavonoids.',
      'Synthetic isolates often lack the biological chaperones required for intracellular transport.',
      'A whole-food foundation dramatically improves the efficacy of targeted nutraceuticals.',
    ],
  },
  {
    id: 'gut-microbiome-scfa-science',
    type: 'education',
    category: 'Microbiome Medicine',
    title: 'The Science of Gut Microbiome & Short-Chain Fatty Acids (SCFAs)',
    date: 'SEP 2026',
    readTime: '7 min read',
    summary:
      'How microbial fermentation of prebiotic fibers yields acetate, propionate, and butyrate to fuel colonocytes, modulate immunity, and govern metabolic signaling.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1550989460-0adc9554f529?auto=format&fit=crop&w=800&q=80',
    content: [
      'Your gut microbiome contains trillions of symbiotic microorganisms that function as an active metabolic organ, fermenting non-digestible soluble fibers into beneficial short-chain fatty acids (SCFAs).',
      'Butyrate serves as the primary metabolic fuel for colon epithelial cells, accounting for over 70% of their total energy needs. It upregulates tight junction claudin proteins, preventing systemic endotoxemia caused by lipopolysaccharide (LPS) leakage.',
      'Meanwhile, circulating propionate and acetate signal through G-protein coupled receptors (GPR41/43) in the liver and adipose tissue to regulate lipid storage, enhance insulin sensitivity, and quell systemic inflammation.',
    ],
    keyTakeaways: [
      'Butyrate is the essential metabolic fuel required for intestinal tight-junction integrity.',
      'SCFAs actively down-regulate inflammatory NF-kB signaling pathways.',
      'Diversifying dietary prebiotic fiber directly expands microbial resilience and metabolic rate.',
    ],
  },
  {
    id: 'elimination-reintroduction-protocols',
    type: 'education',
    category: 'Clinical Protocols',
    title: 'Navigating Elimination & Reintroduction Protocols for Food Sensitivities',
    date: 'SEP 2026',
    readTime: '6 min read',
    summary:
      'A structured, clinician-guided methodology to systematically identify hidden IgG and non-IgE immune sensitivities without triggering psychological food fear.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
    content: [
      'Food sensitivities are delayed immune reactions that can manifest up to 72 hours following ingestion, triggering migraines, joint stiffness, eczema, or brain fog that patients rarely connect to their diet.',
      'A clinician-monitored elimination diet remains the gold standard diagnostic tool. By removing high-immunogenic triggers for 21 to 28 days, circulating antibody-antigen complexes clear and gastrointestinal mucosal inflammation subsides.',
      'The critical second phase—methodical single-food reintroduction—allows accurate pinpointing of true physiological triggers while ensuring the diet returns to maximum biodiversity without unnecessary permanent restrictions.',
    ],
    keyTakeaways: [
      'Delayed food sensitivities often manifest up to 72 hours after consumption.',
      'The 28-day elimination phase allows circulating immune complexes to clear.',
      'Systematic reintroduction isolates specific triggers while preserving long-term dietary diversity.',
    ],
  },
  {
    id: 'stress-physiology-cortisol-depletion',
    type: 'education',
    category: 'Endocrine & Stress',
    title: 'Stress Physiology, Cortisol Surges & Micronutrient Depletion Mechanisms',
    date: 'AUG 2026',
    readTime: '6 min read',
    summary:
      'How sustained activation of the hypothalamic-pituitary-adrenal (HPA) axis accelerates urinary excretion of magnesium, zinc, and B vitamins, causing cellular fatigue.',
    author: 'Practitioner Selvi, RDN',
    authorRole: 'Clinical Nutritionist & Supplement Specialist',
    image: 'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=800&q=80',
    content: [
      'When the brain perceives prolonged psychosocial or physiological distress, the adrenal glands pump cortisol and catecholamines into the bloodstream to mobilize emergency glucose.',
      'This chronic fight-or-flight cascade induces a state of metabolic hyper-consumption. Cortisol accelerates the renal excretion of intracellular magnesium, rapidly consumes zinc during protein synthesis, and exhausts active methylated B-vitamins needed for neurotransmitter recycling.',
      'Over time, this creates a state of cellular depletion where the nervous system remains hyper-vigilant while the body lacks the elemental building blocks to produce sustained energy.',
    ],
    keyTakeaways: [
      'Chronic cortisol elevations accelerate the loss of intracellular magnesium and zinc.',
      'Adrenal hormone synthesis places heavy metabolic demands on B-vitamin stores.',
      'Targeted nutritional replenishment helps reset the hypothalamic-pituitary-adrenal axis.',
    ],
  },
];

// Retain for backward compatibility across existing references
export const CLINICAL_ARTICLES: ClinicalArticle[] = CLINICAL_BLOGS;

export const AUTHENTIC_PARTNERS = [
  { name: 'Australian Natural Therapists Association', src: '/partners/trimmed/anta.png' },
  { name: 'Complementary Medicine Association', src: '/partners/trimmed/cma.png' },
  { name: 'Metagenics Clinical Range', src: '/partners/trimmed/metagenics.png' },
  { name: 'BioCeuticals Practitioner Support', src: '/partners/trimmed/bioceuticals.png' },
  { name: 'Orthoplex Clinical Research', src: '/partners/trimmed/orthoplex.png' },
  { name: 'Nutrition Care Pharmaceuticals', src: '/partners/trimmed/nutrition-care.png' },
  { name: 'Eagle Natural Health', src: '/partners/trimmed/eagle.png' },
  { name: 'MediHerb Herbal Formulations', src: '/partners/trimmed/mediherb.png' },
  { name: 'Designs for Health Science', src: '/partners/trimmed/designs-for-health.png' },
  { name: 'RN Labs Functional Medicine', src: '/partners/trimmed/rn-labs.png' },
  { name: 'Flordis Integrative Health', src: '/partners/trimmed/flordis.png' },
];

