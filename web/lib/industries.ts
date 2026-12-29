// Every kind of business BookItLah is set up for. The industry chosen at sign-up decides the words the portal and the
// booking page use, the menu the team sees, and the services a new outlet starts with.

/** The five broad groups used by Explore, the public filters and the founding venue places. */
export type Group = "sports" | "barber" | "gaming" | "salon" | "other";

export interface StarterService {
  name: string;
  min: number;
  cents: number;
  /** Which kind of resource it is booked on. Empty means the industry's main kind. */
  on?: string;
  perPerson?: boolean;
  minPax?: number;
  maxPax?: number;
  weekendCents?: number;
  description?: string;
  /** "collection" is a pick-up appointment for a rented item. */
  kind?: "session" | "collection";
}

export interface Industry {
  label: string;
  section: string;
  group: Group;
  /** One bookable thing: Court, Chair, Fitting room. */
  unit: string;
  units: string;
  /** Stored on the resource, and matched by services. */
  kind: string;
  /** Other bookable things a new outlet starts with, beside the main ones. */
  extraUnits?: { name: string; kind: string }[];
  slot: number;
  customer: string;
  customers: string;
  booking: string;
  bookings: string;
  /** What the outlet sells time for: Services, Packages, Treatments, Classes. */
  services: string;
  /** Customers choose a named person, such as their barber. */
  people?: boolean;
  /** Group and corporate events make sense here. */
  events?: boolean;
  /** Items go out on rental and come back. */
  rental?: boolean;
  unitsQuestion: string;
  example: string;
  /** A stock photo that truly shows this kind of business. Empty when there is none: no photo beats a wrong one. */
  image: string;
  starter: StarterService[];
}

const IMG = "/images/venues/";

