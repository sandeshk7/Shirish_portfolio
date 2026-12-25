'use strict';

const store = require('./store');

const CATEGORY_TREE = [
  { name: 'Social Media Design', slug: 'social-media-design', children: [] },
  {
    name: 'Design for Fonepoints',
    slug: 'design-for-fonepoints',
    children: [
      { name: 'Social Media Designs', slug: 'social-media-designs' },
      {
        name: 'In-App Designs',
        slug: 'in-app-designs',
        children: [
          { name: 'Banners', slug: 'banners' },
          { name: 'Highlights', slug: 'highlights' },
          { name: 'Roadblocks', slug: 'roadblocks' },
          { name: 'Icons', slug: 'icons' },
          { name: 'Collections', slug: 'collections' }
        ]
      },
      { name: 'GDN', slug: 'gdn' },
      { name: 'Other Designs', slug: 'other-designs' }
    ]
  },
  { name: 'Print Designs', slug: 'print-designs' },
  { name: 'Brand Campaign Designs', slug: 'brand-campaign-designs' },
  { name: 'Motion Graphics', slug: 'motion-graphics' },
  { name: 'Personal Projects', slug: 'personal-projects' }
];

const CLIENT_NAMES = [
  'eSewa',
  'Fonepay',
  'Jeeve',
  'KFC',
  'Chicken Station',
  'Ultima',
  "Jammy's Bubble Tea",
  'Other Clients'
];

const SERVICE_GROUPS = [
  {
    group: 'Digital Design',
    services: [
      'Social Media Design',
      'Digital Advertising Creatives',
      'Campaign & Marketing Design',
      'Google Display Network Design',
      'In-App Graphics'
    ]
  },
  {
    group: 'Brand Identity',
    services: ['Logo Design', 'Visual Identity', 'Brand Guidelines', 'Brand Collateral']
  },
  {
    group: 'Print & Promotional Design',
    services: [
      'Visiting Card Design',
      'Flyer Design',
      'Poster Design',
      'Brochure Design',
      'Menu Design',
      'Banner & Billboard Design',
      'Packaging Design',
      'Merchandise Design'
    ]
  },
  {
    group: 'Motion Graphics',
    services: [
      'Social Media Motion Graphics',
      'Animated Advertisements',
      'Typography Animation',
      'Promotional Videos',
      'Motion Design for Campaigns'
    ]
  }
];

const EXPERIENCE = [
  {
    role: 'Graphics Designer',
    company: 'Fonepoints (F1Soft Group)',
    description: '',
    start_date: null,
    end_date: null
  },
  {
    role: 'Graphic Designer',
    company: 'Wizonbiz',
    description: '',
    start_date: null,
    end_date: null
  }
];

const SETTINGS = [
  ['name', 'Shirish Adhikari'],
  ['professional_title', 'Graphic Designer & Motion Graphics Designer'],
  ['location', 'Kathmandu, Nepal'],
  ['brand', 'shirishcreates'],
  ['hero_headline', 'Designing visuals that make brands impossible to ignore.'],
  [
    'hero_description',
    "I'm Shirish, a Graphic Designer & Motion Graphics Designer creating visual identities, digital campaigns, and compelling brand experiences."
  ],
  ['about_headline', 'Behind the visuals.'],
  [
    'about_text',
    'Shirish Adhikari is a graphic designer and motion graphics designer based in Kathmandu, Nepal, working across fintech, agency, and independent creative projects.\n\nMy approach is typography-led and systems-minded: clear hierarchy, restrained colour, and visuals built to work across formats — from social campaigns and in-app graphics to print and motion.\n\nI care about the details that make a brand feel consistent: grids, spacing, and a strong central idea. The goal is work that is clear, contemporary, and built to be used.'
  ],
  [
    'core_skills',
    [
      'Social Media Design',
      'Campaign Design',
      'Brand Identity',
      'Advertising Creatives',
      'Motion Graphics',
      'Digital Marketing Creatives',
      'Promotional Design',
      'Print & BTL Design'
    ]
  ],
  [
    'toolkit',
    [
      'Adobe Photoshop',
      'Adobe Illustrator',
      'Adobe After Effects',
      'Figma',
      'Affinity',
      'DaVinci Resolve',
      'Canva'
    ]
  ],
  ['contact_headline', "Let's create something meaningful."],
  [
    'contact_intro',
    'Have a project in mind, or just want to say hello? Share a few details and I will get back to you.'
  ],
  ['contact_email', ''],
  ['social_instagram', 'shirish00007'],
  ['social_behance', ''],
  ['social_linkedin', ''],
  ['social_facebook', ''],
  ['social_whatsapp', ''],
  ['available_for_freelance', true],
  ['availability_text', 'Available for freelance work'],
  ['site_title', 'Shirish Adhikari — Graphic Designer & Motion Graphics Designer'],
  [
    'meta_description',
    'Portfolio of Shirish Adhikari, a Graphic Designer & Motion Graphics Designer based in Kathmandu, Nepal.'
  ],
  ['footer_note', ''],
  ['cv_url', ''],
  ['cv_name', '']
];

