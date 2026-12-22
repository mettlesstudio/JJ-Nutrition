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
  {
    id: 'enhanced-immunity',
    number: '11',
    category: 'Immune Resilience',
    title: 'Enhanced Immunity for All',
    tagline: 'Strengthening Immunity. Empowering Health.',
    image: '/images/floating/cluster-berries-seeds.png',
    description:
      'In an era of recurrent influenza and viral infections, supporting optimal immune function at the cellular level is essential. Through personalised nutritional strategies, targeted supplementation, functional foods, and lifestyle interventions, JJ Nutrition supports the body’s natural defence mechanisms and immune resilience.',
    expectedOutcomes: [
      'Heightened immunity for all — empowering individuals to nourish, protect, and optimise their health from within',
      'Personalised nutritional strategies, functional foods, and lifestyle interventions supporting cellular immune function',
      'Targeted supplementation tailored to support the body’s natural defence mechanisms and resilience',
    ],
    therapeuticSynergists: [
      'Personalised Nutrition',
      'Functional Foods',
      'Targeted Supplementation',
    ],
    clinicalFocus: 'Cellular immune function, natural defence mechanisms, functional foods, and immune resilience.',
    idealFor: 'Individuals looking to nourish, protect, and optimise their immune resilience from within.',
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

// Hardcoded mock PATIENT_REVIEWS were removed. Reviews are served exclusively from Supabase (google_reviews table).

// Hardcoded blog and education arrays were migrated to Supabase (blog_posts table).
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