export const INDUSTRIES = {
  sports_arena: {
    label: "Sports arena", section: "Sports and play", group: "sports", unit: "Court", units: "Courts", kind: "court", slot: 60,
    customer: "Player", customers: "Players", booking: "Booking", bookings: "Bookings", services: "Court hire", events: true,
    unitsQuestion: "How many courts or pitches?", example: "Arena Futsal Cheras", image: `${IMG}futsal.jpg`,
    starter: [{ name: "Court hire, 1 hour", min: 60, cents: 80_00 }, { name: "Court hire, 2 hours", min: 120, cents: 150_00 }],
  },
  gaming_arena: {
    label: "Gaming arena", section: "Sports and play", group: "gaming", unit: "Station", units: "Stations", kind: "station", slot: 60,
    customer: "Gamer", customers: "Gamers", booking: "Session", bookings: "Sessions", services: "Packages", events: true,
    unitsQuestion: "How many stations or consoles?", example: "Level Up Esports Subang", image: `${IMG}gaming-1.jpg`,
    starter: [{ name: "Station, 1 hour", min: 60, cents: 8_00 }, { name: "Station, 3 hours", min: 180, cents: 20_00 }],
  },
  entertainment: {
    label: "Entertainment centre", section: "Sports and play", group: "gaming", unit: "Arena", units: "Arenas", kind: "arena", slot: 30,
    customer: "Guest", customers: "Guests", booking: "Session", bookings: "Sessions", services: "Packages", events: true,
    unitsQuestion: "How many arenas, rooms or lanes?", example: "Laser Quest Paradigm", image: "",
    starter: [
      { name: "Single game", min: 30, cents: 25_00, perPerson: true, minPax: 2, maxPax: 16, weekendCents: 30_00 },
      { name: "Double game", min: 60, cents: 40_00, perPerson: true, minPax: 2, maxPax: 16, weekendCents: 50_00 },
    ],
  },
  karaoke: {
    label: "Karaoke and party rooms", section: "Sports and play", group: "gaming", unit: "Room", units: "Rooms", kind: "room", slot: 60,
    customer: "Guest", customers: "Guests", booking: "Booking", bookings: "Bookings", services: "Room packages", events: true,
    unitsQuestion: "How many rooms?", example: "Sing Lah Karaoke", image: "",
    starter: [{ name: "Room, 2 hours", min: 120, cents: 60_00 }, { name: "Room, 3 hours", min: 180, cents: 85_00 }],
  },
  golf: {
    label: "Golf simulator and driving range", section: "Sports and play", group: "sports", unit: "Bay", units: "Bays", kind: "bay", slot: 60,
    customer: "Golfer", customers: "Golfers", booking: "Booking", bookings: "Bookings", services: "Bay hire", events: true,
    unitsQuestion: "How many bays?", example: "Fairway Indoor Golf", image: "",
    starter: [{ name: "Bay, 1 hour", min: 60, cents: 90_00 }, { name: "Bay, 2 hours", min: 120, cents: 160_00 }],
  },
  gym: {
    label: "Gym and personal training", section: "Fitness", group: "sports", unit: "Trainer", units: "Trainers", kind: "staff", slot: 60,
    customer: "Member", customers: "Members", booking: "Session", bookings: "Sessions", services: "Sessions", people: true,
    unitsQuestion: "How many trainers take bookings?", example: "Iron House Gym", image: "",
    starter: [{ name: "Personal training, 1 hour", min: 60, cents: 120_00 }, { name: "Gym day pass", min: 120, cents: 20_00 }, { name: "Fitness assessment", min: 45, cents: 60_00 }],
  },
  studio_classes: {
    label: "Yoga, pilates and dance studio", section: "Fitness", group: "sports", unit: "Studio", units: "Studios", kind: "studio", slot: 60,
    customer: "Member", customers: "Members", booking: "Class booking", bookings: "Class bookings", services: "Classes",
    unitsQuestion: "How many studios?", example: "Flow Pilates Bangsar", image: "",
    starter: [{ name: "Group class", min: 60, cents: 45_00 }, { name: "Private class", min: 60, cents: 150_00 }],
  },
  academy: {
    label: "Sports academy and coaching", section: "Fitness", group: "sports", unit: "Coach", units: "Coaches", kind: "staff", slot: 60,
    customer: "Student", customers: "Students", booking: "Lesson", bookings: "Lessons", services: "Lessons", people: true,
    unitsQuestion: "How many coaches take bookings?", example: "Ace Badminton Academy", image: `${IMG}badminton.jpg`,
    starter: [{ name: "Private lesson, 1 hour", min: 60, cents: 90_00 }, { name: "Trial lesson", min: 45, cents: 40_00 }],
  },
  barber: {
    label: "Barbershop", section: "Hair and beauty", group: "barber", unit: "Barber", units: "Barbers", kind: "chair", slot: 30,
    customer: "Client", customers: "Clients", booking: "Appointment", bookings: "Appointments", services: "Services", people: true,
    unitsQuestion: "How many barbers or chairs?", example: "Kings Barbershop Bangsar", image: `${IMG}barber-1.jpg`,
    starter: [{ name: "Haircut", min: 30, cents: 25_00 }, { name: "Haircut and shave", min: 45, cents: 40_00 }, { name: "Beard trim", min: 15, cents: 15_00 }],
  },
  salon: {
    label: "Hair salon", section: "Hair and beauty", group: "salon", unit: "Stylist", units: "Stylists", kind: "chair", slot: 30,
    customer: "Client", customers: "Clients", booking: "Appointment", bookings: "Appointments", services: "Services", people: true,
    unitsQuestion: "How many stylists or chairs?", example: "Studio Rambut Damansara", image: `${IMG}salon-1.jpg`,
    starter: [{ name: "Wash and blow dry", min: 45, cents: 45_00 }, { name: "Cut and style", min: 60, cents: 80_00 }, { name: "Colour", min: 120, cents: 220_00 }],
  },
  spa: {
    label: "Massage and spa", section: "Hair and beauty", group: "salon", unit: "Treatment room", units: "Treatment rooms", kind: "room", slot: 30,
    customer: "Guest", customers: "Guests", booking: "Appointment", bookings: "Appointments", services: "Treatments",
    unitsQuestion: "How many treatment rooms or beds?", example: "Serenity Spa Mont Kiara", image: "",
    starter: [{ name: "Full body massage, 60 min", min: 60, cents: 120_00 }, { name: "Full body massage, 90 min", min: 90, cents: 170_00 }, { name: "Foot reflexology", min: 45, cents: 65_00 }],
  },
  nails_lashes: {
    label: "Nail, lash and brow studio", section: "Hair and beauty", group: "salon", unit: "Technician", units: "Technicians", kind: "chair", slot: 30,
    customer: "Client", customers: "Clients", booking: "Appointment", bookings: "Appointments", services: "Services", people: true,
    unitsQuestion: "How many technicians or tables?", example: "Gloss Nail Bar", image: "",
    starter: [{ name: "Gel manicure", min: 60, cents: 75_00 }, { name: "Lash extensions", min: 90, cents: 150_00 }, { name: "Brow shaping", min: 30, cents: 35_00 }],
  },
  aesthetics: {
    label: "Aesthetic and skin clinic", section: "Hair and beauty", group: "salon", unit: "Treatment room", units: "Treatment rooms", kind: "room", slot: 30,
    customer: "Client", customers: "Clients", booking: "Appointment", bookings: "Appointments", services: "Treatments",
    unitsQuestion: "How many treatment rooms?", example: "Lumi Skin Clinic", image: "",
    starter: [{ name: "Skin consultation", min: 30, cents: 50_00 }, { name: "Facial treatment", min: 60, cents: 180_00 }],
  },
  dress_rental: {
    label: "Dress and costume rental", section: "Rental and spaces", group: "other", unit: "Fitting room", units: "Fitting rooms", kind: "fitting room", slot: 30,
    extraUnits: [{ name: "Collection counter", kind: "counter" }],
    customer: "Customer", customers: "Customers", booking: "Appointment", bookings: "Appointments", services: "Appointment types", rental: true,
    unitsQuestion: "How many fitting rooms?", example: "Seri Bridal and Dress Rental", image: "",
    starter: [
      { name: "Dress fitting", min: 60, cents: 20_00, minPax: 1, maxPax: 3, description: "One hour in a private fitting room. Bring up to 3 people. Try as many dresses as you like." },
      { name: "Dress collection", min: 30, cents: 0, on: "counter", kind: "collection", description: "Choose your dress and your dates, then collect it at the counter at the time you pick." },
    ],
  },
  photo_studio: {
    label: "Photo and video studio", section: "Rental and spaces", group: "other", unit: "Studio", units: "Studios", kind: "studio", slot: 60,
    customer: "Client", customers: "Clients", booking: "Booking", bookings: "Bookings", services: "Studio hire", events: true,
    unitsQuestion: "How many studios?", example: "Frame Studio PJ", image: "",
    starter: [{ name: "Studio hire, 1 hour", min: 60, cents: 120_00 }, { name: "Studio hire, half day", min: 240, cents: 400_00 }],
  },
  music_studio: {
    label: "Music and jamming studio", section: "Rental and spaces", group: "other", unit: "Studio", units: "Studios", kind: "studio", slot: 60,
    customer: "Musician", customers: "Musicians", booking: "Booking", bookings: "Bookings", services: "Studio hire",
    unitsQuestion: "How many studios?", example: "Backline Jam Studio", image: "",
    starter: [{ name: "Jamming, 1 hour", min: 60, cents: 45_00 }, { name: "Recording, 2 hours", min: 120, cents: 200_00 }],
  },
  event_space: {
    label: "Event hall and function room", section: "Rental and spaces", group: "other", unit: "Hall", units: "Halls", kind: "hall", slot: 60,
    customer: "Client", customers: "Clients", booking: "Booking", bookings: "Bookings", services: "Hall hire", events: true,
    unitsQuestion: "How many halls or rooms?", example: "Dewan Seri Melati", image: "",
    starter: [{ name: "Hall hire, 4 hours", min: 240, cents: 800_00 }, { name: "Site visit", min: 30, cents: 0 }],
  },
  meeting_rooms: {
    label: "Coworking and meeting rooms", section: "Rental and spaces", group: "other", unit: "Room", units: "Rooms", kind: "room", slot: 60,
    customer: "Client", customers: "Clients", booking: "Booking", bookings: "Bookings", services: "Room hire", events: true,
    unitsQuestion: "How many rooms?", example: "Common Ground TTDI", image: "",
    starter: [{ name: "Meeting room, 1 hour", min: 60, cents: 50_00 }, { name: "Meeting room, half day", min: 240, cents: 160_00 }],
  },
  clinic: {
    label: "Clinic, dental and physiotherapy", section: "Health and care", group: "other", unit: "Practitioner", units: "Practitioners", kind: "staff", slot: 30,
    customer: "Patient", customers: "Patients", booking: "Appointment", bookings: "Appointments", services: "Appointment types", people: true,
    unitsQuestion: "How many practitioners take appointments?", example: "Klinik Gigi Setia", image: "",
    starter: [{ name: "Consultation", min: 30, cents: 60_00 }, { name: "Follow-up visit", min: 15, cents: 35_00 }],
  },
  pet_care: {
    label: "Pet grooming and boarding", section: "Health and care", group: "other", unit: "Groomer", units: "Groomers", kind: "staff", slot: 30,
    customer: "Pet owner", customers: "Pet owners", booking: "Appointment", bookings: "Appointments", services: "Services", people: true,
    unitsQuestion: "How many groomers or tables?", example: "Paws and Bubbles", image: "",
    starter: [{ name: "Full grooming, small dog", min: 90, cents: 80_00 }, { name: "Bath and dry", min: 60, cents: 50_00 }],
  },
  car_care: {
    label: "Car wash, detailing and workshop", section: "Other services", group: "other", unit: "Bay", units: "Bays", kind: "bay", slot: 30,
    customer: "Customer", customers: "Customers", booking: "Booking", bookings: "Bookings", services: "Services",
    unitsQuestion: "How many bays?", example: "Shine Lab Detailing", image: "",
    starter: [{ name: "Wash and vacuum", min: 30, cents: 25_00 }, { name: "Full detailing", min: 180, cents: 280_00 }],
  },
  tuition: {
    label: "Tuition and classes", section: "Other services", group: "other", unit: "Classroom", units: "Classrooms", kind: "room", slot: 60,
    customer: "Student", customers: "Students", booking: "Class booking", bookings: "Class bookings", services: "Classes",
    unitsQuestion: "How many classrooms or tutors?", example: "Bright Minds Tuition", image: "",
    starter: [{ name: "Group class, 1 hour", min: 60, cents: 40_00 }, { name: "One to one, 1 hour", min: 60, cents: 90_00 }],
  },
  other: {
    label: "Something else", section: "Other services", group: "other", unit: "Room", units: "Rooms", kind: "room", slot: 60,
    customer: "Customer", customers: "Customers", booking: "Booking", bookings: "Bookings", services: "Services",
    unitsQuestion: "How many rooms, seats or stations?", example: "Your business name", image: "",
    starter: [{ name: "Session, 1 hour", min: 60, cents: 50_00 }, { name: "Session, 2 hours", min: 120, cents: 90_00 }],
  },
} satisfies Record<string, Industry>;