const CASE_STUDIES = [
  {
    title: 'Fonepoints Campaign Designs',
    slug: 'fonepoints-campaign-designs',
    summary:
      'Selected campaign, social media, in-app, and GDN visual assets created as Graphics Designer at Fonepoints (F1Soft Group).',
    content:
      '## Project Overview\nThis case study brings together selected campaign and promotional design work produced during my role as Graphics Designer at Fonepoints, part of the F1Soft Group ecosystem in Nepal. The work spans day-to-day social media communication, seasonal campaign rollouts, in-app interface placements, and Google Display Network (GDN) banner sets.\n\n## Brand & Client Information\nFonepoints is a digital loyalty and rewards platform within the F1Soft Group network. Visual communications are designed for a broad mobile-first audience interacting across social channels and inside the app.\n\n## My Role\nWorking as a Graphics Designer within the Fonepoints team, I was responsible for executing campaign visuals, adapting key art across digital formats, and producing social, in-app, and GDN creatives. All work followed Fonepoints\' established brand guidelines and collaborated with marketing and product briefs rather than being an independent brand identity creation.\n\n## Creative Objective\nCommunicate offers, partner rewards, and campaign milestones clearly at a glance while keeping visual consistency across social feeds, in-app touchpoints, and display ad placements.\n\n## Design Direction\nA clean, structured layout approach anchored by bold campaign headlines, clear offer hierarchy, product or partner imagery, and high-contrast focal points suited for small mobile screens.\n\n## Visual Exploration\nEach campaign required testing typographic scale, card framing, and call-to-action placement so key information remained legible from a full-screen roadblock down to compact GDN ad dimensions.\n\n## Final Campaign Designs\n- Social media creatives for Facebook and Instagram campaign announcements\n- In-app placements including Banners, Highlights, Roadblocks, Icons, and Collections\n- Google Display Network (GDN) creative sets adapted across multiple display sizes\n\n## Supporting Variations\nMulti-format adaptations ensured a single campaign concept stayed recognizable whether users encountered it on social media, inside the app, or across web display placements.',
    cover_media_id: null,
    is_published: true
  },
  {
    title: 'Manchester United Social Media Rebrand',
    slug: 'manchester-united-social-media-rebrand',
    summary:
      'An independent personal concept exploring an editorial, modern sports social media visual system for Manchester United.',
    content:
      '## Project Introduction\nThis is an independent personal concept project exploring how Manchester United\'s matchday and club social media communications could look through an editorial, modern sports design system. It is a self-initiated visual study and is not affiliated with or commissioned by Manchester United Football Club.\n\n## Creative Direction\nEditorial / Modern Sports design style combining tight Swiss-inspired grid discipline, high-contrast black-and-white photography treatment, restrained club red accents, and expressive sports display typography.\n\n## Typography System\nBuilt around an uppercase condensed display voice for fixture titles, scorelines, and player names, paired with crisp geometric sans-serif metadata for kick-off times, competition badges, and lineups.\n\n## Colour System\n- Club Red (#C8102E) reserved for high-priority status cues and matchday highlights\n- Deep Charcoal (#111111) and Stark Black (#000000) for editorial framing and contrast\n- Off-White (#F5F4F0) for clean match-card surfaces and breathable negative space\n- Neutral Slate (#737373) for supporting fixture metadata and secondary labels\n\n## Social Media Visual Language\nA modular template grid designed so individual match graphics feel part of one cohesive season-long editorial system rather than one-off posts.\n\n## Matchday Designs\nPre-match countdown and fixture announcement layouts balancing player portraiture with clear opposition, venue, and kick-off hierarchy.\n\n## Lineup Designs\nStructured starting XI and bench templates engineered for rapid readability on mobile feeds without visual clutter.\n\n## UEFA Champions League Match Designs\nDedicated European night variations introducing subtle competition framing while preserving the core typographic and colour architecture.\n\n## Half-Time & Full-Time Designs\nScore-led layouts prioritizing scoreline legibility, goalscorer timestamps, and immediate post-whistle clarity.\n\n## Other Social Media Templates\nSupporting quote cards, training updates, and milestone graphics built on the same grid and typographic rules.',
    cover_media_id: null,
    is_published: true
  }
];

