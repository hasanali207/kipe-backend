// =====================================================================
// Every editable part of the public website (COTEX Cameroun).
// The dashboard editor shows only the fields listed here, and the public API
// falls back to `defaults` (French) / `defaultsEn` (English) until the
// company edits the section.
// In a title, *words between stars* are shown in the brand blue.
// To add a section: add an entry here, then read it in the frontend with
// section("<key>") (components/website/WebsiteProvider.tsx).
// =====================================================================

export type SectionField =
  | "title"
  | "subtitle"
  | "body"
  | "imageUrl"
  | "buttonText"
  | "buttonUrl"
  | "items";
export type ItemField =
  "icon" | "title" | "text" | "value" | "imageUrl" | "url";

export type SectionItem = Partial<Record<ItemField, string>>;

export type SectionContent = {
  title?: string | null;
  subtitle?: string | null;
  body?: string | null;
  imageUrl?: string | null;
  buttonText?: string | null;
  buttonUrl?: string | null;
  items?: SectionItem[] | null;
  isVisible?: boolean;
};

export type SectionDefinition = {
  key: string;
  page: string;
  label: string;
  help?: string;
  fields: SectionField[];
  itemLabel?: string;
  itemFields?: ItemField[];
  maxItems?: number;
  /** French text (main language of the site) */
  defaults: SectionContent;
  /** English text; missing fields use `defaults` */
  defaultsEn?: SectionContent;
};

// Main language of the website. A translation that is not written yet shows this one.
export const DEFAULT_LOCALE = "FR";
export const AVAILABLE_LOCALES = ["FR", "EN"];

const service = (
  key: string,
  label: string,
  fr: {
    title: string;
    subtitle: string;
    body: string;
    image: string;
    items: [string, string][];
  },
  en: {
    title: string;
    subtitle: string;
    body: string;
    items: [string, string][];
  },
): SectionDefinition => ({
  key,
  page: "Service pages",
  label,
  help: "Shown on the service's own page (/services/...). The card on the home page comes from Home → Services.",
  fields: [
    "title",
    "subtitle",
    "body",
    "imageUrl",
    "items",
    "buttonText",
    "buttonUrl",
  ],
  itemLabel: "Feature",
  itemFields: ["icon", "title", "text"],
  maxItems: 8,
  defaults: {
    title: fr.title,
    subtitle: fr.subtitle,
    body: fr.body,
    imageUrl: fr.image,
    buttonText: "Demander une cotation",
    buttonUrl: "/contact#quote",
    items: fr.items.map(([title, text]) => ({
      icon: "CheckCircle2",
      title,
      text,
    })),
  },
  defaultsEn: {
    title: en.title,
    subtitle: en.subtitle,
    body: en.body,
    buttonText: "Get a quote",
    items: en.items.map(([title, text]) => ({
      icon: "CheckCircle2",
      title,
      text,
    })),
  },
});