export type IndustryId = keyof typeof INDUSTRIES;

export const SECTIONS = ["Sports and play", "Fitness", "Hair and beauty", "Rental and spaces", "Health and care", "Other services"] as const;

/** Outlets created before industries existed carry only a broad group. */
const FROM_GROUP: Record<string, IndustryId> = { sports: "sports_arena", barber: "barber", gaming: "gaming_arena", salon: "salon", other: "other" };

export function isIndustry(id: string): id is IndustryId {
  return id in INDUSTRIES;
}

export function industryId(outlet: { industry?: string | null; category?: string | null } | null | undefined): IndustryId {
  const id = outlet?.industry ?? "";
  if (isIndustry(id)) return id;
  return FROM_GROUP[outlet?.category ?? ""] ?? "other";
}

export function industryOf(outlet: { industry?: string | null; category?: string | null } | null | undefined): Industry {
  return INDUSTRIES[industryId(outlet)];
}

/** Every kind of bookable thing, for the form that adds one. */
export const RESOURCE_KINDS: [string, string][] = [
  ["court", "Court"], ["station", "Station"], ["arena", "Arena"], ["bay", "Bay"], ["chair", "Chair"], ["room", "Room"], ["studio", "Studio"],
  ["hall", "Hall"], ["fitting room", "Fitting room"], ["counter", "Counter"], ["staff", "Staff member"],
];

export function kindLabel(kind: string) {
  return RESOURCE_KINDS.find(([k]) => k === kind)?.[1] ?? (kind ? kind[0].toUpperCase() + kind.slice(1) : "Room");
}
