import { cookies } from "next/headers";

export type Lang = "en" | "ms" | "zh";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "ms", label: "Bahasa Melayu" },
  { id: "zh", label: "中文" },
];

const D = {
  nav_explore: { en: "Explore", ms: "Terokai", zh: "探索" },
  nav_business: { en: "For business", ms: "Untuk perniagaan", zh: "商家入驻" },
  nav_pricing: { en: "Pricing", ms: "Harga", zh: "价格" },
  nav_signin: { en: "Sign in", ms: "Log masuk", zh: "登录" },
  nav_my: { en: "My bookings", ms: "Tempahan saya", zh: "我的预订" },
  nav_portal: { en: "Portal", ms: "Portal", zh: "管理后台" },
  hero_title: { en: "Book courts, cuts and game time in seconds.", ms: "Tempah gelanggang, gunting rambut dan sesi permainan dalam beberapa saat.", zh: "几秒钟内预订球场、理发和游戏时段。" },
  hero_sub: { en: "See live slots at sports venues, barbershops, gaming centres and salons near you. Pick a time, pay online, show your ticket.", ms: "Lihat slot terkini di pusat sukan, kedai gunting, pusat permainan dan salun berdekatan. Pilih masa, bayar dalam talian, tunjuk tiket anda.", zh: "查看附近运动场馆、理发店、电竞中心和沙龙的实时空档。选好时间，在线付款，出示电子票即可。" },
  search_what: { en: "Venue or service", ms: "Tempat atau servis", zh: "场馆或服务" },
  search_where: { en: "Area", ms: "Kawasan", zh: "地区" },
  search_btn: { en: "Search", ms: "Cari", zh: "搜索" },
  cat_sports: { en: "Sports venues", ms: "Pusat sukan", zh: "运动场馆" },
  cat_barber: { en: "Barbershops", ms: "Kedai gunting", zh: "理发店" },
  cat_gaming: { en: "Gaming centres", ms: "Pusat permainan", zh: "电竞中心" },
  cat_salon: { en: "Salons", ms: "Salun", zh: "美发沙龙" },
  cat_other: { en: "Other venues", ms: "Premis lain", zh: "其他场馆" },
  all: { en: "All", ms: "Semua", zh: "全部" },
  browse: { en: "Browse by type", ms: "Lihat mengikut jenis", zh: "按类型浏览" },
  featured: { en: "Bookable now", ms: "Boleh ditempah sekarang", zh: "现在可预订" },
  venues_count: { en: "venues", ms: "tempat", zh: "家场馆" },
  per_person: { en: "per person", ms: "seorang", zh: "每人" },
  pax_label: { en: "Number of people", ms: "Bilangan orang", zh: "人数" },
  weekend_note: { en: "Friday to Sunday", ms: "Jumaat hingga Ahad", zh: "周五至周日" },
  gallery: { en: "Photos", ms: "Gambar", zh: "照片" },
  venue_one: { en: "venue", ms: "tempat", zh: "家场馆" },
  part_morning: { en: "Morning", ms: "Pagi", zh: "上午" },
  part_afternoon: { en: "Afternoon", ms: "Tengah hari", zh: "下午" },
  part_evening: { en: "Evening", ms: "Malam", zh: "晚上" },
  per_slot: { en: "each", ms: "setiap slot", zh: "每个时段" },
  anyone: { en: "Anyone free", ms: "Sesiapa yang kosong", zh: "任何有空的" },
  choose_person: { en: "Choose who you want", ms: "Pilih orang pilihan anda", zh: "选择服务人员" },
  from: { en: "From", ms: "Dari", zh: "起价" },
  book_now: { en: "Book now", ms: "Tempah sekarang", zh: "立即预订" },
  no_results: { en: "No venues match that search yet.", ms: "Tiada tempat yang sepadan dengan carian itu.", zh: "暂时没有符合条件的场馆。" },
  directions: { en: "Directions", ms: "Arah", zh: "导航" },
  how_title: { en: "How it works", ms: "Cara ia berfungsi", zh: "使用方法" },
  how_1: { en: "Find a venue and see which times are free right now.", ms: "Cari tempat dan lihat masa yang masih kosong sekarang.", zh: "找到场馆，查看当前空闲时段。" },
  how_2: { en: "Pick a slot. It is locked for you the moment you book.", ms: "Pilih slot. Ia dikunci untuk anda sebaik sahaja anda menempah.", zh: "选择时段，预订后立即为您锁定。" },
  how_3: { en: "Show your QR ticket at the counter and you are in.", ms: "Tunjuk tiket QR di kaunter dan anda boleh masuk.", zh: "到店出示二维码电子票即可入场。" },
  owner_title: { en: "Run a venue? Put your bookings, counter and staff in one system.", ms: "Ada premis? Satukan tempahan, kaunter dan staf dalam satu sistem.", zh: "经营场馆？把预订、收银和员工放进同一个系统。" },
  owner_cta: { en: "Start 14-day free trial", ms: "Mula percubaan percuma 14 hari", zh: "开始 14 天免费试用" },
  choose_service: { en: "Choose a service", ms: "Pilih servis", zh: "选择服务" },
  choose_day: { en: "Choose a day", ms: "Pilih hari", zh: "选择日期" },
  choose_time: { en: "Choose a time", ms: "Pilih masa", zh: "选择时间" },
  your_details: { en: "Your details", ms: "Butiran anda", zh: "您的资料" },
  name: { en: "Name", ms: "Nama", zh: "姓名" },
  mobile: { en: "Mobile number", ms: "Nombor telefon", zh: "手机号码" },
  email: { en: "Email", ms: "E-mel", zh: "电子邮箱" },
  email_hint: { en: "Your ticket and invoice are sent here.", ms: "Tiket dan invois dihantar ke sini.", zh: "电子票和发票会发送到此邮箱。" },
  addons: { en: "Add-ons", ms: "Tambahan", zh: "附加项目" },
  notes: { en: "Notes for the venue", ms: "Nota untuk premis", zh: "给场馆的备注" },
  confirm_pay: { en: "Confirm and pay deposit", ms: "Sahkan dan bayar deposit", zh: "确认并支付订金" },
  confirm: { en: "Confirm booking", ms: "Sahkan tempahan", zh: "确认预订" },
  pay_counter: { en: "Pay at the counter when you arrive.", ms: "Bayar di kaunter apabila anda tiba.", zh: "到店后在柜台付款。" },
  deposit_note: { en: "deposit now by DuitNow QR or FPX. The rest at the counter.", ms: "deposit sekarang melalui DuitNow QR atau FPX. Baki dibayar di kaunter.", zh: "订金现在通过 DuitNow QR 或 FPX 支付，余款到店支付。" },
  none_free: { en: "No free times on this day.", ms: "Tiada masa kosong pada hari ini.", zh: "当天没有空闲时段。" },
  waitlist_title: { en: "Join the waitlist", ms: "Sertai senarai menunggu", zh: "加入候补名单" },
  waitlist_sub: { en: "We message you the moment a slot opens on this day.", ms: "Kami maklumkan sebaik sahaja ada slot kosong pada hari ini.", zh: "当天一有空档，我们会立即通知您。" },
  waitlist_btn: { en: "Notify me", ms: "Maklumkan saya", zh: "通知我" },
  reviews: { en: "Reviews", ms: "Ulasan", zh: "评价" },
  opening_hours: { en: "Opening hours", ms: "Waktu operasi", zh: "营业时间" },
  closed: { en: "Closed", ms: "Tutup", zh: "休息" },
  peak: { en: "Peak", ms: "Puncak", zh: "高峰" },
  off_peak: { en: "Off-peak", ms: "Luar puncak", zh: "非高峰" },
  footer_tag: { en: "Bookings, counter sales and staff in one system.", ms: "Tempahan, jualan kaunter dan staf dalam satu sistem.", zh: "预订、收银与员工管理，一个系统搞定。" },
} as const;

export type Key = keyof typeof D;

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("bkl_lang")?.value;
  return v === "ms" || v === "zh" ? v : "en";
}

export function tr(lang: Lang) {
  return (key: Key) => D[key][lang] ?? D[key].en;
}

export const DAY_NAMES: Record<Lang, string[]> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  ms: ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"],
  zh: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
};