export const SECTION_DEFINITIONS: SectionDefinition[] = [
  // ---------------- all pages ----------------
  {
    key: "global.announcement",
    page: "All pages",
    label: "Announcement bar",
    help: "Thin bar above the menu, e.g. holiday hours or a promotion. Hidden until you turn it on.",
    fields: ["title", "buttonText", "buttonUrl"],
    defaults: { title: "", isVisible: false },
  },
  {
    key: "global.footer",
    page: "All pages",
    label: "Footer",
    help: "Text about the company and the call-to-action band at the bottom of every page. Phones, email and address come from Brand & Contact.",
    fields: ["title", "subtitle", "body", "buttonText", "buttonUrl"],
    defaults: {
      title: "Faire de la logistique un atout stratégique et commercial",
      subtitle: "Prêt à expédier avec COTEX ?",
      body: "COTEX Cameroun relie l'Afrique et l'Inde : air cargo, groupage maritime, transport routier, transit-douane et centrale d'achat.",
      buttonText: "Obtenez une cotation",
      buttonUrl: "/contact#quote",
    },
    defaultsEn: {
      title: "Making logistics a strategic and commercial asset",
      subtitle: "Ready to ship with COTEX?",
      body: "COTEX Cameroun connects Africa and India with air cargo, sea groupage, road transport, customs clearance and a purchasing center.",
      buttonText: "Get a quote",
    },
  },

  // ---------------- home ----------------
  {
    key: "home.hero",
    page: "Home",
    label: "Hero slider",
    help: "Each slide has a title, a short text and a photo (1920×900 or larger). The small label and the buttons are the same on every slide.",
    fields: ["subtitle", "buttonText", "buttonUrl", "items"],
    itemLabel: "Slide",
    itemFields: ["title", "text", "imageUrl"],
    maxItems: 6,
    defaults: {
      subtitle: "COTEX Cameroun · Integrated Logistics Business",
      buttonText: "Contactez-nous",
      buttonUrl: "/contact",
      items: [
        {
          title: "L'Inde & Le Cameroun",
          text: "Pour une coopération SUD-SUD et GAGNANT-GAGNANT",
          imageUrl: "/images/hero-textile.jpg",
        },
        {
          title: "Sanitaires & Carreaux",
          text: "De la haute qualité à des prix exceptionnels",
        },
        {
          title: "Transport Maritime",
          text: "Le trait d'union entre l'Afrique et l'Inde",
          imageUrl: "/images/sea-cargo.jpg",
        },
        {
          title: "Transport Terrestre",
          text: "Une nouvelle voie vers la distribution",
        },
        {
          title: "Entreposage",
          text: "Pour une gestion efficace de vos stocks",
        },
      ],
    },
    defaultsEn: {
      buttonText: "Contact Us",
      items: [
        {
          title: "India & Cameroon",
          text: "For SOUTH-SOUTH cooperation and a WIN-WIN partnership",
          imageUrl: "/images/hero-textile.jpg",
        },
        {
          title: "Sanitary Ware & Tiles",
          text: "High quality at exceptional prices",
        },
        {
          title: "Sea Freight",
          text: "The link between Africa and India",
          imageUrl: "/images/sea-cargo.jpg",
        },
        { title: "Road Transport", text: "A new road to distribution" },
        { title: "Warehousing", text: "For efficient stock management" },
      ],
    },
  },
  {
    key: "home.highlights",
    page: "Home",
    label: "Cards under the slider",
    fields: ["items"],
    itemLabel: "Card",
    itemFields: ["icon", "title", "text", "url"],
    maxItems: 3,
    defaults: {
      items: [
        {
          icon: "Ship",
          title: "Groupage Maritime",
          text: "Partagez un conteneur et ne payez que l'espace utilisé.",
          url: "/services/sea-freight",
        },
        {
          icon: "Plane",
          title: "Air Cargo",
          text: "La voie la plus rapide pour vos envois urgents ou de valeur.",
          url: "/services/air-freight",
        },
        {
          icon: "ShoppingCart",
          title: "Centrale d'Achat",
          text: "Nous sourçons, achetons et expédions vos produits depuis l'Inde.",
          url: "/purchase",
        },
      ],
    },
    defaultsEn: {
      items: [
        {
          icon: "Ship",
          title: "Sea Groupage",
          text: "Share a container and pay only for the space you use.",
          url: "/services/sea-freight",
        },
        {
          icon: "Plane",
          title: "Air Cargo",
          text: "The fastest way to move urgent and high-value goods.",
          url: "/services/air-freight",
        },
        {
          icon: "ShoppingCart",
          title: "Purchasing Center",
          text: "We source, buy and ship your products from India.",
          url: "/purchase",
        },
      ],
    },
  },
  {
    key: "home.facts",
    page: "Home",
    label: "Facts band",
    fields: ["items"],
    itemLabel: "Fact",
    itemFields: ["icon", "title", "text"],
    maxItems: 4,
    defaults: {
      items: [
        {
          icon: "Globe2",
          title: "Afrique ↔ Inde",
          text: "Corridor commercial Sud-Sud",
        },
        {
          icon: "Route",
          title: "Air, mer et route",
          text: "Un seul partenaire, tous les modes",
        },
        {
          icon: "FileCheck2",
          title: "Douane prise en charge",
          text: "Ports et aéroports du Cameroun",
        },
        {
          icon: "Clock",
          title: "Lun - Sam",
          text: "9:00 - 17:00, Akwa-Douala",
        },
      ],
    },
    defaultsEn: {
      items: [
        {
          icon: "Globe2",
          title: "Africa ↔ India",
          text: "South-South trade corridor",
        },
        {
          icon: "Route",
          title: "Air, sea and road",
          text: "One partner, every mode",
        },
        {
          icon: "FileCheck2",
          title: "Customs handled",
          text: "Ports and airports of Cameroon",
        },
        {
          icon: "Clock",
          title: "Mon - Sat",
          text: "9:00 - 17:00, Akwa-Douala",
        },
      ],
    },
  },
  {
    key: "home.about",
    page: "Home",
    label: "About (home page)",
    fields: [
      "subtitle",
      "title",
      "body",
      "imageUrl",
      "items",
      "buttonText",
      "buttonUrl",
    ],
    itemLabel: "Point",
    itemFields: ["title"],
    maxItems: 6,
    defaults: {
      subtitle: "À propos de COTEX",
      title: "Faire de la logistique un *atout stratégique et commercial*",
      body: "COTEX Cameroun est une entreprise de logistique intégrée basée à Douala. Nous relions le Cameroun et l'Inde et prenons en charge toute la chaîne, pour que vous puissiez vous concentrer sur votre commerce.",
      imageUrl: "/images/sea-cargo.jpg",
      buttonText: "Découvrir COTEX",
      buttonUrl: "/about",
      items: [
        { title: "Air cargo, groupage maritime et transport routier" },
        { title: "Transit et formalités douanières" },
        { title: "Entreposage et gestion des stocks" },
        { title: "Centrale d'achat pour vos approvisionnements en Inde" },
      ],
    },
    defaultsEn: {
      subtitle: "About COTEX",
      title: "Making logistics a *strategic and commercial asset*",
      body: "COTEX Cameroun is an integrated logistics business based in Douala. We connect Cameroon and India and take care of the whole chain, so you can focus on your trade.",
      buttonText: "Discover COTEX",
      items: [
        { title: "Air cargo, sea groupage and road transport" },
        { title: "Transit and customs formalities" },
        { title: "Warehousing and stock management" },
        { title: "Purchasing center for your sourcing in India" },
      ],
    },
  },
  {
    key: "home.services",
    page: "Home",
    label: "Services grid",
    help: "Cards on the home page and the Services page. Link each card to its page, e.g. /services/air-freight.",
    fields: ["subtitle", "title", "items"],
    itemLabel: "Service",
    itemFields: ["icon", "title", "text", "url", "imageUrl"],
    maxItems: 9,
    defaults: {
      subtitle: "Nos Services",
      title: "Tout ce qu'il faut à votre fret, *au même endroit*",
      items: [
        {
          icon: "Plane",
          title: "Air Cargo",
          text: "Fret aérien pour vos envois urgents ou de valeur, de l'aéroport à votre porte.",
          url: "/services/air-freight",
        },
        {
          icon: "Ship",
          title: "Groupage Maritime",
          text: "Des conteneurs partagés entre l'Inde et l'Afrique, à coût maîtrisé.",
          url: "/services/sea-freight",
        },
        {
          icon: "Truck",
          title: "Transport Routier",
          text: "Transport terrestre et distribution après l'arrivée.",
          url: "/services/road-transport",
        },
        {
          icon: "FileCheck2",
          title: "Transit – Douane",
          text: "Formalités d'import et d'export aux ports et aéroports du Cameroun.",
          url: "/services/customs",
        },
        {
          icon: "Boxes",
          title: "Logistique",
          text: "Entreposage et gestion efficace de vos stocks.",
          url: "/services/logistics",
        },
        {
          icon: "ShoppingCart",
          title: "Centrale d'Achat",
          text: "Sourcing et achats en Inde : sanitaires, carreaux et bien plus.",
          url: "/purchase",
        },
      ],
    },
    defaultsEn: {
      subtitle: "Our Services",
      title: "Everything your cargo needs, *in one place*",
      items: [
        {
          icon: "Plane",
          title: "Air Cargo",
          text: "Air freight for urgent or high-value shipments, airport to door.",
          url: "/services/air-freight",
        },
        {
          icon: "Ship",
          title: "Sea Groupage",
          text: "Shared containers between India and Africa at a controlled cost.",
          url: "/services/sea-freight",
        },
        {
          icon: "Truck",
          title: "Road Transport",
          text: "Inland transport and distribution after arrival.",
          url: "/services/road-transport",
        },
        {
          icon: "FileCheck2",
          title: "Transit & Customs",
          text: "Import and export formalities at the ports and airports of Cameroon.",
          url: "/services/customs",
        },
        {
          icon: "Boxes",
          title: "Logistics",
          text: "Warehousing and efficient management of your stock.",
          url: "/services/logistics",
        },
        {
          icon: "ShoppingCart",
          title: "Purchasing Center",
          text: "Sourcing and purchasing in India: sanitary ware, tiles and more.",
          url: "/purchase",
        },
      ],
    },
  },
  {
    key: "home.expertise",
    page: "Home",
    label: "Our expertise (tabs + photo)",
    help: "Each point shows its text when the visitor moves over it; its short line (Subtitle field of the point = Value) appears on the photo.",
    fields: [
      "subtitle",
      "title",
      "body",
      "imageUrl",
      "items",
      "buttonText",
      "buttonUrl",
    ],
    itemLabel: "Point",
    itemFields: ["icon", "title", "value", "text"],
    maxItems: 5,
    defaults: {
      subtitle: "Notre Expertise",
      title: "Explorez notre *Savoir-Faire*",
      body: "COTEX vous accompagne dans vos opérations internationales grâce à des solutions logistiques performantes, flexibles et adaptées à vos besoins.",
      imageUrl: "/images/cotex-ship.png",
      buttonText: "Découvrir COTEX",
      buttonUrl: "/about",
      items: [
        {
          icon: "Settings",
          title: "L'optimisation",
          value: "Une logistique pensée pour votre performance",
          text: "En fonction de vos ressources disponibles, nous faisons ce qu'il faut pour mener à bien vos transactions avec l'international.",
        },
        {
          icon: "Clock",
          title: "Le Suivi",
          value: "Une visibilité à chaque étape",
          text: "Suivez vos opérations logistiques avec une approche transparente. Nous vous accompagnons de la prise en charge jusqu'à la livraison.",
        },
        {
          icon: "Gauge",
          title: "La Flexibilité",
          value: "Des solutions adaptées à vos besoins",
          text: "Chaque entreprise est différente. Nous adaptons nos solutions de transport et d'approvisionnement à vos contraintes.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "Our Expertise",
      title: "Explore our *Expertise*",
      body: "COTEX supports your international operations with efficient, flexible logistics solutions tailored to your needs.",
      buttonText: "Discover COTEX",
      items: [
        {
          icon: "Settings",
          title: "Optimization",
          value: "Logistics designed for your performance",
          text: "Based on your available resources, we do everything necessary to successfully manage your international transactions.",
        },
        {
          icon: "Clock",
          title: "Tracking",
          value: "Visibility at every stage",
          text: "Track your logistics operations with a transparent approach. We support you from pickup through to delivery.",
        },
        {
          icon: "Gauge",
          title: "Flexibility",
          value: "Solutions tailored to your needs",
          text: "Every business is different. We adapt our transport and sourcing solutions to your specific requirements.",
        },
      ],
    },
  },
  {
    key: "home.strengths",
    page: "Home",
    label: "Our strengths",
    fields: ["subtitle", "title", "body", "items"],
    itemLabel: "Strength",
    itemFields: ["icon", "title", "text"],
    maxItems: 6,
    defaults: {
      subtitle: "Nos atouts",
      title: "Une logistique qui travaille *pour vos affaires*",
      body: "COTEX vous permet d'optimiser votre chaîne logistique afin que chaque expédition serve vos affaires.",
      items: [
        {
          icon: "Layers",
          title: "Un partenaire, toute la chaîne",
          text: "Achat, transport, douane et stockage gérés par la même équipe.",
        },
        {
          icon: "Handshake",
          title: "Savoir-faire Inde–Cameroun",
          text: "Un partenariat Sud-Sud, gagnant-gagnant, ancré dans les deux marchés.",
        },
        {
          icon: "ShieldCheck",
          title: "La douane sans stress",
          text: "Nous prenons en charge les formalités de vos importations et exportations.",
        },
        {
          icon: "Workflow",
          title: "Un suivi conjoint",
          text: "Nous suivons vos opérations avec vous, étape par étape, jusqu'à la livraison.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "Our strengths",
      title: "Logistics that works *for your business*",
      body: "COTEX helps you optimize your supply chain so that every shipment supports your business.",
      items: [
        {
          icon: "Layers",
          title: "One partner, whole chain",
          text: "Purchase, transport, customs and storage handled by the same team.",
        },
        {
          icon: "Handshake",
          title: "India–Cameroon know-how",
          text: "A South-South, win-win partnership built on both markets.",
        },
        {
          icon: "ShieldCheck",
          title: "Customs without stress",
          text: "We take care of the formalities for your imports and exports.",
        },
        {
          icon: "Workflow",
          title: "Followed together",
          text: "We follow your operations with you, step by step, until delivery.",
        },
      ],
    },
  },
  {
    key: "home.vision",
    page: "Home",
    label: "Why choose COTEX (vision & mission)",
    fields: [
      "subtitle",
      "title",
      "body",
      "imageUrl",
      "items",
      "buttonText",
      "buttonUrl",
    ],
    itemLabel: "Block",
    itemFields: ["icon", "title", "text"],
    maxItems: 3,
    defaults: {
      subtitle: "Pourquoi COTEX",
      title: "Pourquoi Choisir *COTEX*",
      body: "COTEX vous permet d'optimiser votre chaîne logistique dans le cadre de vos affaires.",
      imageUrl: "/images/cotex-port.png",
      buttonText: "En savoir plus",
      buttonUrl: "/about",
      items: [
        {
          icon: "Globe2",
          title: "Notre Vision",
          text: "Nous travaillons d'arrache-pied afin de devenir le Leader incontesté de la Logistique en Afrique.",
        },
        {
          icon: "TrendingUp",
          title: "Notre Mission",
          text: "Nous vous aidons à réaliser des économies rapides et durables, tout en améliorant votre performance en matière d'achat.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "Why COTEX",
      title: "Why Choose *COTEX*",
      body: "COTEX helps you optimize your logistics chain to support your business operations.",
      buttonText: "Discover more",
      items: [
        {
          icon: "Globe2",
          title: "Our Vision",
          text: "We work tirelessly to become the undisputed leader in logistics across Africa.",
        },
        {
          icon: "TrendingUp",
          title: "Our Mission",
          text: "We help you achieve fast and sustainable savings while improving your purchasing performance.",
        },
      ],
    },
  },
  {
    key: "home.process",
    page: "Home",
    label: "How it works",
    fields: ["subtitle", "title", "body", "items", "buttonText", "buttonUrl"],
    itemLabel: "Step",
    itemFields: ["icon", "title", "text"],
    maxItems: 5,
    defaults: {
      subtitle: "Comment ça marche",
      title: "Expédier avec COTEX, c'est *simple*",
      body: "De votre première demande à la livraison, quatre étapes claires.",
      buttonText: "Obtenez une cotation",
      buttonUrl: "/contact#quote",
      items: [
        {
          icon: "ClipboardList",
          title: "Décrivez votre besoin",
          text: "Marchandises, origine, destination et date souhaitée.",
        },
        {
          icon: "FileText",
          title: "Recevez votre cotation",
          text: "Nous proposons le mode adapté et un prix clair.",
        },
        {
          icon: "Ship",
          title: "Nous expédions et dédouanons",
          text: "Transport, transit et douane sont pris en charge pour vous.",
        },
        {
          icon: "PackageCheck",
          title: "Livré",
          text: "Suivez votre expédition en ligne jusqu'à son arrivée.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "How it works",
      title: "Shipping with COTEX is *simple*",
      body: "From your first request to delivery, four clear steps.",
      buttonText: "Get a quote",
      items: [
        {
          icon: "ClipboardList",
          title: "Tell us what you need",
          text: "Goods, origin, destination and the date you need them.",
        },
        {
          icon: "FileText",
          title: "Get your quote",
          text: "We propose the right mode and a clear price.",
        },
        {
          icon: "Ship",
          title: "We ship and clear",
          text: "Transport, transit and customs are handled for you.",
        },
        {
          icon: "PackageCheck",
          title: "Delivered",
          text: "Follow your shipment online until it reaches you.",
        },
      ],
    },
  },
  {
    key: "home.quote",
    page: "Home",
    label: "Quote form",
    help: "Texts around the quote form (home and contact pages). Requests arrive in Dashboard → Quote requests.",
    fields: ["subtitle", "title", "body"],
    defaults: {
      subtitle: "Obtenez une Cotation",
      title: "Parlons de *votre expédition*",
      body: "Remplissez le formulaire et notre équipe vous recontacte avec une cotation.",
    },
    defaultsEn: {
      subtitle: "Get a Quote",
      title: "Let's talk about *your shipment*",
      body: "Fill in the form and our team will get back to you with a quote.",
    },
  },

  // ---------------- about ----------------
  {
    key: "about.main",
    page: "About",
    label: "About page",
    fields: ["subtitle", "title", "body", "imageUrl", "items"],
    itemLabel: "Value",
    itemFields: ["icon", "title", "text"],
    maxItems: 6,
    defaults: {
      subtitle: "À propos de COTEX",
      title: "Integrated Logistics Business",
      body: "COTEX Cameroun accompagne les importateurs, distributeurs et entreprises dans leurs échanges entre l'Afrique et l'Inde. Achat, transport, transit, douane et entreposage : nous gérons toute la chaîne logistique avec un seul objectif, faire de votre logistique un atout stratégique et commercial.",
      imageUrl: "/images/cotex-port.png",
      items: [
        {
          icon: "ShieldCheck",
          title: "Fiabilité",
          text: "Des engagements tenus, à chaque expédition.",
        },
        {
          icon: "Handshake",
          title: "Partenariat",
          text: "Une coopération Sud-Sud gagnant-gagnant.",
        },
        {
          icon: "Eye",
          title: "Transparence",
          text: "Un suivi clair de vos opérations, étape par étape.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "About COTEX",
      body: "COTEX Cameroun supports importers, distributors and companies in their trade between Africa and India. Purchasing, transport, transit, customs and warehousing: we manage the whole supply chain with one goal, making your logistics a strategic and commercial asset.",
      items: [
        {
          icon: "ShieldCheck",
          title: "Reliability",
          text: "Commitments kept, on every shipment.",
        },
        {
          icon: "Handshake",
          title: "Partnership",
          text: "A win-win South-South cooperation.",
        },
        {
          icon: "Eye",
          title: "Transparency",
          text: "Clear follow-up of your operations, step by step.",
        },
      ],
    },
  },
  {
    key: "cta.quote",
    page: "About & Contact",
    label: "Call to action band",
    fields: ["title", "subtitle", "buttonText", "buttonUrl"],
    defaults: {
      title: "Prêt à commencer ?",
      subtitle: "Parlez-nous de votre expédition et demandez une cotation.",
      buttonText: "Obtenez une cotation",
      buttonUrl: "/contact#quote",
    },
    defaultsEn: {
      title: "Ready to get started?",
      subtitle: "Tell us about your shipment and ask for a quote.",
      buttonText: "Get a quote",
    },
  },

  // ---------------- services ----------------
  {
    key: "services.page",
    page: "Service pages",
    label: "Services page intro",
    help: "Top of /services. The cards below come from Home → Services grid.",
    fields: ["subtitle", "title", "body", "imageUrl"],
    defaults: {
      subtitle: "Nos Services",
      title: "Des solutions logistiques *complètes*",
      body: "Air, mer, route, douane, entreposage et achats : choisissez le service adapté à votre marchandise.",
      imageUrl: "/images/sea-cargo.jpg",
    },
    defaultsEn: {
      subtitle: "Our Services",
      title: "Complete *logistics solutions*",
      body: "Air, sea, road, customs, warehousing and purchasing: choose the service that fits your goods.",
    },
  },
  service(
    "service.air-freight",
    "Air Cargo",
    {
      title: "Air Cargo",
      subtitle: "La voie la plus rapide pour vos marchandises",
      body: "Pour vos envois urgents, fragiles ou de valeur, nous organisons le fret aérien de l'Inde vers le Cameroun et l'Afrique, de l'enlèvement jusqu'à la livraison.",
      image: "/images/hero-textile.jpg",
      items: [
        ["Délais courts", "Idéal pour les envois urgents et les échantillons."],
        ["Suivi en ligne", "Chaque étape visible avec votre numéro de suivi."],
        ["Dédouanement inclus", "Formalités à l'aéroport prises en charge."],
      ],
    },
    {
      title: "Air Cargo",
      subtitle: "The fastest way for your goods",
      body: "For urgent, fragile or high-value shipments, we organize air freight from India to Cameroon and Africa, from pickup to delivery.",
      items: [
        ["Short lead times", "Ideal for urgent shipments and samples."],
        ["Online tracking", "Every step visible with your tracking number."],
        ["Clearance included", "Airport formalities handled for you."],
      ],
    },
  ),
  service(
    "service.sea-freight",
    "Sea Groupage",
    {
      title: "Groupage Maritime",
      subtitle: "Le trait d'union entre l'Afrique et l'Inde",
      body: "Partagez un conteneur avec d'autres importateurs et ne payez que l'espace utilisé. Nous consolidons, expédions et dédouanons votre marchandise.",
      image: "/images/sea-cargo.jpg",
      items: [
        [
          "Coût maîtrisé",
          "Payez au mètre cube, sans louer un conteneur entier.",
        ],
        ["Départs réguliers", "Des groupages planifiés depuis l'Inde."],
        ["Port de Douala", "Réception et dédouanement sur place."],
      ],
    },
    {
      title: "Sea Groupage",
      subtitle: "The link between Africa and India",
      body: "Share a container with other importers and pay only for the space you use. We consolidate, ship and clear your goods.",
      items: [
        [
          "Controlled cost",
          "Pay per cubic metre, without renting a full container.",
        ],
        ["Regular departures", "Planned consolidations from India."],
        ["Port of Douala", "Reception and clearance on site."],
      ],
    },
  ),
  service(
    "service.road-transport",
    "Road Transport",
    {
      title: "Transport Routier",
      subtitle: "Une nouvelle voie vers la distribution",
      body: "Après l'arrivée au port ou à l'aéroport, nous acheminons vos marchandises par la route jusqu'à vos entrepôts ou vos clients.",
      image: "",
      items: [
        ["Porte à porte", "Livraison jusqu'à l'adresse de votre choix."],
        ["Flotte adaptée", "Du colis au chargement complet."],
        ["Preuve de livraison", "Signature et photo à la remise."],
      ],
    },
    {
      title: "Road Transport",
      subtitle: "A new road to distribution",
      body: "After arrival at the port or airport, we move your goods by road to your warehouses or your customers.",
      items: [
        ["Door to door", "Delivery to the address of your choice."],
        ["The right truck", "From a parcel to a full load."],
        ["Proof of delivery", "Signature and photo on hand-over."],
      ],
    },
  ),
  service(
    "service.customs",
    "Transit & Customs",
    {
      title: "Transit – Douane",
      subtitle: "Vos formalités entre de bonnes mains",
      body: "Nous préparons et suivons vos déclarations en douane à l'import comme à l'export, aux ports et aéroports du Cameroun.",
      image: "",
      items: [
        ["Déclarations", "Préparation et dépôt de vos documents douaniers."],
        [
          "Conseil",
          "Classement, taxes et réglementation expliqués simplement.",
        ],
        ["Rapidité", "Moins d'attente, moins de frais de stationnement."],
      ],
    },
    {
      title: "Transit & Customs",
      subtitle: "Your formalities in good hands",
      body: "We prepare and follow your customs declarations for imports and exports at the ports and airports of Cameroon.",
      items: [
        ["Declarations", "Preparation and filing of your customs documents."],
        ["Advice", "Classification, duties and rules explained simply."],
        ["Speed", "Less waiting, lower storage fees."],
      ],
    },
  ),
  service(
    "service.logistics",
    "Logistics / Warehousing",
    {
      title: "Logistique",
      subtitle: "Pour une gestion efficace de vos stocks",
      body: "Entreposage sécurisé, préparation de commandes et distribution : nous gérons vos stocks pour que vous vous concentriez sur vos ventes.",
      image: "",
      items: [
        ["Entrepôt sécurisé", "Vos marchandises stockées et assurées."],
        ["Inventaire", "Des stocks suivis et à jour."],
        ["Distribution", "Préparation et livraison de vos commandes."],
      ],
    },
    {
      title: "Logistics",
      subtitle: "For efficient stock management",
      body: "Secure warehousing, order picking and distribution: we manage your stock so you can focus on selling.",
      items: [
        ["Secure warehouse", "Your goods stored and insured."],
        ["Inventory", "Stock tracked and up to date."],
        ["Distribution", "Picking and delivery of your orders."],
      ],
    },
  ),

  // ---------------- purchasing center ----------------
  {
    key: "purchase.main",
    page: "Purchasing center",
    label: "Purchasing center page",
    fields: [
      "subtitle",
      "title",
      "body",
      "imageUrl",
      "items",
      "buttonText",
      "buttonUrl",
    ],
    itemLabel: "Category",
    itemFields: ["icon", "title", "text", "imageUrl"],
    maxItems: 9,
    defaults: {
      subtitle: "Centrale d'Achat",
      title: "Vos achats en Inde, *simplement*",
      body: "Nous recherchons les meilleurs fournisseurs, négocions les prix, contrôlons la qualité et expédions vos produits jusqu'au Cameroun.",
      imageUrl: "",
      buttonText: "Demander une cotation",
      buttonUrl: "/contact#quote",
      items: [
        {
          icon: "Bath",
          title: "Sanitaires",
          text: "Lavabos, WC, robinetterie et accessoires.",
        },
        {
          icon: "LayoutGrid",
          title: "Carreaux",
          text: "Carrelage sol et mur, grès et céramique.",
        },
        {
          icon: "Shirt",
          title: "Textile",
          text: "Tissus et produits textiles.",
        },
        {
          icon: "Factory",
          title: "Équipements",
          text: "Machines et équipements professionnels.",
        },
      ],
    },
    defaultsEn: {
      subtitle: "Purchasing Center",
      title: "Your purchases in India, *made simple*",
      body: "We find the best suppliers, negotiate prices, check quality and ship your products to Cameroon.",
      buttonText: "Ask for a quote",
      items: [
        {
          icon: "Bath",
          title: "Sanitary ware",
          text: "Basins, toilets, taps and accessories.",
        },
        {
          icon: "LayoutGrid",
          title: "Tiles",
          text: "Floor and wall tiles, stoneware and ceramic.",
        },
        {
          icon: "Shirt",
          title: "Textile",
          text: "Fabrics and textile products.",
        },
        {
          icon: "Factory",
          title: "Equipment",
          text: "Machines and professional equipment.",
        },
      ],
    },
  },

  // ---------------- contact ----------------
  {
    key: "contact.main",
    page: "Contact",
    label: "Contact page intro",
    help: "Phones, email, address and hours come from Brand & Contact.",
    fields: ["subtitle", "title", "body"],
    defaults: {
      subtitle: "Contactez-nous",
      title: "Parlons de votre *projet logistique*",
      body: "Notre équipe vous répond du lundi au samedi, de 9h à 17h.",
    },
    defaultsEn: {
      subtitle: "Contact Us",
      title: "Let's talk about your *logistics project*",
      body: "Our team answers Monday to Saturday, 9:00 to 17:00.",
    },
  },

  // ---------------- legal ----------------
  {
    key: "legal.privacy",
    page: "Legal",
    label: "Privacy policy",
    help: "One paragraph per line. A line starting with ## becomes a heading.",
    fields: ["title", "body"],
    defaults: {
      title: "Politique de confidentialité",
      body: "## Données collectées\nLorsque vous demandez une cotation ou suivez une expédition, nous utilisons votre nom, vos coordonnées et les informations de votre envoi uniquement pour vous répondre et traiter votre expédition.\n## Partage\nVos données ne sont jamais vendues. Elles sont partagées seulement avec les partenaires nécessaires au transport et au dédouanement.\n## Vos droits\nVous pouvez demander à consulter, corriger ou supprimer vos données en nous écrivant.",
    },
    defaultsEn: {
      title: "Privacy policy",
      body: "## Data we collect\nWhen you ask for a quote or track a shipment, we use your name, contact details and shipment information only to answer you and handle your shipment.\n## Sharing\nYour data is never sold. It is only shared with the partners needed for transport and customs clearance.\n## Your rights\nYou can ask to see, correct or delete your data by writing to us.",
    },
  },
  {
    key: "legal.terms",
    page: "Legal",
    label: "Terms of service",
    help: "One paragraph per line. A line starting with ## becomes a heading.",
    fields: ["title", "body"],
    defaults: {
      title: "Conditions d'utilisation",
      body: "## Cotations\nLes cotations sont données à titre indicatif et confirmées après vérification de la marchandise et des documents.\n## Expéditions\nLe client garantit l'exactitude des informations fournies (contenu, poids, valeur).\n## Responsabilité\nNotre responsabilité est limitée selon les conventions de transport applicables.",
    },
    defaultsEn: {
      title: "Terms of service",
      body: "## Quotes\nQuotes are indicative and confirmed after checking the goods and documents.\n## Shipments\nThe customer guarantees that the information given (contents, weight, value) is correct.\n## Liability\nOur liability is limited according to the applicable transport conventions.",
    },
  },
];

export const SECTION_KEYS = SECTION_DEFINITIONS.map((item) => item.key);

export const definitionOf = (key: string) =>
  SECTION_DEFINITIONS.find((item) => item.key === key);

// The built-in text of a section in one language (English falls back to French per field)
export const defaultsOf = (
  definition: SectionDefinition,
  locale: string,
): SectionContent =>
  locale === "EN" && definition.defaultsEn
    ? { ...definition.defaults, ...definition.defaultsEn }
    : definition.defaults;

// Icon names the website knows (lucide-react). Keep in step with
// src/components/website/WebsiteIcon.tsx in the frontend.
export const WEBSITE_ICONS = [
  "Truck",
  "Plane",
  "Ship",
  "Anchor",
  "Container",
  "Package",
  "PackageCheck",
  "Boxes",
  "Warehouse",
  "MapPin",
  "Globe",
  "Globe2",
  "Route",
  "Clock",
  "Timer",
  "ShieldCheck",
  "Headphones",
  "BadgeDollarSign",
  "Handshake",
  "Building2",
  "FileCheck2",
  "FileText",
  "ClipboardList",
  "ShoppingCart",
  "Layers",
  "Workflow",
  "Eye",
  "Target",
  "CheckCircle2",
  "Star",
  "Users",
  "Factory",
  "Bath",
  "LayoutGrid",
  "Shirt",
  "Cpu",
  "Leaf",
  "Award",
  "Phone",
  "Mail",
  "Settings",
  "Gauge",
  "TrendingUp",
] as const;

// Uploads
export const MEDIA_MAX_BYTES = 5 * 1024 * 1024;
export const MEDIA_DIR = "uploads/website"; // relative to the process folder (one per company)

export const WebsiteMessages = {
  PUBLIC: "Website content retrieved successfully",
  ADMIN: "Website settings retrieved successfully",
  SETTINGS_SAVED: "Website settings saved",
  SECTION_SAVED: "Section saved",
  SECTION_RESET: "Section reset to the default",
  MEDIA_UPLOADED: "Image uploaded",
  MEDIA_LIST: "Images retrieved successfully",
  MEDIA_DELETED: "Image deleted",
  UNKNOWN_SECTION: "Unknown website section",
} as const;
