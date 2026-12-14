interface User {
  id: string;
  email: string;
  name: string;
  password: string;
  role: "hq_admin" | "owner";
}

const users: User[] = [
  {
    id: "1",
    email: "support@zylax.com.my",
    name: "Zylax Support",
    password: "Zylax@Support2026!",
    role: "hq_admin",
  },
  {
    id: "2",
    email: "dr@zylax.com.my",
    name: "Dr. Zylax",
    password: "Zylax@Dr2026!",
    role: "hq_admin",
  },
  {
    id: "3",
    email: "haffiz@zylax.com.my",
    name: "Haffiz",
    password: "Zylax@Haffiz2026!",
    role: "hq_admin",
  },
];

export async function getUserFromDb(email: string, password: string): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  const find = users.find((user) => user.email === normalized && user.password === password);
  return find || null;
}