function slugify(value) {
  return (
    String(value || '')
      .toLowerCase()
      .trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

async function seedCategories() {
  const existing = await store.categories.getAll();
  if (existing.length > 0) {
    return `skipped (${existing.length} existing)`;
  }

  let count = 0;

  async function insertNode(node, parentId, sortOrder) {
    const record = await store.categories.insert({
      name: node.name,
      slug: node.slug,
      parent_id: parentId,
      is_published: true,
      sort_order: sortOrder
    });
    count += 1;

    if (Array.isArray(node.children)) {
      let order = 0;
      for (const child of node.children) {
        await insertNode(child, record.id, order);
        order += 1;
      }
    }
    return record;
  }

  let order = 0;
  for (const node of CATEGORY_TREE) {
    await insertNode(node, null, order);
    order += 1;
  }

  return `seeded ${count} categories`;
}

async function seedClients() {
  const existing = await store.clients.getAll();
  if (existing.length > 0) {
    return `skipped (${existing.length} existing)`;
  }

  const categories = await store.categories.getAll();
  const social = categories.find((category) => category.slug === 'social-media-design');

  let order = 0;
  for (const name of CLIENT_NAMES) {
    await store.clients.insert({
      name,
      slug: slugify(name),
      category_id: social ? social.id : null,
      sort_order: order
    });
    order += 1;
  }

  return `seeded ${CLIENT_NAMES.length} clients`;
}

async function seedServices() {
  const existing = await store.services.getAll();
  if (existing.length > 0) {
    return `skipped (${existing.length} existing)`;
  }

  let order = 0;
  let count = 0;
  for (const { group, services } of SERVICE_GROUPS) {
    for (const title of services) {
      await store.services.insert({
        group,
        title,
        slug: slugify(title),
        description: '',
        deliverables: [],
        use_cases: [],
        thumbnail: '',
        sort_order: order,
        is_published: true
      });
      order += 1;
      count += 1;
    }
  }

  return `seeded ${count} services`;
}

async function seedExperience() {
  const existing = await store.experience.getAll();
  if (existing.length > 0) {
    return `skipped (${existing.length} existing)`;
  }

  let order = 0;
  for (const entry of EXPERIENCE) {
    await store.experience.insert({ ...entry, sort_order: order });
    order += 1;
  }

  return `seeded ${EXPERIENCE.length} experience entries`;
}

async function seedSettings() {
  const existing = await store.settings.getAll();
  const keys = new Set(existing.map((setting) => setting.key));
  let added = 0;

  for (const [key, value] of SETTINGS) {
    if (keys.has(key)) continue;
    await store.settings.insert({ key, value });
    added += 1;
  }

  return `ready (${existing.length + added} settings, ${added} added)`;
}

async function seedCaseStudies() {
  const existing = await store.case_studies.getAll();
  if (existing.length > 0) {
    return `skipped (${existing.length} existing)`;
  }

  let order = 0;
  for (const entry of CASE_STUDIES) {
    await store.case_studies.insert({ ...entry, sort_order: order });
    order += 1;
  }

  return `seeded ${CASE_STUDIES.length} case studies`;
}

async function run() {
  console.log(`Initializing JSON data store in ${store.dataDir}`);

  for (const name of store.collections) {
    await store(name).getAll();
  }

  const results = [
    ['categories', await seedCategories()],
    ['clients', await seedClients()],
    ['services', await seedServices()],
    ['experience', await seedExperience()],
    ['settings', await seedSettings()],
    ['case_studies', await seedCaseStudies()]
  ];

  for (const [name, message] of results) {
    console.log(`- ${name}: ${message}`);
  }

  console.log('Data store ready.');
}

run().catch((err) => {
  console.error('db:init failed:', err.message);
  process.exit(1);
});
